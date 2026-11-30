import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { MailDatabase } from '../../src/main/mail-db'
import { defaultSettings } from '../../src/shared/settings'
import { waitForAppWindows } from './app-windows'

let application: ElectronApplication
let mail: Page
let directory: string
const rendererErrors: string[] = []

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'mqmz-mail-list-layout-'))
  const data = join(directory, 'data')
  await mkdir(data, { recursive: true })
  await writeFile(join(data, 'mqmz.settings.json'), JSON.stringify({ ...defaultSettings, autoBackupEnabled: false }))
  const db = new MailDatabase(join(data, 'mqmz.mail.db'))
  let accountId = ''
  for (let index = 0; index < 6; index++) {
    const account = db.addAccount({ provider: 'qq', email: `layout-${index}@example.com`, displayName: `测试账户 ${index + 1}` })
    if (!index) accountId = account.id
    db.replaceFolders(account.id, Array.from({ length: 10 }, (_, folder) => ({
      path: folder ? `Folder-${folder}` : 'INBOX', name: folder ? `文件夹 ${folder}` : '收件箱',
      kind: folder ? 'other' as const : 'inbox' as const, unread: 0, total: folder ? 0 : 30,
    })))
  }
  const now = Date.now()
  db.upsertMessages(accountId, 'INBOX', Array.from({ length: 30 }, (_, index) => ({
    uid: index + 1, subject: `测试邮件 ${index + 1}`, fromName: '测试发件人',
    fromAddress: 'sender@example.com', date: now - index * 60_000,
    snippet: '邮件列表滚动验证', unread: false, hasAttachments: false,
  })))
  for (let uid = 1; uid <= 30; uid++) db.saveMessageDetail(accountId, 'INBOX', uid, { bodyText: '本地缓存正文', attachments: [] })
  db.close()
  const environment = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  environment.MQMZ_DATA_DIR = data
  environment.MQMZ_DEEPSEEK_MODELS_URL = 'http://127.0.0.1:1/models'
  delete environment.ELECTRON_RUN_AS_NODE
  application = await electron.launch({ args: [resolve('.')], env: environment })
  await waitForAppWindows(application)
  const pet = application.windows().find(page => page.url().includes('view=pet'))!
  mail = application.windows().find(page => page.url().includes('view=mail'))!
  mail.on('pageerror', error => rendererErrors.push(error.message))
  mail.on('console', message => {
    if (message.type() === 'error') rendererErrors.push(message.text())
  })
  await pet.evaluate(id => window.mqmz!.command({ type: 'mail-open', accountId: id }), accountId)
})

test.afterAll(async () => {
  await application?.close()
  await rm(directory, { recursive: true, force: true })
})

test('account and folder titles align while headers stay fixed during independent scrolling', async () => {
  await expect(mail).toHaveURL(/view=mail/)
  await expect(mail).toHaveTitle(/邮件/)
  await expect(mail.locator('.mail-message')).toHaveCount(30)
  if (await mail.locator('.toast-item').count()) {
    await mail.locator('.toast-item').first().click()
    await expect(mail.locator('.toast-item')).toHaveCount(0)
  }
  const leftTitle = mail.locator('.mail-accounts-title > span')
  const rightTitle = mail.locator('.mail-list-head > span:first-child')
  await expect(leftTitle).toHaveCSS('font-size', '12px')
  await expect(rightTitle).toHaveCSS('font-size', '12px')
  const left = (await leftTitle.boundingBox())!
  const right = (await rightTitle.boundingBox())!
  expect(Math.abs(left.y + left.height / 2 - (right.y + right.height / 2))).toBeLessThanOrEqual(1)
  const header = (await mail.locator('.mail-accounts-head').boundingBox())!
  const firstAccount = (await mail.locator('.mail-account').first().boundingBox())!
  expect(firstAccount.y - (header.y + header.height)).toBeLessThanOrEqual(1)
  const compose = (await mail.locator('.mail-compose svg').boundingBox())!
  const add = (await mail.locator('.mail-account-add svg').boundingBox())!
  const settings = (await mail.locator('.mail-settings svg').boundingBox())!
  expect(add.x - (compose.x + compose.width)).toBeCloseTo(8, 0)
  expect(settings.x - (add.x + add.width)).toBeCloseTo(8, 0)
  // Align the visible settings icon with the selected account, not its button
  // hit area or the sidebar divider.
  expect(Math.abs(settings.x + settings.width - (firstAccount.x + firstAccount.width))).toBeLessThanOrEqual(1)
  await expect(mail.locator('.mail-accounts-head button')).toHaveCount(4)
  for (const button of await mail.locator('.mail-accounts-head button').all()) {
    await button.hover()
    await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  }
  const fixed = ['.mail-accounts-head', '.mail-list-head', '.mail-search']
  const before = await Promise.all(fixed.map(selector => mail.locator(selector).boundingBox()))
  const firstMessage = (await mail.locator('.mail-message').first().boundingBox())!
  await mail.screenshot({ path: '/tmp/mqmz-mail-list-layout.png' })
  await mail.screenshot({
    path: '/tmp/mqmz-mail-toolbar-aligned.png',
    clip: { x: header.x, y: header.y, width: header.width, height: header.height + firstAccount.height },
  })
  for (const selector of ['.mail-account-list', '.mail-messages']) {
    await mail.locator(selector).evaluate(element => { element.scrollTop = 240 })
    await expect.poll(() => mail.locator(selector).evaluate(element => element.scrollTop)).toBeGreaterThan(100)
  }
  const after = await Promise.all(fixed.map(selector => mail.locator(selector).boundingBox()))
  expect(after).toEqual(before)
  expect((await mail.locator('.mail-account').first().boundingBox())!.y).toBeLessThan(firstAccount.y - 100)
  expect((await mail.locator('.mail-message').first().boundingBox())!.y).toBeLessThan(firstMessage.y - 100)
  await mail.screenshot({ path: '/tmp/mqmz-mail-list-scrolled.png' })
  expect(rendererErrors).toEqual([])
})
