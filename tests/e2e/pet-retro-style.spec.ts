import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { waitForAppWindows } from './app-windows'

test('retro pixel selection drives all poses, retries and saved metadata', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-retro-style-'))
  const imagePath = resolve('resources/pet/caramel-source/base.png')
  const image = (await sharp(imagePath).composite([{
    input: { create: { width: 1, height: 1, channels: 4, background: { r: 180, g: 140, b: 110, alpha: 1 } } },
    left: 0,
    top: 0,
  }]).png().toBuffer()).toString('base64')
  const env = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  env.MQMZ_DATA_DIR = join(directory, 'data')
  env.MQMZ_VOLCANO_MODELS_URL = 'http://127.0.0.1:1/models'
  env.MQMZ_VOLCANO_IMAGES_URL = 'http://127.0.0.1:1/images/generations'
  delete env.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [resolve('.')], env })
  try {
    await waitForAppWindows(app)
    await app.evaluate(({ dialog }, { image, imagePath }) => {
      const globals = globalThis as typeof globalThis & { petTestPrompts: string[]; petTestReferences: string[]; petTestSizes: string[] }
      globals.petTestPrompts = []
      globals.petTestReferences = []
      globals.petTestSizes = []
      globalThis.fetch = async (input, init) => {
        if (String(input).includes('/images/generations')) {
          const body = JSON.parse(String(init?.body)) as { prompt: string; image: string; size: string }
          globals.petTestPrompts.push(body.prompt)
          globals.petTestReferences.push(body.image)
          globals.petTestSizes.push(body.size)
          await new Promise(resolve => setTimeout(resolve, 250))
          return new Response(JSON.stringify({ model: 'doubao-seedream-5-5-261028', data: [{ b64_json: image }] }), { status: 200 })
        }
        return new Response(JSON.stringify({ data: [{ id: 'doubao-seedream-5-5-261028' }] }), { status: 200 })
      }
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [imagePath] })) as typeof dialog.showOpenDialog
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
    }, { image, imagePath })
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    const settings = app.windows().find(page => page.url().includes('view=settings'))!
    const configured = await settings.evaluate(() => window.mqmz!.command({ type: 'volcano-config', apiKey: 'ark-e2e-test', test: false }))
    expect(configured, JSON.stringify(configured)).toMatchObject({ ok: true })
    await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-open' }))
    const wizard = settings.getByRole('dialog', { name: '新建桌宠' })
    await wizard.getByLabel('桌宠名字').fill('像素兔')
    await wizard.getByLabel('桌宠种类').selectOption('卡通形象')
    await wizard.getByLabel('桌宠风格').selectOption('mqmz-retro-pixel')
    await wizard.getByRole('button', { name: '添加照片' }).click()
    await expect(wizard.getByRole('button', { name: '开始生成' })).toBeEnabled()
    await wizard.getByRole('button', { name: '开始生成' }).click()
    await expect(wizard.getByRole('heading', { name: '确认基础形象' })).toBeVisible({ timeout: 30000 })
    expect(await app.evaluate(() => (globalThis as typeof globalThis & { petTestPrompts: string[] }).petTestPrompts.length)).toBe(1)
    await wizard.getByRole('button', { name: '重新生成', exact: true }).click()
    await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & { petTestPrompts: string[] }).petTestPrompts.length)).toBe(2)
    await expect(wizard.getByRole('heading', { name: '确认基础形象' })).toBeVisible({ timeout: 30000 })
    expect(await app.evaluate(() => (globalThis as typeof globalThis & { petTestPrompts: string[] }).petTestPrompts.length)).toBe(2)
    await wizard.getByRole('button', { name: '确认并继续' }).click()
    await expect(wizard.getByRole('heading', { name: '生成桌宠' })).toBeVisible()
    const generatingBox = await wizard.boundingBox()
    await expect(wizard.getByRole('heading', { name: '预览桌宠' })).toBeVisible({ timeout: 30000 })
    const previewBox = await wizard.boundingBox()
    expect(previewBox?.width).toBe(generatingBox?.width)
    expect(previewBox?.height).toBe(generatingBox?.height)
    const iconSize = await wizard.locator('.pet-wizard-refresh svg').first().boundingBox()
    const labelFont = await wizard.locator('.pet-wizard-pose-label').first().evaluate(element => parseFloat(getComputedStyle(element).fontSize))
    expect(iconSize?.height).toBe(labelFont)
    await expect.poll(() => wizard.locator('.pet-wizard-stage img').count()).toBe(6)
    const stages = wizard.locator('.pet-wizard-grid .pet-wizard-stage')
    await expect(stages).toHaveCount(6)
    for (const stage of await stages.all()) {
      const box = await stage.boundingBox()
      expect(box).not.toBeNull()
      expect(Math.abs(box!.width - box!.height)).toBeLessThan(1)
      await expect(stage.locator('img')).toHaveCSS('object-fit', 'contain')
    }
    const bodyFits = await wizard.locator('.pet-wizard-body').evaluate(element => element.scrollHeight <= element.clientHeight)
    expect(bodyFits).toBe(true)
    await expect.poll(() => wizard.locator('.pet-wizard-stage img').evaluateAll(images =>
      images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth === 448),
    )).toBe(true)
    await wizard.getByRole('button', { name: '重新生成思考' }).click()
    await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & { petTestPrompts: string[]; petTestReferences: string[] }).petTestPrompts.length), { timeout: 30000 }).toBe(8)
    await expect(wizard.getByRole('heading', { name: '预览桌宠' })).toBeVisible({ timeout: 30000 })
    const prompts = await app.evaluate(() => (globalThis as typeof globalThis & { petTestPrompts: string[]; petTestReferences: string[] }).petTestPrompts)
    expect(prompts).toHaveLength(8)
    expect(await app.evaluate(() => (globalThis as typeof globalThis & { petTestSizes: string[] }).petTestSizes)).toEqual(Array(8).fill('1024x1024'))
    const references = await app.evaluate(() => (globalThis as typeof globalThis & { petTestReferences: string[] }).petTestReferences)
    expect(references[0]).toMatch(/^data:image\/jpeg;base64,/)
    expect(references[1]).toMatch(/^data:image\/jpeg;base64,/)
    expect(references[2]).toMatch(/^data:image\/png;base64,/)
    expect(new Set(references.slice(2)).size).toBe(1)
    expect(prompts[0]).toContain('主体最长边占画布约 80%–88%')
    expect(prompts[0]).toContain('即使参考图中的主体正在跳跃')
    expect(prompts[0]).toContain('紧凑可爱的 Q 版卡通比例')
    expect(prompts[0]).toContain('约 2–2.2 头身比例')
    expect(prompts[3]).not.toContain('即使参考图中的主体正在跳跃')
    for (const prompt of prompts.slice(2)) {
      expect(prompt).toContain('图 1 是已经定稿的基础形象')
      expect(prompt).not.toContain('45%–50%')
      expect(prompt).not.toContain('设计为紧凑可爱的 Q 版卡通比例')
    }
    for (const prompt of prompts) {
      expect(prompt).toContain('复古')
      expect(prompt).toContain('像素')
      expect(prompt).not.toMatch(/水彩|厚涂/)
    }
    await settings.getByRole('button', { name: '保存并切换' }).click()
    await expect.poll(async () => {
      const result = await pet.evaluate(() => window.mqmz!.snapshot())
      return result.ok ? result.value.petAssets?.styleName : undefined
    }).toBe('复古像素')
    const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    if (!snapshot.ok || !snapshot.value.petAssets) throw new Error('Missing saved pet')
    const record = JSON.parse(await readFile(join(directory, 'data', 'pets', snapshot.value.petAssets.id, 'pet.json'), 'utf8'))
    expect(record).toMatchObject({ styleId: 'mqmz-retro-pixel', styleName: '复古像素', styleVersion: 14, species: '卡通形象' })
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})
