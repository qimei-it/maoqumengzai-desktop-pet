import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('toast rounded borders stay inside the native window throughout entry and text fitting', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-bubble-outline-'))
  const env: Record<string, string> = { ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)), MQMZ_DATA_DIR: directory, MQMZ_EAGER_WINDOWS: '0' }
  delete env.ELECTRON_RUN_AS_NODE
  const application = await electron.launch({ args: [resolve('.')], env })
  try {
    await expect.poll(() => application.windows().some(page => page.url().includes('view=pet'))).toBe(true)
    const pet = application.windows().find(page => page.url().includes('view=pet'))!
    for (const [index, text] of ['复制好啦，我记下来了', '主人，我正在整理今天的待办事项，整理完成后会告诉你结果。'].entries()) {
      await pet.evaluate(text => window.mqmz!.command({ type: 'notify', text }), text)
      await expect.poll(() => application.windows().some(page => page.url().includes('view=toast'))).toBe(true)
      const toast = application.windows().find(page => page.url().includes('view=toast'))!
      await expect(toast.locator('.bubble-text')).toHaveText(text)
      const frames = await toast.evaluate(async () => {
        const body = document.querySelector('.toast-body')!
        const frames: { left: number; top: number; right: number; bottom: number }[] = []
        const started = performance.now()
        while (performance.now() - started < 350) {
          await new Promise(requestAnimationFrame)
          const box = body.getBoundingClientRect()
          frames.push({ left: box.left, top: box.top, right: innerWidth - box.right, bottom: innerHeight - box.bottom })
        }
        return frames
      })
      for (const frame of frames) {
        expect(frame.left).toBeGreaterThan(1)
        expect(frame.top).toBeGreaterThan(1)
        expect(frame.right).toBeGreaterThan(1)
        expect(frame.bottom).toBeGreaterThan(6)
      }
      // White desktop backdrop makes the entire rounded outline inspectable.
      await toast.evaluate(() => { document.body.style.background = 'white' })
      await toast.screenshot({ path: `/private/tmp/mqmz-bubble-outline-${index}.png` })
      await toast.evaluate(() => { document.body.style.background = '' })
    }
  } finally { await application.close(); await rm(directory, { recursive: true, force: true }) }
})
