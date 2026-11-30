import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { waitForAppWindows } from './app-windows'

test('reference photos fill remaining slots by local file drop or picker, up to four reads', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-pet-photo-drop-'))
  const paths = Array.from({ length: 7 }, (_, index) => join(directory, `参考 ${index + 1}.png`))
  const image = await sharp({ create: { width: 1600, height: 800, channels: 4, background: { r: 180, g: 120, b: 90, alpha: 0.8 } } }).png().toBuffer()
  await Promise.all(paths.map(path => writeFile(path, image)))
  const text = join(directory, '忽略.txt')
  const broken = join(directory, '损坏.png')
  await writeFile(text, 'not an image')
  await writeFile(broken, 'broken image')
  const env = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  env.MQMZ_DATA_DIR = join(directory, 'data')
  env.MQMZ_VOLCANO_MODELS_URL = 'http://127.0.0.1:1/models'
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [resolve('.')], env })
  try {
    await waitForAppWindows(app)
    await app.evaluate(({ dialog }, { paths, broken }) => {
      const fs = process.getBuiltinModule('node:fs/promises')!
      const { syncBuiltinESMExports } = process.getBuiltinModule('node:module')!
      const globals = globalThis as typeof globalThis & { petPhotoReads: string[]; petImageRequests: number }
      globals.petPhotoReads = []
      globals.petImageRequests = 0
      const original = fs.readFile
      fs.readFile = ((path: Parameters<typeof original>[0], ...args: unknown[]) => {
        if ([...paths, broken].includes(String(path))) globals.petPhotoReads.push(String(path))
        return Reflect.apply(original, fs, [path, ...args])
      }) as typeof original
      syncBuiltinESMExports()
      globalThis.fetch = async input => {
        if (String(input).includes('/images/generations')) globals.petImageRequests += 1
        return Response.json({ data: [{ id: 'doubao-seedream-5-5-261028' }] })
      }
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: paths.slice(4) })) as typeof dialog.showOpenDialog
    }, { paths, broken })
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    const settings = app.windows().find(page => page.url().includes('view=settings'))!
    const errors: string[] = []
    settings.on('pageerror', error => errors.push(error.message))
    settings.on('console', message => {
      if (['error', 'warning'].includes(message.type())) errors.push(message.text())
    })
    expect(await settings.title()).toContain('设置')
    expect(settings.url()).toContain('view=settings')
    expect(await settings.evaluate(() => window.mqmz!.command({ type: 'volcano-config', apiKey: 'ark-e2e-test', test: false }))).toMatchObject({ ok: true })
    const wizard = settings.getByRole('dialog', { name: '新建桌宠' })
    const snapshot = async () => {
      const result = await settings.evaluate(() => window.mqmz!.snapshot())
      if (!result.ok) throw new Error(result.error)
      return result.value
    }
    const reads = () => app.evaluate(() => (globalThis as typeof globalThis & { petPhotoReads: string[] }).petPhotoReads)
    const open = async () => {
      await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-open' }))
      await expect(wizard).toBeVisible()
      await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(0)
    }
    const files = async (selected: string[]) => {
      await settings.evaluate(() => {
        document.querySelector('#mqmz-photo-input')?.remove()
        const input = document.createElement('input')
        input.id = 'mqmz-photo-input'
        input.type = 'file'
        input.multiple = true
        input.hidden = true
        document.body.append(input)
      })
      await settings.locator('#mqmz-photo-input').setInputFiles(selected)
    }
    const drop = async () => {
      await wizard.evaluate(element => {
        const input = document.querySelector<HTMLInputElement>('#mqmz-photo-input')!
        const transfer = new DataTransfer()
        for (const file of input.files!) transfer.items.add(file)
        element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
      })
    }
    await open()
    await files([text, ...paths])
    await wizard.evaluate(element => {
      const transfer = new DataTransfer()
      for (const file of document.querySelector<HTMLInputElement>('#mqmz-photo-input')!.files!) transfer.items.add(file)
      element.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    })
    await expect(wizard).toHaveClass(/is-photo-drop/)
    await expect(wizard).toHaveCSS('outline-style', 'solid')
    await wizard.screenshot({ path: '/tmp/mqmz-pet-photo-drop-active.png' })
    await drop()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(4)
    await expect(wizard).not.toHaveClass(/is-photo-drop/)
    expect(await reads()).toEqual(paths.slice(0, 4))
    const first = (await snapshot()).petCreate.photos[0]!
    await drop()
    await expect(wizard.getByRole('alert')).toHaveText('参考照片已满4张')
    expect(await reads()).toHaveLength(4)
    await wizard.getByRole('button', { name: '移除参考 4.png', exact: true }).click()
    await wizard.getByRole('button', { name: '移除参考 3.png', exact: true }).click()
    await wizard.getByRole('button', { name: '移除参考 2.png', exact: true }).click()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(1)
    await drop()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(4)
    expect((await snapshot()).petCreate.photos[0]!.id).toBe(first.id)
    expect((await reads()).slice(4)).toEqual(paths.slice(0, 3))
    // Native file selection shares the same fill behavior and read limit.
    for (const photo of (await snapshot()).petCreate.photos.slice(2))
      await settings.evaluate(id => window.mqmz!.command({ type: 'pet-create-remove-photo', id }), photo.id)
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(2)
    await wizard.getByRole('button', { name: '添加照片' }).click()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(4)
    expect((await reads()).slice(7)).toEqual(paths.slice(4, 6))
    await expect.poll(() => wizard.locator('.pet-wizard-photo img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
    await wizard.screenshot({ path: '/tmp/mqmz-pet-photo-drop-filled.png' })
    await wizard.getByRole('button', { name: '取消', exact: true }).click()
    await open()
    // Even concurrent bridge requests cannot read more than the remaining slots.
    await files(paths.slice(0, 6))
    const concurrent = await settings.evaluate(() => {
      const selected = [...document.querySelector<HTMLInputElement>('#mqmz-photo-input')!.files!]
      return Promise.all([window.mqmz!.addPetPhotos(selected.slice(0, 3)), window.mqmz!.addPetPhotos(selected.slice(3))])
    })
    expect(concurrent.every(result => result.ok)).toBe(true)
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(4)
    expect((await reads()).slice(9)).toEqual(paths.slice(0, 4))
    await wizard.getByRole('button', { name: '取消', exact: true }).click()
    await open()
    await files([text, broken, paths[0]!])
    await drop()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(1)
    await expect(wizard.getByRole('alert')).toHaveText('照片读取失败，请重新选图')
    const fake = await settings.evaluate(() => window.mqmz!.addPetPhotos([new File(['fake'], 'fake.png', { type: 'image/png' })]))
    expect(fake.ok).toBe(false)
    expect((await snapshot()).petCreate.photos).toHaveLength(1)
    expect((await snapshot()).files).toHaveLength(0)
    expect((await snapshot()).wheelOpen).toBe(false)
    const draft = (await readdir(join(env.MQMZ_DATA_DIR, 'pets'))).find(name => name.startsWith('.draft-'))!
    const stored = await readdir(join(env.MQMZ_DATA_DIR, 'pets', draft, 'photos'))
    expect(stored).toHaveLength(1)
    const metadata = await sharp(await readFile(join(env.MQMZ_DATA_DIR, 'pets', draft, 'photos', stored[0]!))).metadata()
    expect(metadata).toMatchObject({ width: 1024, height: 512, format: 'jpeg' })
    expect((await reads()).filter(path => path === text)).toHaveLength(0)
    expect(await app.evaluate(() => (globalThis as typeof globalThis & { petImageRequests: number }).petImageRequests)).toBe(0)
    await wizard.getByRole('button', { name: '取消', exact: true }).click()
    await expect.poll(async () => (await readdir(join(env.MQMZ_DATA_DIR, 'pets'))).filter(name => name.startsWith('.draft-'))).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('native WebP file drops import and a missing main handler asks for restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-native-webp-drop-'))
  const fixture = join(directory, '参考图.webp')
  await sharp({ create: { width: 640, height: 1024, channels: 4, background: { r: 180, g: 120, b: 90, alpha: 0.8 } } }).webp().toFile(fixture)
  const paths = process.env.MQMZ_TEST_WEBP_PATHS
    ? JSON.parse(process.env.MQMZ_TEST_WEBP_PATHS) as string[]
    : [fixture]
  const env = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  env.MQMZ_DATA_DIR = join(directory, 'data')
  env.MQMZ_VOLCANO_MODELS_URL = 'http://127.0.0.1:1/models'
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [resolve('.')], env })
  try {
    await waitForAppWindows(app)
    await app.evaluate(() => {
      globalThis.fetch = async () => Response.json({ data: [{ id: 'doubao-seedream-5-5-261028' }] })
    })
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    const settings = app.windows().find(page => page.url().includes('view=settings'))!
    await settings.evaluate(() => window.mqmz!.command({ type: 'volcano-config', apiKey: 'ark-e2e-test', test: false }))
    await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-open' }))
    const wizard = settings.getByRole('dialog', { name: '新建桌宠' })
    await expect(wizard).toBeVisible()
    await settings.evaluate(() => {
      document.addEventListener('drop', event => {
        document.body.dataset.nativePhotoDropTrusted = String(event.isTrusted)
      }, { capture: true, once: true })
    })
    const cdp = await settings.context().newCDPSession(settings)
    const drop = async () => {
      const box = (await wizard.boundingBox())!
      const params = { x: box.x + box.width / 2, y: box.y + 60, data: { items: [], files: paths, dragOperationsMask: 1 } }
      await cdp.send('Input.dispatchDragEvent', { ...params, type: 'dragEnter' })
      await cdp.send('Input.dispatchDragEvent', { ...params, type: 'dragOver' })
      await cdp.send('Input.dispatchDragEvent', { ...params, type: 'drop' })
    }
    await drop()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(Math.min(4, paths.length))
    await expect(settings.locator('body')).toHaveAttribute('data-native-photo-drop-trusted', 'true')
    await expect(wizard.getByRole('alert')).toHaveCount(0)
    await expect.poll(() => wizard.locator('.pet-wizard-photo img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
    await wizard.screenshot({ path: '/tmp/mqmz-native-webp-reference-drop.png' })
    await wizard.getByRole('button', { name: '取消', exact: true }).click()
    await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-open' }))
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(0)
    // Reproduce the user's old main process with a freshly loaded preload.
    await app.evaluate(({ ipcMain }) => ipcMain.removeHandler('mqmz:pet:photos'))
    await drop()
    await expect(wizard.getByRole('alert')).toHaveText('请重启应用后再试')
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(0)
    await cdp.detach()
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})
