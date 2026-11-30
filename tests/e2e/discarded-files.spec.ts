import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { mkdir, mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { defaultSettings } from '../../src/shared/settings'
import { waitForAppWindows } from './app-windows'

let application: ElectronApplication
let pet: Page
let settings: Page
let directory: string
let data: string
const ids = [randomUUID(), randomUUID(), randomUUID()]
let restoredFolder: string

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'mqmz-discarded-files-'))
  data = join(directory, 'data')
  await mkdir(data, { recursive: true })
  await writeFile(join(data, 'mqmz.settings.json'), JSON.stringify({
    ...defaultSettings,
    autoBackupEnabled: false,
  }))
  const names = ['大文件.bin', '资料', '小文件.txt']
  const entries = []
  for (let index = 0; index < ids.length; index++) {
    const root = join(data, 'belly', ids[index]!)
    await mkdir(root, { recursive: true })
    const storedPath = join(root, names[index]!)
    if (index === 1) {
      await mkdir(join(storedPath, '子目录'), { recursive: true })
      await writeFile(join(storedPath, '子目录', '内容.bin'), Buffer.alloc(1.5 * 1024 ** 2))
      restoredFolder = join(directory, names[index]!)
    } else {
      await writeFile(storedPath, '')
      // A sparse file exercises GB formatting without writing a GB of data.
      await truncate(storedPath, index === 0 ? 1.5 * 1024 ** 3 : 2048)
    }
    entries.push({
      id: ids[index], name: names[index], size: 0,
      kind: index === 1 ? 'folder' : 'file',
      eatenAt: Date.now(), expiresAt: Date.now() + 86_400_000,
      originalPath: join(directory, names[index]!), storedPath,
    })
  }
  await writeFile(join(data, 'mqmz.belly.json'), JSON.stringify({ version: 1, entries }))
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
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'data' }))
  settings = application.windows().find(page => page.url().includes('view=settings'))!
})

test.afterAll(async () => {
  await application?.close()
  await rm(directory, { recursive: true, force: true })
})

test('discarded totals include nested folders, refresh old sizes and follow restores', async () => {
  const row = settings.locator('.settings-row').filter({
    has: settings.locator('.settings-label', { hasText: '丢掉的文件' }),
  })
  const summary = row.locator('.settings-value')
  await expect(summary).toHaveText('3 项 / 1.5 GB')
  const stored = JSON.parse(await readFile(join(data, 'mqmz.belly.json'), 'utf8'))
  expect(stored.entries.map((entry: { size: number }) => entry.size)).toEqual([
    1.5 * 1024 ** 3, 1.5 * 1024 ** 2, 2048,
  ])
  for (const [index, text] of ['2 项 / 1.5 MB', '1 项 / 2 KB', '0 项 / 0 KB'].entries()) {
    const result = await pet.evaluate(id => window.mqmz!.command({
      type: 'restore-eaten', entryId: id,
    }), ids[index]!)
    expect(result.ok, result.ok ? '' : result.error).toBe(true)
    await expect(summary).toHaveText(text)
  }
  await application.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as typeof dialog.showOpenDialog
  }, restoredFolder)
  const received = await pet.evaluate(() => window.mqmz!.selectEntry())
  expect(received.ok).toBe(true)
  const folderId = received.ok ? received.value.files.find(file => file.name === basename(restoredFolder))?.id : undefined
  expect(folderId).toBeTruthy()
  const discarded = await pet.evaluate(id => window.mqmz!.command({
    type: 'eat-files', fileIds: [], folderIds: [id],
  }), folderId!)
  expect(discarded.ok, discarded.ok ? '' : discarded.error).toBe(true)
  await expect(summary).toHaveText('1 项 / 1.5 MB')
  await application.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await row.getByRole('button', { name: '清空', exact: true }).click()
  await expect(summary).toHaveText('0 项 / 0 KB')
})
