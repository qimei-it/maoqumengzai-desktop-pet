import { createHash } from 'node:crypto'
import { constants, createReadStream } from 'node:fs'
import { copyFile, link, lstat, mkdir, open, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { voiceModel, voiceModels, voiceModelUrl, type VoiceModelId, type VoiceModelState } from '../shared/voice-models'

export async function verifyVoiceModel(path: string, id: VoiceModelId): Promise<void> {
  const hash = createHash('sha1')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== voiceModel(id)!.sha1) throw new Error(`${id} 模型校验失败，请重新下载。`)
}

/** Every managed model owns one directory; never delete the shared model root or CLI. */
export class VoiceModelStore {
  private states = new Map<VoiceModelId, VoiceModelState>(voiceModels.map(model => [model.id, { id: model.id, status: 'missing', progress: 0, downloadedBytes: 0 }]))
  private operations = new Set<VoiceModelId>()
  private downloads = new Map<VoiceModelId, AbortController>()
  constructor(private root: string, private changed: () => void, private request: typeof fetch = fetch) {}
  directory(id: VoiceModelId): string { this.assertId(id); return join(this.root, id) }
  path(id: VoiceModelId): string { return join(this.directory(id), `ggml-${id}.bin`) }
  state(): VoiceModelState[] { return [...this.states.values()].map(state => ({ ...state })) }
  ready(id: VoiceModelId): boolean { return this.states.get(id)?.status === 'ready' }
  private assertId(id: string) { if (!voiceModel(id)) throw new Error('不支持的语音模型。') }
  private update(id: VoiceModelId, patch: Partial<VoiceModelState>) {
    this.states.set(id, { ...this.states.get(id)!, ...patch }); this.changed()
  }
  private lock(id: VoiceModelId) {
    this.assertId(id)
    if (this.operations.has(id)) throw new Error('模型正在处理中，请稍候。')
    this.operations.add(id)
  }
  async initialize(): Promise<void> {
    // Keep the previously installed base model, moving only that owned file.
    const legacy = join(this.root, 'ggml-base.bin')
    if (await lstat(legacy).catch(() => null)) {
      if (!await lstat(this.path('base')).catch(() => null)) {
        await mkdir(this.directory('base'), { recursive: true })
        await rename(legacy, this.path('base'))
      }
    }
    await Promise.all(voiceModels.map(model => this.check(model.id)))
  }
  /** Copy the bundled model only when the managed model is missing. */
  async installBundledBase(source: string): Promise<void> {
    this.lock('base')
    const part = join(this.directory('base'), 'bundled.part')
    try {
      if (this.states.get('base')?.status !== 'missing') return
      this.update('base', { status: 'checking', error: undefined })
      await mkdir(this.directory('base'), { recursive: true })
      if ((await lstat(this.directory('base'))).isSymbolicLink()) throw new Error('模型目录不能是符号链接。')
      await verifyVoiceModel(source, 'base')
      await rm(part, { force: true })
      await copyFile(source, part, constants.COPYFILE_EXCL)
      await verifyVoiceModel(part, 'base')
      // A hard link publishes only if the destination still does not exist.
      await link(part, this.path('base'))
      const info = await stat(this.path('base'))
      this.update('base', { status: 'ready', progress: 100, downloadedBytes: info.size })
    } catch (error) {
      this.update('base', { status: 'error', progress: 0, error: error instanceof Error ? error.message : '内置模型准备失败。' })
    } finally {
      await rm(part, { force: true }).catch(() => {})
      this.operations.delete('base')
    }
  }
  async check(id: VoiceModelId): Promise<void> {
    this.lock(id)
    this.update(id, { status: 'checking', error: undefined })
    try {
      const info = await stat(this.path(id)).catch(() => null)
      if (!info?.isFile()) { this.update(id, { status: 'missing', progress: 0, downloadedBytes: 0 }); return }
      await verifyVoiceModel(this.path(id), id)
      this.update(id, { status: 'ready', progress: 100, downloadedBytes: info.size })
    } catch (error) {
      this.update(id, { status: 'error', error: error instanceof Error ? error.message : '模型检测失败。' })
    } finally { this.operations.delete(id) }
  }
  async download(id: VoiceModelId): Promise<void> {
    this.lock(id)
    if (this.ready(id)) { this.operations.delete(id); return }
    const controller = new AbortController()
    this.downloads.set(id, controller)
    this.update(id, { status: 'downloading', progress: 0, downloadedBytes: 0, error: undefined })
    const part = join(this.directory(id), 'download.part')
    let installed = false
    try {
      await mkdir(this.directory(id), { recursive: true })
      if ((await lstat(this.directory(id))).isSymbolicLink()) throw new Error('模型目录不能是符号链接。')
      await rm(part, { force: true })
      const connect = new AbortController()
      const connectTimer = setTimeout(() => connect.abort(), 25_000)
      let response: Response
      try {
        response = await this.request(voiceModelUrl(id), { signal: AbortSignal.any([controller.signal, connect.signal, AbortSignal.timeout(30 * 60_000)]) })
      } finally { clearTimeout(connectTimer) }
      if (!response.ok || !response.body) throw new Error(`下载失败（${response.status}）。`)
      const total = Number(response.headers.get('content-length')) || 0
      const limit = voiceModel(id)!.maxBytes
      if (total > limit) { await response.body.cancel(); throw new Error('模型文件大小异常。') }
      const file = await open(part, 'wx')
      const reader = response.body.getReader()
      const hash = createHash('sha1')
      let bytes = 0, lastUpdate = 0
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          bytes += value.length
          if (bytes > limit) { await reader.cancel(); throw new Error('模型文件大小异常。') }
          hash.update(value)
          await file.writeFile(value)
          if (Date.now() - lastUpdate > 150) {
            lastUpdate = Date.now()
            this.update(id, { progress: Math.min(99, Math.floor(bytes / (total || limit) * 100)), downloadedBytes: bytes })
          }
        }
      } finally { await file.close(); await reader.cancel().catch(() => {}); reader.releaseLock() }
      this.update(id, { progress: 99, downloadedBytes: bytes })
      controller.signal.throwIfAborted()
      if (hash.digest('hex') !== voiceModel(id)!.sha1) throw new Error('下载文件校验失败，请重试。')
      await rm(this.path(id), { force: true })
      controller.signal.throwIfAborted()
      await rename(part, this.path(id))
      installed = true
      controller.signal.throwIfAborted()
      this.update(id, { status: 'ready', progress: 100, downloadedBytes: bytes })
    } catch (error) {
      await rm(part, { force: true }).catch(() => {})
      if (controller.signal.aborted) {
        if (installed) await rm(this.path(id), { force: true }).catch(() => {})
        this.update(id, { status: 'missing', progress: 0, downloadedBytes: 0, error: undefined })
      } else {
        this.update(id, { status: 'error', progress: 0, error: error instanceof Error && error.message !== 'fetch failed' ? error.message : '模型下载连接失败，请检查网络后重试。' })
      }
    } finally { this.downloads.delete(id); this.operations.delete(id) }
  }
  async remove(id: VoiceModelId): Promise<void> {
    this.lock(id)
    try {
      await rm(this.directory(id), { recursive: true, force: true })
      this.update(id, { status: 'missing', progress: 0, downloadedBytes: 0, error: undefined })
    } finally { this.operations.delete(id) }
  }
  cancelDownload(id: VoiceModelId): void { this.assertId(id); this.downloads.get(id)?.abort() }
  cancelDownloads(): void { for (const controller of this.downloads.values()) controller.abort() }
}
