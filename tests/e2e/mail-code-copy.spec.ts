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
let accountId: string
let previousClipboard: string

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'mqmz-mail-code-copy-'))
  const data = join(directory, 'data')
  await mkdir(data, { recursive: true })
  await writeFile(join(data, 'mqmz.settings.json'), JSON.stringify({
    ...defaultSettings, autoBackupEnabled: false,
  }))
  const db = new MailDatabase(join(data, 'mqmz.mail.db'))
  accountId = db.addAccount({ provider: 'qq', email: 'self@example.com' }).id
  db.replaceFolders(accountId, [
    { path: 'INBOX', name: '收件箱', kind: 'inbox', unread: 0, total: 1 },
    { path: 'Sent', name: '已发送', kind: 'sent', unread: 0, total: 2 },
  ])
  const now = Date.now()
  for (const [folder, uid, code, expired] of [
    ['INBOX', 1, '123456', false],
    ['Sent', 2, '932245', false],
    ['Sent', 3, '111111', true],
  ] as const) {
    db.upsertMessages(accountId, folder, [{
      uid, subject: expired ? '过期验证码' : '测试验证码',
      fromAddress: expired ? 'expired@example.com' : 'self@example.com',
      date: now, snippet: `验证码 ${code}`, unread: false, hasAttachments: false,
    }])
    db.saveMessageDetail(accountId, folder, uid, {
      bodyText: `验证码 ${code}`, code,
      codeExpiresAt: now + (expired ? -60_000 : 600_000), attachments: [],
    })
  }
  db.close()
  const env = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  env.MQMZ_DATA_DIR = data
  env.MQMZ_DEEPSEEK_MODELS_URL = 'http://127.0.0.1:1/models'
  delete env.ELECTRON_RUN_AS_NODE
  application = await electron.launch({ args: [resolve('.')], env })
  await waitForAppWindows(application)
  previousClipboard = await application.evaluate(({ clipboard }) => clipboard.readText())
  mail = application.windows().find(page => page.url().includes('view=mail'))!
  const pet = application.windows().find(page => page.url().includes('view=pet'))!
  await pet.evaluate(id => window.mqmz!.command({ type: 'mail-open', accountId: id }), accountId)
})

test.afterAll(async () => {
  if (application) {
    await application.evaluate(({ clipboard }, text) => clipboard.writeText(text), previousClipboard ?? '')
    await application.close()
  }
  await rm(directory, { recursive: true, force: true })
})

test('收件箱和自己发送的验证码写入真实系统剪贴板', async () => {
  for (const [folder, uid, code] of [
    ['INBOX', 1, '123456'], ['Sent', 2, '932245'],
  ] as const) {
    await mail.evaluate(async ({ accountId, folder, uid }) => {
      await window.mqmz!.command({ type: 'mail-folder', accountId, folder })
      await window.mqmz!.command({ type: 'mail-select', uid })
    }, { accountId, folder, uid })
    await expect(mail.locator('.mail-code')).toHaveText(code)
    await expect(mail.locator('.mail-code')).toBeEnabled()
    await application.evaluate(({ clipboard }) => clipboard.writeText('mqmz-before-copy'))
    await mail.locator('.mail-code').click()
    await expect.poll(() => application.evaluate(({ clipboard }) => clipboard.readText()), {
      timeout: 3000,
    }).toBe(code)
    await expect(mail.locator('.toast-item.toast-success').last()).toContainText('验证码已复制')
    await expect(mail.locator('.toast-item.toast-error')).toHaveCount(0)
  }
  await mail.screenshot({ path: '/tmp/mqmz-mail-code-copied.png' })
})

test('过期验证码禁止复制且主进程拒绝无验证码的请求', async () => {
  await mail.evaluate(async accountId => {
    await window.mqmz!.command({ type: 'mail-folder', accountId, folder: 'Sent' })
    await window.mqmz!.command({ type: 'mail-select', uid: 3 })
  }, accountId)
  await expect(mail.locator('.mail-code')).toBeDisabled()
  await application.evaluate(({ clipboard }) => clipboard.writeText('mqmz-unchanged'))
  const expired = await mail.evaluate(() => window.mqmz!.command({ type: 'mail-copy-code' }))
  expect(expired.ok).toBe(false)
  await mail.evaluate(accountId => window.mqmz!.command({ type: 'mail-folder', accountId, folder: 'INBOX' }), accountId)
  await expect(mail.locator('.mail-code')).toHaveCount(0)
  const empty = await mail.evaluate(() => window.mqmz!.command({ type: 'mail-copy-code' }))
  expect(empty.ok).toBe(false)
  expect(await application.evaluate(({ clipboard }) => clipboard.readText())).toBe('mqmz-unchanged')
})
