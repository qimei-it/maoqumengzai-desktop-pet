import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { waitForAppWindows } from './app-windows'

test('real OS encryption saves and reloads credentials without deprecated APIs', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-credential-e2e-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  env.MQMZ_DATA_DIR = join(directory, 'data')
  env.MQMZ_VOLCANO_MODELS_URL = 'http://127.0.0.1:1/models'
  env.MQMZ_QUOTA_DEEPSEEK_URL = 'http://127.0.0.1:1/balance'
  delete env.ELECTRON_RUN_AS_NODE
  let app = await electron.launch({ args: [resolve('.')], env })
  const logs: string[] = []
  const collect = () => app.process().stderr?.on('data', value => logs.push(String(value)))
  collect()
  try {
    await waitForAppWindows(app)
    const crypto = await app.evaluate(async ({ safeStorage }) => {
      const available = await safeStorage.isAsyncEncryptionAvailable()
      if (!available) return { available, roundtrip: false }
      const encrypted = await safeStorage.encryptStringAsync('mqmz-test-mail-secret')
      const decrypted = await safeStorage.decryptStringAsync(encrypted)
      return { available, roundtrip: decrypted.result === 'mqmz-test-mail-secret' }
    })
    expect(crypto).toEqual({ available: true, roundtrip: true })
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    const settings = app.windows().find(page => page.url().includes('view=settings'))!
    for (const type of ['ai-config', 'volcano-config'] as const) {
      const result = await settings.evaluate(type => window.mqmz!.command({ type, apiKey: 'mqmz-test-key', test: false }), type)
      expect(result).toMatchObject({ ok: true })
    }
    const deepseek = JSON.parse(await readFile(join(env.MQMZ_DATA_DIR, 'mqmz.ai.json'), 'utf8'))
    const providers = JSON.parse(await readFile(join(env.MQMZ_DATA_DIR, 'mqmz.provider-keys.json'), 'utf8'))
    expect(deepseek.key).toMatch(/^enc:/)
    expect(providers.keys.volcano).toMatch(/^enc:/)
    expect(JSON.stringify([deepseek, providers])).not.toContain('mqmz-test-key')
    await app.close()
    app = await electron.launch({ args: [resolve('.')], env })
    collect()
    await waitForAppWindows(app)
    const restored = app.windows().find(page => page.url().includes('view=pet'))!
    await expect.poll(async () => {
      const result = await restored.evaluate(() => window.mqmz!.snapshot())
      return result.ok && [result.value.ai.configured, result.value.ai.volcano.configured]
    }).toEqual([true, true])
    expect(logs.join('')).not.toMatch(/safeStorage\.(?:isEncryptionAvailable|encryptString|decryptString).*deprecated/)
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})
