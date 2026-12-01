import { _electron as electron, expect, test } from '@playwright/test'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { defaultSettings } from '../../src/shared/settings'

test('first launch installs bundled base and uninstall survives restart', async () => {
  test.skip(!process.env.MQMZ_WHISPER_TEST_MODEL, 'Requires verified base model fixture')
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-bundled-base-'))
  const env: Record<string, string> = {
    ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
    MQMZ_DATA_DIR: directory,
    MQMZ_EAGER_WINDOWS: '0',
    MQMZ_BUNDLED_BASE_TEST_PATH: process.env.MQMZ_WHISPER_TEST_MODEL!,
  }
  delete env.ELECTRON_RUN_AS_NODE
  let app = await electron.launch({ args: [resolve('.')], env })
  try {
    async function petWindow() {
      await expect.poll(() => app.windows().some(page => page.url().includes('view=pet'))).toBe(true)
      return app.windows().find(page => page.url().includes('view=pet'))!
    }
    let pet = await petWindow()
    await expect.poll(async () => {
      const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
      return snapshot.ok && snapshot.value.speech?.ready
    }, { timeout: 30_000 }).toBe(true)
    const model = join(directory, 'engines/whisper/models/base/ggml-base.bin')
    await access(model)
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechModel).toBe('base')
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    await expect.poll(() => app.windows().some(page => page.url().includes('view=settings'))).toBe(true)
    const page = app.windows().find(page => page.url().includes('view=settings'))!
    await page.getByRole('button', { name: '语音识别', exact: true }).click()
    const card = page.locator('.engine-card').filter({ hasText: 'whisper.cpp base' })
    await expect(card.locator('.engine-status')).toHaveText('正在使用')
    await card.getByRole('button', { name: '卸载', exact: true }).click()
    await expect(card.locator('.engine-status')).toHaveText('未安装')
    await app.close()
    app = await electron.launch({ args: [resolve('.')], env })
    pet = await petWindow()
    await expect.poll(async () => {
      const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
      return snapshot.ok && snapshot.value.speech?.models.find(item => item.id === 'base')?.status
    }).toBe('missing')
    await expect(access(model)).rejects.toThrow()
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechModel).toBe('')
    await access(process.env.MQMZ_WHISPER_TEST_MODEL!)
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('an existing model choice is not replaced by bundled base', async () => {
  test.skip(!process.env.MQMZ_WHISPER_TEST_MODEL, 'Requires verified base model fixture')
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-existing-voice-'))
  await writeFile(join(directory, 'mqmz.settings.json'), JSON.stringify({ ...defaultSettings, speechModel: 'small', autoBackupEnabled: false }))
  const env: Record<string, string> = {
    ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
    MQMZ_DATA_DIR: directory, MQMZ_EAGER_WINDOWS: '0', MQMZ_BUNDLED_BASE_TEST_PATH: process.env.MQMZ_WHISPER_TEST_MODEL!,
  }
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [resolve('.')], env })
  try {
    await expect.poll(() => app.windows().some(page => page.url().includes('view=pet'))).toBe(true)
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await expect.poll(async () => {
      const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
      return snapshot.ok && snapshot.value.speech?.models.find(item => item.id === 'base')?.status
    }).toBe('missing')
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechModel).toBe('small')
    await expect(access(join(directory, 'engines/whisper/models/base/ggml-base.bin'))).rejects.toThrow()
  } finally { await app.close(); await rm(directory, { recursive: true, force: true }) }
})
