import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { MailDatabase } from '../../src/main/mail-db'
import { defaultSettings } from '../../src/shared/settings'
import { waitForAppWindows } from './app-windows'

let application: ElectronApplication
let directory: string
let settings: Page
let pet: Page
let data: string
let attachments: string
let screenshots: string

test.beforeAll(async () => {
  // Stay inside the checkout so this is a real path under the current home.
  directory = await mkdtemp(join(resolve('.'), '.mqmz-settings-information-'))
  data = join(directory, 'data')
  attachments = join(directory, 'attachments')
  screenshots = join(directory, 'screenshots')
  await Promise.all([data, attachments, screenshots].map(path => mkdir(path, { recursive: true })))
  await writeFile(join(data, 'mqmz.settings.json'), JSON.stringify({
    ...defaultSettings, autoBackupEnabled: false,
    screenshotFolder: screenshots, agentAttachmentDir: attachments,
  }))
  await writeFile(join(data, 'mqmz.mail.json'), JSON.stringify({
    version: 1, syncMinutes: 60, notify: false, unreadBadge: true,
    attachmentDir: attachments, retentionDays: 90,
  }))
  const db = new MailDatabase(join(data, 'mqmz.mail.db'))
  db.addAccount({ provider: 'qq', email: 'settings@example.com', displayName: '字号验证' })
  db.close()
  const environment = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  environment.MQMZ_DATA_DIR = data
  environment.MQMZ_DEEPSEEK_MODELS_URL = 'http://127.0.0.1:1/models'
  delete environment.ELECTRON_RUN_AS_NODE
  application = await electron.launch({ args: [resolve('.')], env: environment })
  await waitForAppWindows(application)
  pet = application.windows().find(page => page.url().includes('view=pet'))!
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
  settings = application.windows().find(page => page.url().includes('view=settings'))!
})

test.afterAll(async () => {
  await application?.close()
  await rm(directory, { recursive: true, force: true })
})

test('settings paths use a middle ellipsis only when needed and keep full saved values', async () => {
  for (const [section, path, selector] of [
    ['data', data, '.settings-path'],
    ['shelf', screenshots, '.settings-path'],
    ['ai', attachments, '.settings-path'],
    ['mail', attachments, '.mail-path[title]'],
  ] as const) {
    await pet.evaluate(value => window.mqmz!.command({ type: 'settings-section', section: value }), section)
    const field = settings.locator(selector)
    await expect(field).toHaveAttribute('title', path)
    await expect(field).toHaveCSS('font-size', '12px')
    await field.evaluate(element => {
      Object.assign((element as HTMLElement).style, { flex: 'none', width: '2000px', maxWidth: 'none' })
    })
    await expect(field).toHaveText(path)
    await field.evaluate(element => { (element as HTMLElement).style.width = '160px' })
    await expect.poll(() => field.textContent()).toMatch(/^.+….+$/)
    const displayed = (await field.textContent())!
    const [start, end] = displayed.split('…')
    expect(path.startsWith(start!)).toBe(true)
    expect(path.endsWith(end!)).toBe(true)
    expect(await field.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await field.evaluate(element => { (element as HTMLElement).removeAttribute('style') })
    for (const information of await settings.locator('.settings-value, .mail-path, .mail-status, .ai-latency, .settings-quota-state').all())
      await expect(information).toHaveCSS('font-size', '12px')
  }
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-update', patch: { agentAttachmentDir: '/tmp' } }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'ai' }))
  await expect(settings.locator('.settings-path')).toHaveText('/tmp')
  await pet.evaluate(value => window.mqmz!.command({ type: 'settings-update', patch: { agentAttachmentDir: value } }), attachments)
  const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(snapshot.ok).toBe(true)
  if (!snapshot.ok) return
  expect(snapshot.value.dataDir).toBe(data)
  expect(snapshot.value.settings.agentAttachmentDir).toBe(attachments)
  expect(snapshot.value.mail.config.attachmentDir).toBe(attachments)
  expect(snapshot.value.settings.screenshotFolder).toBe(screenshots)

  await application.evaluate(() => {
    globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ id: 'deepseek-flash' }] }), {
      headers: { 'Content-Type': 'application/json' },
    })
  })
  const agent = application.windows().find(page => page.url().includes('view=agent'))!
  const configured = await agent.evaluate(() => window.mqmz!.command({ type: 'agent-config', apiKey: 'sk-layout-test' }))
  expect(configured.ok).toBe(true)
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'ai' }))
  const latency = await settings.getByRole('button', { name: '延迟测试', exact: true }).boundingBox()
  const remove = await settings.getByRole('button', { name: '删除', exact: true }).boundingBox()
  expect(latency && remove).toBeTruthy()
  for (const label of ['默认推理模型', '默认图像模型', '默认视频模型', '默认音频模型']) {
    const field = settings.getByRole('combobox', { name: label, exact: true })
    await expect(field).toBeVisible()
    const box = await field.boundingBox()
    expect(box).toBeTruthy()
    expect(Math.abs(box!.x - latency!.x), label).toBeLessThanOrEqual(1)
    expect(Math.abs(box!.x + box!.width - (remove!.x + remove!.width)), label).toBeLessThanOrEqual(1)
  }
  await settings.screenshot({ path: '/tmp/mqmz-default-model-settings.png' })
})
