import { createReadStream } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile, symlink, access } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { afterEach, describe, expect, test } from 'vitest'
import { VoiceModelStore } from '../../src/main/voice-model-store'
import { voiceModels, voiceModelUrl } from '../../src/shared/voice-models'
const roots: string[] = []
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })
async function root() { const path = await mkdtemp(join(tmpdir(), 'mqmz-models-')); roots.push(path); return path }

describe('voice model storage', () => {
  test('uses official multilingual files with independent model directories', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {})
    expect(new Set(voiceModels.map(model => store.directory(model.id))).size).toBe(5)
    for (const model of voiceModels) {
      expect(voiceModelUrl(model.id)).toBe(`https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${model.id}.bin`)
      expect(model.sha1).toMatch(/^[a-f0-9]{40}$/)
    }
    expect(() => store.directory('../escape' as 'base')).toThrow('不支持')
  })
  test('rejects corrupted downloads and removes partial files', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {}, async () => new Response('bad weights'))
    await store.download('base')
    expect(store.state().find(model => model.id === 'base')?.status).toBe('error')
    expect(store.ready('base')).toBe(false)
    await expect(access(join(store.directory('base'), 'download.part'))).rejects.toThrow()
    await expect(access(store.path('base'))).rejects.toThrow()
  })
  test('handles failed HTTP requests and permits retry', async () => {
    const directory = await root()
    let calls = 0
    const store = new VoiceModelStore(directory, () => {}, async () => { calls++; return new Response(null, { status: 503 }) })
    await store.download('small'); await store.download('small')
    expect(calls).toBe(2)
    expect(store.state().find(model => model.id === 'small')?.error).toContain('503')
  })
  test('blocks overlapping operations and cleans up an interrupted download', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {}, async (_url, init) => new Promise((_resolve, reject) => {
      if (init?.signal?.aborted) { reject(new Error('已取消下载')); return }
      init?.signal?.addEventListener('abort', () => reject(new Error('已取消下载')), { once: true })
    }))
    const pending = store.download('base')
    await expect(store.remove('base')).rejects.toThrow('正在处理中')
    await expect(store.check('base')).rejects.toThrow('正在处理中')
    // Let the request attach its abort handler after directory creation.
    await new Promise(resolve => setTimeout(resolve, 30))
    store.cancelDownload('base')
    await pending
    expect(store.state()[0].status).toBe('missing')
    expect(store.state()[0].error).toBeUndefined()
    await expect(access(join(store.directory('base'), 'download.part'))).rejects.toThrow()
  })
  test('uninstall removes only the selected model directory', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {})
    await mkdir(store.directory('base')); await mkdir(store.directory('small'))
    await writeFile(store.path('base'), 'base'); await writeFile(store.path('small'), 'small')
    await writeFile(join(directory, 'engine-kept'), 'keep')
    await store.remove('base')
    expect(await readFile(store.path('small'), 'utf8')).toBe('small')
    expect(await readFile(join(directory, 'engine-kept'), 'utf8')).toBe('keep')
    expect(store.state().find(model => model.id === 'base')?.status).toBe('missing')
  })
  test('detects invalid files instead of showing them as available', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {})
    await mkdir(store.directory('base')); await writeFile(store.path('base'), 'invalid')
    await store.check('base')
    expect(store.ready('base')).toBe(false)
    expect(store.state().find(model => model.id === 'base')?.error).toContain('校验失败')
  })
  test('rejects an invalid bundled model without publishing it', async () => {
    const directory = await root()
    const source = join(directory, 'bad-bundle')
    await writeFile(source, 'invalid')
    const store = new VoiceModelStore(join(directory, 'models'), () => {})
    await store.installBundledBase(source)
    expect(store.state().find(model => model.id === 'base')?.status).toBe('error')
    await expect(access(store.path('base'))).rejects.toThrow()
    await expect(access(join(store.directory('base'), 'bundled.part'))).rejects.toThrow()
  })
  test.skipIf(!process.env.MQMZ_WHISPER_TEST_MODEL)('installs verified bundled base without changing the original', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {})
    await store.installBundledBase(process.env.MQMZ_WHISPER_TEST_MODEL!)
    expect(store.ready('base')).toBe(true)
    await store.remove('base')
    await expect(access(process.env.MQMZ_WHISPER_TEST_MODEL!)).resolves.toBeUndefined()
  })
  test.skipIf(!process.env.MQMZ_WHISPER_TEST_MODEL)('downloads verified base bytes, publishes progress, and detects external deletion', async () => {
    const directory = await root()
    const progress: number[] = []
    const store = new VoiceModelStore(directory, () => { progress.push(store.state()[0].progress) }, async () => new Response(Readable.toWeb(createReadStream(process.env.MQMZ_WHISPER_TEST_MODEL!)) as ReadableStream))
    await store.download('base')
    expect(store.ready('base')).toBe(true)
    expect(progress.some(value => value > 0 && value < 100)).toBe(true)
    expect(progress.at(-1)).toBe(100)
    await rm(store.path('base'))
    await store.check('base')
    expect(store.ready('base')).toBe(false)
  })
  test.skipIf(!process.env.MQMZ_WHISPER_TEST_MODEL)('migrates the old base path without deleting the external symlink target', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {})
    await symlink(process.env.MQMZ_WHISPER_TEST_MODEL!, join(directory, 'ggml-base.bin'))
    await store.initialize()
    expect(store.ready('base')).toBe(true)
    await store.remove('base')
    await expect(access(process.env.MQMZ_WHISPER_TEST_MODEL!)).resolves.toBeUndefined()
  })
  test.skipIf(!process.env.MQMZ_REAL_VOICE_DOWNLOAD)('downloads base from the real official endpoint', async () => {
    const directory = await root()
    const store = new VoiceModelStore(directory, () => {})
    await store.download('base')
    expect(store.state()[0].error).toBeUndefined()
    expect(store.ready('base')).toBe(true)
  }, 900_000)
})
