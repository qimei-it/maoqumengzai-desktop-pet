import { _electron as electron, expect, test } from '@playwright/test'
import { createReadStream } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { defaultSettings } from '../../src/shared/settings'
import { voiceModels } from '../../src/shared/voice-models'

test('speech settings explain the shortcut and each model', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-voice-settings-ui-'))
  const env: Record<string, string> = { ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)), MQMZ_DATA_DIR: directory, MQMZ_EAGER_WINDOWS: '0' }
  delete env.ELECTRON_RUN_AS_NODE
  const application = await electron.launch({ args: [resolve('.')], env })
  try {
    await expect.poll(() => application.windows().some(page => page.url().includes('view=pet'))).toBe(true)
    const pet = application.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    await expect.poll(() => application.windows().some(page => page.url().includes('view=settings'))).toBe(true)
    const settings = application.windows().find(page => page.url().includes('view=settings'))!
    await expect(settings.getByRole('button', { name: '桌面', exact: true })).toHaveCount(0)
    await settings.getByRole('button', { name: '外观', exact: true }).click()
    await expect(settings.getByRole('switch', { name: '开机启动', exact: true })).toBeVisible()
    const statusSwitch = settings.getByRole('switch', { name: '状态提示气泡', exact: true })
    await expect(statusSwitch).toBeVisible()
    await statusSwitch.click()
    await expect(statusSwitch).toHaveAttribute('aria-checked', 'false')
    const statusInfo = settings.getByLabel('显示桌宠的状态、操作反馈和新邮件提示；语音任务结果仍会显示。')
    await statusInfo.hover()
    await expect(statusInfo.getByRole('tooltip')).toHaveCSS('opacity', '1')
    await settings.screenshot({ path: '/private/tmp/mqmz-appearance-settings-ui.png' })
    await settings.getByRole('button', { name: '语音识别', exact: true }).click()
    const info = settings.getByLabel('按下快捷键开始录音，再次按下结束；说话停顿后也会自动结束。')
    await info.focus()
    await expect(info.getByRole('tooltip')).toBeVisible()
    const cards = settings.locator('.engine-card')
    await expect(cards).toHaveCount(voiceModels.length)
    for (const model of voiceModels) {
      const card = cards.filter({ has: settings.locator('.engine-card-title', { hasText: `whisper.cpp ${model.id}` }) }).filter({ hasText: model.description })
      await expect(card).toHaveCount(1)
      await expect(card.locator('.engine-role')).toHaveCount(0)
      await expect(card.locator('.engine-card-line')).toHaveText(`模型大小 ${model.size}`)
    }
    await settings.screenshot({ path: '/private/tmp/mqmz-speech-settings-ui.png' })
  } finally { await application.close(); await rm(directory, { recursive: true, force: true }) }
})

