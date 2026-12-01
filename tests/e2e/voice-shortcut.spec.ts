import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

test('custom shortcut saves, reports conflicts without replacing the old key, and survives restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-shortcut-'))
  const env: Record<string, string> = { ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)), MQMZ_DATA_DIR: directory, MQMZ_EAGER_WINDOWS: '0' }
  delete env.ELECTRON_RUN_AS_NODE
  let app = await electron.launch({ args: [resolve('.')], env })
  async function openSettings() {
    await expect.poll(() => app.windows().some(page => page.url().includes('view=pet'))).toBe(true)
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    await expect.poll(() => app.windows().some(page => page.url().includes('view=settings'))).toBe(true)
    const page = app.windows().find(page => page.url().includes('view=settings'))!
    await page.getByRole('button', { name: '语音识别', exact: true }).click()
    return page
  }
  try {
    let page = await openSettings()
    await expect(page.getByRole('button', { name: '重置', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '自定义' }).click()
    const shortcutRow = page.locator('.voice-shortcut-row')
    await expect(shortcutRow.getByRole('textbox', { name: '按下快捷键' })).toBeVisible()
    await expect(shortcutRow.getByRole('button', { name: '自定义' })).toHaveCount(0)
    const input = page.getByRole('textbox', { name: '按下快捷键', exact: true })
    await input.focus()
    await page.keyboard.down('Control')
    await expect(input).toHaveValue(process.platform === 'darwin' ? 'Control' : 'Ctrl')
    await expect(shortcutRow.getByRole('button', { name: '保存' })).toBeDisabled()
    await page.keyboard.down('Alt')
    await expect(input).toHaveValue(process.platform === 'darwin' ? 'Control + Option' : 'Ctrl + Alt')
    await page.keyboard.down('F9')
    await expect(input).toHaveValue(process.platform === 'darwin' ? 'Control + Option + F9' : 'Ctrl + Alt + F9')
    await expect(shortcutRow.getByRole('status')).toHaveText('快捷键可用')
    expect(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+F9'))).toBe(false)
    expect(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Alt+Shift+V'))).toBe(true)
    await page.keyboard.up('F9')
    await page.keyboard.up('Alt')
    await page.keyboard.up('Control')
    await page.screenshot({ path: '/private/tmp/mqmz-shortcut-settings.png' })
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByText('快捷键可用，已保存。')).toHaveCount(0)
    await expect(input).toHaveCount(0)
    await expect(page.getByRole('button', { name: '重置', exact: true })).toBeVisible()
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechShortcut).toBe('Control+Alt+F9')
    await page.getByRole('button', { name: '自定义' }).click()
    await input.press(process.platform === 'darwin' ? 'Meta+Shift+M' : 'Control+Shift+M')
    await expect(shortcutRow.getByRole('alert')).toHaveText('快捷键不可用')
    await expect(shortcutRow.getByRole('button', { name: '保存' })).toBeDisabled()
    await page.screenshot({ path: '/private/tmp/mqmz-shortcut-conflict.png' })
    await expect(shortcutRow.locator('.settings-info + .voice-shortcut-error')).toHaveCount(1)
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechShortcut).toBe('Control+Alt+F9')
    await page.getByRole('button', { name: '取消', exact: true }).click()
    await expect(shortcutRow.getByRole('alert')).toHaveCount(0)
    // Occupy the default combination to prove reset leaves the old shortcut intact on conflict.
    expect(await app.evaluate(({ globalShortcut }) => globalShortcut.register('Alt+Shift+V', () => {}))).toBe(true)
    await page.getByRole('button', { name: '重置', exact: true }).click()
    await expect(shortcutRow.getByRole('alert')).toHaveText('快捷键不可用')
    expect(JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechShortcut).toBe('Control+Alt+F9')
    await app.evaluate(({ globalShortcut }) => globalShortcut.unregister('Alt+Shift+V'))
    await page.getByRole('button', { name: '重置', exact: true }).click()
    await expect(shortcutRow.getByRole('alert')).toHaveCount(0)
    await expect.poll(async () => JSON.parse(await readFile(join(directory, 'mqmz.settings.json'), 'utf8')).speechShortcut).toBe('Alt+Shift+V')
    await app.close()
    app = await electron.launch({ args: [resolve('.')], env })
    page = await openSettings()
    await expect(page.locator('.settings-row').filter({ hasText: '快捷键' })).toContainText('V')
    const state = await page.evaluate(() => window.mqmz!.snapshot())
    expect(state.ok && state.value.speech?.shortcutRegistered).toBe(true)
  } finally { await app.close(); await rm(directory, { recursive: true, force: true }) }
})
