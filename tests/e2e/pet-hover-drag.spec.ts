import { _electron as electron, expect, test } from '@playwright/test'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { waitForAppWindows } from './app-windows'

test('grabbing a pet with the hover wheel open hides the wheel and moves the native window', async () => {
  const helper = process.env.MQMZ_CURSOR_HELPER
  test.skip(process.platform !== 'darwin' || !helper, 'Requires the macOS cursor helper')
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-hover-drag-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  env.MQMZ_DATA_DIR = join(directory, 'data')
  delete env.ELECTRON_RUN_AS_NODE
  let app = await electron.launch({ args: [resolve('.')], env })
  const nativeLogs: string[] = []
  app.process().stderr?.on('data', value => nativeLogs.push(String(value)))
  const original = await app.evaluate(({ screen }) => screen.getCursorScreenPoint())
  const warp = (x: number, y: number) => promisify(execFile)(helper!, [String(x), String(y)])
  try {
    await waitForAppWindows(app)
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    const errors: string[] = []
    pet.on('pageerror', error => errors.push(error.message))
    await app.evaluate(({ BrowserWindow, screen }) => {
      const pet = BrowserWindow.getAllWindows().find(window => window.getTitle().includes('交互标记'))!
      const area = screen.getPrimaryDisplay().workArea
      pet.setPosition(area.x + Math.round(area.width / 2), area.y + Math.round(area.height / 2))
    })
    const snapshot = async () => {
      const result = await pet.evaluate(() => window.mqmz!.snapshot())
      if (!result.ok) throw new Error(result.error)
      return result.value
    }
    const initial = (await snapshot()).petBounds
    const openWheel = async () => {
      const bounds = (await snapshot()).petBounds
      const box = (await pet.locator('.marker').boundingBox())!
      await warp(bounds.x + box.x + box.width / 2, bounds.y + box.y + box.height / 2)
      await pet.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await expect(pet.locator('.donut-ring')).toBeVisible()
      // Resize and opening animations must settle before measuring the grab point.
      await expect.poll(async () => (await snapshot()).wheelOpen).toBe(true)
      const expanded = (await snapshot()).petBounds
      const marker = (await pet.locator('.marker').boundingBox())!
      const point = { x: marker.x + marker.width / 2, y: marker.y + marker.height / 2 }
      await warp(expanded.x + point.x, expanded.y + point.y)
      await pet.mouse.move(point.x, point.y)
    }
    await openWheel()
    const origin = await app.evaluate(({ screen }) => screen.getCursorScreenPoint())
    await pet.mouse.down()
    await expect(pet.locator('.donut-ring')).toHaveCount(0)
    await expect(pet.locator('.marker')).toHaveClass(/lifted/)
    await expect.poll(async () => (await snapshot()).petBounds).toEqual(initial)
    await expect.poll(async () => (await snapshot()).wheelOpen).toBe(false)
    // A hover-open request already queued before the grab must not resize a drag.
    await pet.evaluate(() => window.mqmz!.command({ type: 'wheel', open: true }))
    await expect.poll(async () => (await snapshot()).wheelOpen).toBe(false)
    await pet.waitForTimeout(700)
    await expect(pet.locator('.donut-ring')).toHaveCount(0)
    await warp(origin.x - 60, origin.y - 45)
    await expect.poll(async () => (await snapshot()).petBounds).toEqual({ ...initial, x: initial.x - 60, y: initial.y - 45 })
    const marker = (await pet.locator('.marker').boundingBox())!
    await pet.mouse.move(marker.x + marker.width / 2 + 8, marker.y + marker.height / 2)
    await pet.screenshot({ path: '/tmp/mqmz-hover-pet-drag.png' })
    await pet.mouse.up()
    await expect(pet.locator('.marker')).not.toHaveClass(/lifted/)
    await expect.poll(async () => (await snapshot()).events.some(event => event.message.includes('拖动结束'))).toBe(true)
    const released = { ...initial, x: initial.x - 60, y: initial.y - 45 }
    await warp(origin.x - 200, origin.y - 170)
    await pet.waitForTimeout(1000)
    await expect(pet.locator('.marker')).not.toHaveClass(/lifted|ponder/)
    expect((await snapshot()).petBounds).toEqual(released)
    await expect.poll(async () => JSON.parse(await readFile(join(env.MQMZ_DATA_DIR, 'mqmz.window-state.json'), 'utf8')).bounds).toEqual(released)
    // Pointer cancellation must release the drag and allow a new hover wheel.
    await pet.waitForTimeout(650)
    await openWheel()
    await pet.mouse.down()
    await expect(pet.locator('.donut-ring')).toHaveCount(0)
    await pet.locator('.marker').dispatchEvent('pointercancel', { pointerId: 1 })
    await pet.mouse.up()
    await expect(pet.locator('.marker')).not.toHaveClass(/lifted/)
    await pet.waitForTimeout(650)
    await openWheel()
    await pet.mouse.move(0, 0)
    await warp(initial.x - 400, initial.y - 300)
    await expect.poll(async () => (await snapshot()).wheelOpen).toBe(false)
    expect((await snapshot()).petBounds).toEqual(released)
    await pet.screenshot({ path: '/tmp/mqmz-hover-pet-restored.png' })
    expect(errors).toEqual([])
    expect(nativeLogs.join('')).not.toContain('Window move completed without beginning')
    await app.close()
    app = await electron.launch({ args: [resolve('.')], env })
    await waitForAppWindows(app)
    const restored = app.windows().find(page => page.url().includes('view=pet'))!
    await expect.poll(async () => {
      const result = await restored.evaluate(() => window.mqmz!.snapshot())
      return result.ok && result.value.petBounds
    }).toEqual(released)
  } finally {
    await app.close()
    await warp(original.x, original.y)
    await rm(directory, { recursive: true, force: true })
  }
})