test('model cards download with progress, apply a verified model and uninstall only its directory', async () => {
  test.skip(!process.env.MQMZ_WHISPER_TEST_MODEL, 'Requires official base weights as a local fixture')
  const directory = await mkdtemp(join(resolve('.'), '.mqmz-model-settings-'))
  const models = join(directory, 'engines/whisper/models')
  await mkdir(join(models, 'base'), { recursive: true })
  await mkdir(join(models, 'small'))
  const localModels = join(directory, 'external-models')
  await mkdir(localModels)
  await symlink(process.env.MQMZ_WHISPER_TEST_MODEL!, join(localModels, 'ggml-base.bin'))
  await writeFile(join(models, 'small/keep'), 'keep')
  await symlink(process.env.MQMZ_WHISPER_TEST_MODEL!, join(models, 'base/ggml-base.bin'))
  await writeFile(join(directory, 'mqmz.settings.json'), JSON.stringify({ ...defaultSettings, speechModel: 'base', autoBackupEnabled: false }))
  const env: Record<string, string> = { ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)), MQMZ_DATA_DIR: directory, MQMZ_EAGER_WINDOWS: '0' }
  delete env.ELECTRON_RUN_AS_NODE
  const application = await electron.launch({ args: [resolve('.')], env }).catch(async error => { await rm(directory, { recursive: true, force: true }); throw error })
  try {
    await expect.poll(() => application.windows().some(page => page.url().includes('view=pet'))).toBe(true)
    const pet = application.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    await expect.poll(() => application.windows().some(page => page.url().includes('view=settings'))).toBe(true)
    const settings = application.windows().find(page => page.url().includes('view=settings'))!
    await settings.getByRole('button', { name: '语音识别', exact: true }).click()
    const card = settings.locator('.engine-card').filter({ has: settings.locator('.engine-card-title', { hasText: /^\s*whisper\.cpp base\s*$/ }) })
    await expect(card.locator('.engine-status')).toHaveText('正在使用')
    await expect(card).toHaveClass(/installed/)
    await expect(card.getByRole('button', { name: '应用', exact: true })).toBeDisabled()
    const small = settings.locator('.engine-card').filter({ hasText: 'whisper.cpp small' })
    await expect(small.getByRole('button', { name: '应用', exact: true })).toBeDisabled()
    await application.evaluate(({ dialog }, selectedDirectory) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selectedDirectory] })
    }, localModels)
    await settings.getByRole('button', { name: '使用本地模型…', exact: true }).click()
    const localCard = settings.locator('.engine-card').filter({ hasText: 'whisper.cpp base（本地）' })
    await expect(localCard.locator('.engine-status')).toHaveText('可用')
    await localCard.getByRole('button', { name: '应用', exact: true }).click()
    await expect(localCard.locator('.engine-status')).toHaveText('正在使用')
    await expect(card.locator('.engine-status')).toHaveText('可用')
    await expect.poll(async () => {
      const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
      return snapshot.ok && snapshot.value.speech?.ready
    }).toBe(true)
    await localCard.screenshot({ path: '/private/tmp/mqmz-local-voice-model.png' })
    await card.getByRole('button', { name: '应用', exact: true }).click()
    await expect(card.locator('.engine-status')).toHaveText('正在使用')
    await card.getByRole('button', { name: '卸载', exact: true }).click()
    await expect(card.locator('.engine-status')).toHaveText('未安装')
    await expect(access(join(models, 'base'))).rejects.toThrow()
    await access(join(models, 'small/keep'))
    await access(process.env.MQMZ_WHISPER_TEST_MODEL!)
    // Controlled transfer of genuine weights covers UI progress separately from the real remote-download test.
    const server = createServer((_request, response) => {
      const stream = createReadStream(process.env.MQMZ_WHISPER_TEST_MODEL!, { highWaterMark: 1024 * 1024 })
      void (async () => {
        for await (const chunk of stream) {
          await new Promise(resolve => setTimeout(resolve, 15))
          if (!response.write(chunk)) await once(response, 'drain')
        }
        response.end()
      })().catch(() => response.destroy())
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address() as { port: number }
    await application.evaluate(({ session }, url) => {
      const original = globalThis.fetch
      session.fromPartition('mqmz-voice-model-download', { cache: false }).fetch = (_input, init) => original(url, init)
    }, `http://127.0.0.1:${address.port}/base`)
    try {
    await card.getByRole('button', { name: '下载', exact: true }).click()
    await expect(card.getByRole('progressbar')).toBeVisible()
    await expect(card.locator('.speech-download-percentage')).toHaveText(/^[0-9]+%$/)
    await expect(card.getByRole('button', { name: '使用本地引擎…', exact: true })).toHaveCount(0)
    await expect(settings.getByRole('button', { name: '使用本地模型…', exact: true })).toBeEnabled()
    await expect(card.getByRole('button', { name: /下载中/ })).toHaveCount(0)
    await expect(card.getByRole('button', { name: '下载', exact: true })).toHaveCount(0)
    await expect(card.getByRole('button', { name: '卸载', exact: true })).toHaveCount(0)
    const cancel = card.getByRole('button', { name: '取消', exact: true })
    await expect(cancel).toBeEnabled()
    await expect(cancel).toHaveClass(/danger/)
    await card.screenshot({ path: '/private/tmp/mqmz-model-downloading.png' })
    await expect(card.getByRole('button', { name: '应用', exact: true })).toBeDisabled()
    await cancel.click()
    await expect(card.locator('.engine-status')).toHaveText('未安装')
    await expect(access(join(models, 'base/download.part'))).rejects.toThrow()
    await access(join(models, 'small/keep'))
    await card.getByRole('button', { name: '下载', exact: true }).click()
    await expect(card.locator('.engine-status')).toHaveText('可用', { timeout: 20_000 })
    await expect(card).not.toHaveClass(/installed/)
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechModel).toBe('')
    await expect(card.getByRole('button', { name: '卸载', exact: true })).toBeVisible()
    await expect(card.getByRole('button', { name: '应用', exact: true })).toBeEnabled()
    await card.getByRole('button', { name: '应用', exact: true }).click()
    await expect(card.locator('.engine-status')).toHaveText('正在使用')
    await expect(card).toHaveClass(/installed/)
    expect((await settings.evaluate(() => window.mqmz!.petVoiceSetup('apply', 'small'))).ok).toBe(false)
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechModel).toBe('base')
    await settings.screenshot({ path: '/private/tmp/mqmz-model-settings.png' })
    await card.getByRole('button', { name: '卸载', exact: true }).click()
    await expect(card.getByRole('button', { name: '下载', exact: true })).toBeVisible()
    await access(join(models, 'small/keep'))
    } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())) }
  } finally { await application.close(); await rm(directory, { recursive: true, force: true }) }
})
