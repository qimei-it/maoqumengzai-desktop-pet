import { _electron as electron, expect, test } from '@playwright/test'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { defaultSettings } from '../../src/shared/settings'
import { builtinPetDefinitions } from '../../src/shared/pet-builtins'
import { waitForAppWindows } from './app-windows'

const poses = ['base', 'blink', 'focus', 'lifted', 'music', 'ponder']
const bundled = builtinPetDefinitions.filter((item) => item.id !== 'default')

test('promoting a saved pet preserves its edited profile once', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-builtin-migration-'))
  const data = join(directory, 'data')
  const item = builtinPetDefinitions.find(pet => pet.defaultName === '阿问')!
  const legacy = join(data, 'pets', item.id)
  await mkdir(legacy, { recursive: true })
  await cp(resolve('resources/pet', item.id), legacy, { recursive: true })
  await writeFile(join(legacy, 'pet.json'), JSON.stringify({
    version: 1, id: item.id, name: '改名的阿问', address: '朋友', prompt: '我自己的提示词',
    styleId: item.styleId, styleName: '复古像素', species: item.species,
    model: 'doubao-seedream-5-5-261028', createdAt: Date.now(),
    poses: Object.fromEntries(poses.map(pose => [pose, `${pose}.png`])),
  }))
  const oldSettings: Record<string, unknown> = { ...defaultSettings, petId: item.id, petName: '改名的阿问' }
  for (const prefix of ['awen', 'ayue', 'xiaozhi']) for (const suffix of ['Name', 'Address', 'Prompt']) delete oldSettings[prefix + suffix]
  await writeFile(join(data, 'mqmz.settings.json'), JSON.stringify(oldSettings))
  const env = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))
  env.MQMZ_DATA_DIR = data
  delete env.ELECTRON_RUN_AS_NODE
  let app = await electron.launch({ args: [resolve('.')], env })
  try {
    await waitForAppWindows(app)
    let pet = app.windows().find(page => page.url().includes('view=pet'))!
    let snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    if (!snapshot.ok) throw new Error('snapshot failed')
    expect(snapshot.value.petAssets).toMatchObject({ id: item.id, name: '改名的阿问', address: '朋友', prompt: '我自己的提示词' })
    expect(snapshot.value.pets.filter(card => card.id === item.id)).toHaveLength(1)
    await pet.evaluate(() => window.mqmz!.command({ type: 'pet-prompt-save', prompt: '' }))
    await app.close()
    app = await electron.launch({ args: [resolve('.')], env })
    await waitForAppWindows(app)
    pet = app.windows().find(page => page.url().includes('view=pet'))!
    snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    if (!snapshot.ok) throw new Error('snapshot failed')
    expect(snapshot.value.settings.awenPrompt).toBe('')
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('all builtins have presets, editable profiles, duplicate filtering and restart recovery', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-builtins-'))
  const data = join(directory, 'data')
  for (const item of bundled) {
    const legacy = join(data, 'pets', item.id)
    await mkdir(legacy, { recursive: true })
    await cp(resolve('resources/pet', item.id), legacy, { recursive: true })
    await writeFile(join(legacy, 'pet.json'), JSON.stringify({
      version: 1,
      id: item.id,
      name: item.defaultName,
      styleId: item.styleId,
      styleName: item.styleId === 'mqmz-retro-pixel' ? '复古像素' : '柔和水彩',
      model: 'doubao-seedream-5-5-261028',
      species: item.species,
      createdAt: Date.now(),
      poses: Object.fromEntries(poses.map((pose) => [pose, `${pose}.png`])),
    }))
  }
  const env = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))
  env.MQMZ_DATA_DIR = data
  env.MQMZ_DEEPSEEK_MODELS_URL = 'http://127.0.0.1:1/models'
  delete env.ELECTRON_RUN_AS_NODE
  let app = await electron.launch({ args: [resolve('.')], env })
  try {
    await waitForAppWindows(app)
    let pet = app.windows().find((page) => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'profile' }))
    const settings = app.windows().find((page) => page.url().includes('view=settings'))!
    const cards = settings.locator('.pet-card')
    await expect(cards).toHaveCount(builtinPetDefinitions.length)
    for (const item of builtinPetDefinitions) {
      const card = cards.filter({ hasText: item.defaultName })
      await expect(card).toHaveCount(1)
      await expect(card.locator('.pet-card-days')).toHaveText('内置形象')
      await expect(card.getByRole('button', { name: `删除${item.defaultName}的桌宠档案` })).toHaveCount(0)
    }
    for (const item of bundled) {
      const denied = await settings.evaluate((id) => window.mqmz!.command({ type: 'pet-delete', id }), item.id)
      expect(denied.ok).toBe(false)
    }

    await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-update', patch: { petName: '麻薯新名' } }))
    await pet.evaluate(() => window.mqmz!.command({ type: 'pet-address-save', address: 'Buddy' }))
    await pet.evaluate(() => window.mqmz!.command({ type: 'pet-prompt-save', prompt: '麻薯自定义提示词' }))
    let snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    if (!snapshot.ok) throw new Error('snapshot failed')
    expect(snapshot.value.settings).toMatchObject({
      defaultPetName: '麻薯新名',
      defaultPetAddress: 'Buddy',
      defaultPetPrompt: '麻薯自定义提示词',
    })
    await expect(cards.filter({ hasText: '麻薯新名' })).toHaveCount(1)

    for (const item of bundled) {
      await pet.evaluate((id) => window.mqmz!.command({ type: 'pet-select', id }), item.id)
      snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
      if (!snapshot.ok || !snapshot.value.petAssets) throw new Error('missing builtin')
      expect(snapshot.value.petAssets.prompt).toBe(defaultSettings[item.promptKey])
      expect(snapshot.value.petAssets.prompt?.length).toBeGreaterThan(20)
      expect(Object.keys(snapshot.value.petAssets.poses)).toHaveLength(6)
      for (const pose of poses)
        expect(snapshot.value.petAssets.poses[pose as keyof typeof snapshot.value.petAssets.poses]).toContain(`pet-${item.id}-${pose}`)
      const dimensions = await pet.evaluate(async (urls) => Promise.all(urls.map(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      })), Object.values(snapshot.value.petAssets.poses))
      expect(dimensions).toEqual(Array(6).fill([448, 448]))

      await pet.evaluate(({ defaultName }) => window.mqmz!.command({ type: 'settings-update', patch: { petName: `${defaultName}新名` } }), { defaultName: item.defaultName })
      await pet.evaluate(() => window.mqmz!.command({ type: 'pet-address-save', address: '姐姐' }))
      await pet.evaluate(({ defaultName }) => window.mqmz!.command({ type: 'pet-prompt-save', prompt: `${defaultName}自定义提示词` }), { defaultName: item.defaultName })
      snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
      if (!snapshot.ok || !snapshot.value.petAssets) throw new Error('missing edited builtin')
      expect(snapshot.value.petAssets).toMatchObject({
        id: item.id,
        name: `${item.defaultName}新名`,
        address: '姐姐',
        prompt: `${item.defaultName}自定义提示词`,
      })
      expect(snapshot.value.settings[item.promptKey]).toBe(`${item.defaultName}自定义提示词`)
      await expect(cards.filter({ hasText: `${item.defaultName}新名` })).toHaveCount(1)
    }

    const last = bundled.at(-1)!
    await app.close()
    app = await electron.launch({ args: [resolve('.')], env })
    await waitForAppWindows(app)
    pet = app.windows().find((page) => page.url().includes('view=pet'))!
    snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    if (!snapshot.ok || !snapshot.value.petAssets) throw new Error('snapshot failed')
    expect(snapshot.value.petAssets).toMatchObject({
      id: last.id,
      name: `${last.defaultName}新名`,
      address: '姐姐',
      prompt: `${last.defaultName}自定义提示词`,
    })
    expect(snapshot.value.pets).toHaveLength(builtinPetDefinitions.length)
    for (const item of bundled) {
      expect(snapshot.value.pets.filter((card) => card.id === item.id)).toHaveLength(1)
      expect(snapshot.value.pets.find((card) => card.id === item.id)?.builtin).toBe(true)
      expect(snapshot.value.settings[item.promptKey]).toBe(`${item.defaultName}自定义提示词`)
      expect(await readFile(join(data, 'pets', item.id, 'pet.json'), 'utf8')).toContain(item.defaultName)
    }
    await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
    snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
    if (!snapshot.ok) throw new Error('snapshot failed')
    expect(snapshot.value.settings.defaultPetPrompt).toBe('麻薯自定义提示词')
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})
