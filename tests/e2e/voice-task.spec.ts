import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { defaultSettings } from '../../src/shared/settings'

test('bundled engine transcribes a selected local model and dispatches an ungrouped task', async () => {
  test.skip(!process.env.MQMZ_WHISPER_TEST_CLI, 'Requires installed whisper.cpp and base model')
  const directory = await mkdtemp(join(resolve('.'), '.mqmz-voice-test-'))
  const engine = join(directory, 'engines/whisper')
  await mkdir(join(engine, 'models'), { recursive: true })
  const localModels = join(directory, 'local-models')
  await mkdir(localModels)
  await symlink(process.env.MQMZ_WHISPER_TEST_MODEL!, join(localModels, 'ggml-base.bin'))
  await writeFile(join(directory, 'mqmz.settings.json'), JSON.stringify({ ...defaultSettings, speechModel: 'base', speechSource: 'local', speechLocalDirectory: localModels, autoBackupEnabled: false }))
  const environment: Record<string, string> = { ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)), MQMZ_DATA_DIR: directory, MQMZ_EAGER_WINDOWS: '0' }
  delete environment.ELECTRON_RUN_AS_NODE
  const application = await electron.launch({ args: [resolve('.')], env: environment }).catch(async error => { await rm(directory, { recursive: true, force: true }); throw error })
  try {
    await expect.poll(() => application.windows().some(page => page.url().includes('view=pet'))).toBe(true)
    const pet = application.windows().find(page => page.url().includes('view=pet'))!
    // Provider is scripted only for dispatch/UI verification. ASR uses the real installed engine.
    await application.evaluate(() => {
      globalThis.fetch = async (input) => {
        if (String(input).includes('/models')) return new Response(JSON.stringify({ data: [{ id: 'deepseek-flash' }] }))
        if (String(input).includes('/chat/completions')) await new Promise(resolve => setTimeout(resolve, 8500))
        return new Response('data: {"choices":[{"delta":{"content":"已收到语音请求。"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
      }
    })
    await pet.evaluate(() => window.mqmz!.command({ type: 'agent-open' }))
    await expect.poll(() => application.windows().some(page => page.url().includes('view=agent'))).toBe(true)
    const agent = application.windows().find(page => page.url().includes('view=agent'))!
    expect((await agent.evaluate(() => window.mqmz!.command({ type: 'agent-config', apiKey: 'sk-voice-test' }))).ok).toBe(true)
    await agent.evaluate(() => window.mqmz!.command({ type: 'agent-close' }))
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.speech?.ready
    }, { timeout: 15_000 }).toBe(true)
    const audio = Array.from(await readFile(process.env.MQMZ_WHISPER_TEST_WAV!))
    expect((await pet.evaluate(() => window.mqmz!.petVoice('start'))).ok).toBe(true)
    const partial = await pet.evaluate(data => window.mqmz!.petVoice('partial', new Uint8Array(data)), audio)
    expect(partial.ok).toBe(true)
    const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    expect(snapshot.ok && snapshot.value.speech?.phase).toBe('listening')
    expect(snapshot.ok && snapshot.value.toast).toMatch(/今天/)
    expect((await pet.evaluate(data => window.mqmz!.petVoice('finish', new Uint8Array(data)), audio)).ok).toBe(true)
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.toast
    }).toContain('我正在处理')
    // Other notices temporarily cover processing, then restore it when they expire.
    expect((await pet.evaluate(() => window.mqmz!.command({ type: 'notify', text: '临时提醒' }))).ok).toBe(true)
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.toast
    }).toBe('临时提醒')
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.toast
    }, { timeout: 5000 }).toContain('我正在处理')
    const working = await pet.evaluate(() => window.mqmz!.snapshot())
    expect(working.ok && working.value.speech?.phase).toBe('processing')
    expect(working.ok && working.value.toast).toContain('我正在处理')
    await new Promise(resolve => setTimeout(resolve, 3000))
    expect((await pet.evaluate(() => window.mqmz!.command({ type: 'notify', text: '尚未结束的提醒' }))).ok).toBe(true)
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.toast
    }).toBe('尚未结束的提醒')
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.speech?.phase
    }).toBe('idle')
    const result = await pet.evaluate(() => window.mqmz!.snapshot())
    expect(result.ok && result.value.toast).toContain('已收到语音请求')
    expect(result.ok && result.value.agent.approvalMode).toBe('full')
    expect(result.ok && result.value.agent.projectId).toBeNull()
    expect(result.ok && result.value.aiOpen).toBe(false)
    expect(await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(window => window.webContents.getURL().includes('view=agent')).some(window => window.isVisible()))).toBe(false)
    await pet.evaluate(async bytes => {
      const context = new AudioContext()
      const source = context.createBufferSource()
      source.buffer = await context.decodeAudioData(new Uint8Array(bytes).buffer)
      source.loop = true
      const destination = context.createMediaStreamDestination()
      source.connect(destination)
      navigator.mediaDevices.getUserMedia = async () => {
        await context.resume()
        source.start()
        return destination.stream
      }
    }, audio)
    // Exercise renderer capture with a controlled MediaStream; physical microphone permissions are not covered.
    await application.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes('view=pet'))!.webContents.send('mqmz:pet:voice-toggle')
    })
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.speech?.phase
    }).toBe('listening')
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.toast
    }, { timeout: 20_000 }).toMatch(/今天/)
    await pet.screenshot({ path: '/private/tmp/mqmz-voice-listening.png' })
    await application.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes('view=pet'))!.webContents.send('mqmz:pet:voice-toggle')
    })
    await expect.poll(async () => {
      const state = await pet.evaluate(() => window.mqmz!.snapshot())
      return state.ok && state.value.speech?.phase
    }, { timeout: 20_000 }).toBe('idle')
    expect(await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(window => window.webContents.getURL().includes('view=agent')).some(window => window.isVisible()))).toBe(false)
    if (process.env.MQMZ_OPEN_AGENT_TEST_WAV) {
      const navigationAudio = Array.from(await readFile(process.env.MQMZ_OPEN_AGENT_TEST_WAV))
      expect((await pet.evaluate(() => window.mqmz!.petVoice('start'))).ok).toBe(true)
      const navigation = await pet.evaluate(data => window.mqmz!.petVoice('finish', new Uint8Array(data)), navigationAudio)
      expect(navigation.ok && navigation.value.replace(/[。！？!?,，\s]/g, '')).toBe('打开智能体面板')
      await expect.poll(() => application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(window => window.webContents.getURL().includes('view=agent') && window.isVisible()))).toBe(true)
      const opened = await pet.evaluate(() => window.mqmz!.snapshot())
      expect(opened.ok && opened.value.settingsOpen).toBe(false)
    }
  } finally { await application.close(); await rm(directory, { recursive: true, force: true }) }
})
