import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { waitForAppWindows } from './app-windows'
import { builtinPetDefinitions } from '../../src/shared/pet-builtins'

let application: ElectronApplication
let pet: Page
let settings: Page
let directory: string
let data: string
const petId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee1'

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'mqmz-pet-cards-'))
  data = join(directory, 'data')
  const pets = join(data, 'pets', petId)
  await mkdir(pets, { recursive: true })
  const poses = ['base', 'blink', 'focus', 'lifted', 'music', 'ponder']
  for (const pose of poses)
    await copyFile(
      resolve('src/renderer/assets/pet/ragdoll/base.png'),
      join(pets, `${pose}.png`),
    )
  await writeFile(
    join(pets, 'pet.json'),
    JSON.stringify({
      version: 1,
      id: petId,
      name: '测试桌宠',
      styleId: 'mqmz-watercolor',
      styleName: '麻薯柔和水彩',
      model: 'doubao-seedream-5-5-261028',
      species: '鱼',
      createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
      poses: Object.fromEntries(poses.map((pose) => [pose, `${pose}.png`])),
    }),
  )

  const environment: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  )
  environment.MQMZ_DATA_DIR = data
  environment.MQMZ_SCREENSHOT_DIR = join(directory, 'shots')
  environment.MQMZ_DEEPSEEK_MODELS_URL = 'http://127.0.0.1:1/models'
  await mkdir(environment.MQMZ_SCREENSHOT_DIR, { recursive: true })
  delete environment.ELECTRON_RUN_AS_NODE
  application = await electron.launch({
    args: [resolve('.')],
    env: environment,
  })
  await waitForAppWindows(application)
  const windows = await Promise.all(
    application
      .windows()
      .map(async (page) => ({ page, title: await page.title() })),
  )
  pet = windows.find((item) => item.title.includes('交互标记'))!.page
  settings = windows.find((item) => item.title.includes('设置'))!.page
})

test.afterAll(async () => {
  await application?.close()
  await rm(directory, { recursive: true, force: true })
})

test('deletion confirms natively and falls back when the active pet is removed', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'profile' }))
  settings = application.windows().find(page => !page.isClosed() && page.url().includes('view=settings'))!
  await pet.evaluate(id => window.mqmz!.command({ type: 'pet-select', id }), petId)
  const card = settings.locator('.pet-card').filter({ hasText: '测试桌宠' })
  await expect(settings.getByRole('button', { name: '删除麻薯的桌宠档案' })).toHaveCount(0)
  await expect(settings.getByRole('button', { name: '删除焦糖的桌宠档案' })).toHaveCount(0)
  const del = card.getByRole('button', { name: '删除测试桌宠的桌宠档案' })
  await expect(del).toBeVisible()
  const editBox = (await card.getByRole('button', { name: '编辑测试桌宠的桌宠档案' }).boundingBox())!
  const deleteBox = (await del.boundingBox())!
  expect(deleteBox.x).toBeGreaterThan(editBox.x)
  await application.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await del.click()
  await expect(card).toBeVisible()
  await expect(access(join(data, 'pets', petId))).resolves.toBeUndefined()
  await application.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await del.click()
  await expect(card).toHaveCount(0)
  await expect(access(join(data, 'pets', petId))).rejects.toThrow()
  const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(snapshot.ok && snapshot.value.pets.find(item => item.active)?.id).toBe('default')
  expect(snapshot.ok && snapshot.value.petCreate.existingNames).not.toContain('测试桌宠')
  await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-open' }))
  const wizard = settings.getByRole('dialog', { name: '新建桌宠' })
  const name = wizard.getByLabel('桌宠名字')
  await name.fill('测试桌宠')
  await expect(name).toHaveAttribute('aria-invalid', 'false')
  await name.fill('麻薯')
  await expect(wizard.getByRole('alert')).toHaveText('已经有同名桌宠，请换一个')
  await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-close' }))
  const restored = join(data, 'pets', petId)
  await mkdir(restored, { recursive: true })
  const poses = ['base', 'blink', 'focus', 'lifted', 'music', 'ponder']
  for (const pose of poses) await copyFile(resolve('src/renderer/assets/pet/ragdoll/base.png'), join(restored, `${pose}.png`))
  await writeFile(join(restored, 'pet.json'), JSON.stringify({
    version: 1, id: petId, name: '测试桌宠', styleId: 'mqmz-watercolor', styleName: '麻薯柔和水彩',
    model: 'doubao-seedream-5-5-261028', species: '鱼', createdAt: Date.now(),
    poses: Object.fromEntries(poses.map(pose => [pose, `${pose}.png`])),
  }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
})

test('the profile page lists the built-in pet and every saved pet', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
  await pet.evaluate(() =>
    window.mqmz!.command({ type: 'settings-section', section: 'profile' }),
  )
  // Settings is torn down on close, so always take the live page.
  settings = application
    .windows()
    .find((page) => !page.isClosed() && page.url().includes('view=settings'))!

  const cards = settings.locator('.pet-card')
  await expect(cards).toHaveCount(builtinPetDefinitions.length + 1)
  await expect(cards.nth(0)).toContainText('麻薯')
  await expect(cards.nth(1)).toContainText('焦糖')
  await expect(cards.nth(2)).toContainText('小克')
  await expect(cards.nth(3)).toContainText('大肥鱼')
  await expect(cards.nth(4)).toContainText('哈基米')
  await expect(cards.nth(5)).toContainText('龙娘')
  await expect(cards.nth(6)).toContainText('小格')
  await expect(cards.nth(1).locator('.pet-card-days')).toHaveText('内置形象')
  await expect(cards.nth(builtinPetDefinitions.length)).toContainText('测试桌宠')
  await expect(cards.nth(0).locator('.pet-card-days')).toHaveText('内置形象')
  await expect(cards.nth(builtinPetDefinitions.length).locator('.pet-card-days')).toHaveText(/^已陪伴 \d+ 天$/)
  for (let index = 0; index < builtinPetDefinitions.length; index += 1)
    await expect(cards.nth(index).getByRole('button', { name: /^删除.*桌宠档案$/ })).toHaveCount(0)
  const layout = await settings.evaluate(() => {
    const grid = document.querySelector<HTMLElement>('.pet-grid')!
    const cards = [...grid.querySelectorAll<HTMLElement>('.pet-card')]
    const button = document.querySelector<HTMLElement>('.pet-create-button')!
    const first = cards[0]!.getBoundingClientRect()
    const second = cards[1]!.getBoundingClientRect()
    const third = cards[2]!.querySelector<HTMLElement>('.pet-cover')!.getBoundingClientRect()
    const next = cards[3]!.getBoundingClientRect()
    return {
      sameRow: Math.abs(first.top - second.top) < 1 && Math.abs(first.top - third.top) < 1,
      aligned: Math.abs(third.right - button.getBoundingClientRect().right) < 1,
      nextRow: next.top > first.top && Math.abs(next.left - first.left) < 1,
      coverWidth: third.width,
      coverHeight: third.height,
      gap1: second.left - first.right,
      gap2: third.left - second.right,
    }
  })
  expect(layout.sameRow).toBe(true)
  expect(layout.aligned).toBe(true)
  expect(layout.nextRow).toBe(true)
  expect(layout.coverWidth).toBeGreaterThan(160)
  expect(Math.abs(layout.coverWidth - layout.coverHeight)).toBeLessThan(1)
  expect(layout.gap1).toBeCloseTo(16, 0)
  expect(Math.abs(layout.gap1 - layout.gap2)).toBeLessThan(1)
  // The built-in cat is the active one until another pet is chosen.
  await expect(cards.nth(0).locator('.pet-select')).toHaveAttribute('aria-current', 'true')

  const state = await pet.evaluate(async () => {
    const result = await window.mqmz!.snapshot()
    return result.ok ? result.value.pets : []
  })
  expect(state).toHaveLength(builtinPetDefinitions.length + 1)
  expect(state[0]).toMatchObject({ id: 'default', name: '麻薯', active: true })
  expect(state[builtinPetDefinitions.length]).toMatchObject({ id: petId, species: '鱼', active: false })
})

test('edit icon uses a theme background for pointer states and keeps keyboard focus visible', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'profile' }))
  settings = application.windows().find(page => !page.isClosed() && page.url().includes('view=settings'))!
  const edit = settings.getByRole('button', { name: '编辑焦糖的桌宠档案' })
  for (const theme of ['default', 'halloween', 'christmas'] as const) {
    await pet.evaluate(value => window.mqmz!.command({ type: 'settings-update', patch: { theme: value } }), theme)
    await settings.bringToFront()
    await edit.hover()
    await expect.poll(() => edit.evaluate(element => {
      const actual = getComputedStyle(element)
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--color-brand-soft)'
      document.body.append(probe)
      const expected = getComputedStyle(probe).backgroundColor
      probe.remove()
      return actual.backgroundColor === expected && actual.backgroundColor !== actual.color && parseFloat(actual.borderRadius) > 0
    })).toBe(true)
    await settings.mouse.down()
    await expect(edit).toHaveCSS('outline-style', 'none')
    await settings.mouse.up()
    await expect(edit).toHaveCSS('outline-style', 'none')
    await pet.evaluate(() => window.mqmz!.command({ type: 'profile-close' }))
    await settings.bringToFront()
    await settings.keyboard.press('Tab')
    await edit.focus()
    await expect(edit).toHaveCSS('outline-style', 'solid')
  }
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-update', patch: { theme: 'default' } }))
})

test('the built-in rabbit can be selected and edited independently', async () => {
  await settings.getByRole('button', { name: '编辑焦糖的桌宠档案' }).click()
  const profile = application.windows().find(page => page.url().includes('view=profile'))!
  await expect(profile.getByLabel('桌宠名字')).toHaveValue('焦糖')
  await expect(profile.locator('.profile-pose-stage img')).toHaveAttribute('src', /pet-builtin-caramel-base/)
  for (const [index, pose] of ['base', 'blink', 'focus', 'lifted', 'music', 'ponder'].entries()) {
    await profile.locator('.profile-pose-dot').nth(index).click()
    const image = profile.locator('.profile-pose-stage img')
    await expect(image).toHaveAttribute('src', new RegExp(`pet-builtin-caramel-${pose}`))
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth === 448)).toBe(true)
  }
  const state = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(state.ok && state.value.petAssets?.species).toBe('兔子')
  await profile.getByLabel('TA 对你的称呼').selectOption('Sir')
  await profile.getByRole('button', { name: '保存称呼' }).click()
  await expect.poll(async () => JSON.parse(await readFile(join(data, 'mqmz.settings.json'), 'utf8')).caramelAddress).toBe('Sir')
  await profile.getByLabel('桌宠名字').fill('小焦糖')
  await profile.getByRole('button', { name: '保存名字' }).click()
  await expect(settings.locator('.pet-card-name').nth(1)).toHaveText('小焦糖')
  const prompt = profile.getByLabel('桌宠提示词')
  await expect(prompt).toHaveAttribute('readonly', '')
  await expect(profile.getByRole('button', { name: '编辑提示词', exact: true })).toBeEnabled()
  await profile.getByRole('button', { name: '编辑提示词', exact: true }).click()
  await expect(prompt).not.toHaveAttribute('readonly', '')
  await expect(prompt).toBeFocused()
  await prompt.fill('温柔地陪伴')
  await profile.getByRole('button', { name: '保存提示词' }).click()
  await expect(prompt).toHaveAttribute('readonly', '')
  await expect(profile.getByRole('button', { name: '编辑提示词', exact: true })).toBeEnabled()
  await expect.poll(async () => JSON.parse(await readFile(join(data, 'mqmz.settings.json'), 'utf8')).caramelPrompt).toBe('温柔地陪伴')
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'builtin-caramel' }))
  await expect(profile.getByLabel('桌宠名字')).toHaveValue('小焦糖')
  await expect(profile.getByLabel('TA 对你的称呼')).toHaveValue('Sir')
  await expect(profile.getByLabel('桌宠提示词')).toHaveValue('温柔地陪伴')
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'profile-close' }))
})

test('clicking a saved pet switches to it and back', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'profile' }))
  settings = application.windows().find(page => !page.isClosed() && page.url().includes('view=settings'))!
  const cards = settings.locator('.pet-card')
  await cards.nth(0).locator('.pet-select').click()
  let result = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(result.ok && result.value.profileOpen).toBe(false)
  await cards.nth(builtinPetDefinitions.length).locator('.pet-select').click()
  await expect
    .poll(async () => {
      const result = await pet.evaluate(() => window.mqmz!.snapshot())
      return result.ok
        ? result.value.pets.find((item) => item.active)?.id
        : undefined
    })
    .toBe(petId)

  settings = application
    .windows()
    .find((page) => !page.isClosed() && page.url().includes('view=settings'))!
  await expect(settings.locator('.pet-card').nth(builtinPetDefinitions.length).locator('.pet-select')).toHaveAttribute(
    'aria-current',
    'true',
  )
  await cards.nth(builtinPetDefinitions.length).locator('.pet-select').click()
  result = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(result.ok && result.value.profileOpen).toBe(false)
  await expect(settings.getByRole('alert')).toHaveCount(0)
  await expect(cards.nth(0).locator('.pet-card-days')).toHaveText('内置形象')
  await expect(cards.nth(builtinPetDefinitions.length).locator('.pet-card-days')).toHaveText(/^已陪伴 \d+ 天$/)

  await cards.nth(0).locator('.pet-select').click()
  await expect
    .poll(async () => {
      const result = await pet.evaluate(() => window.mqmz!.snapshot())
      return result.ok
        ? result.value.pets.find((item) => item.active)?.id
        : undefined
    })
    .toBe('default')
  result = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(result.ok && result.value.profileOpen).toBe(false)
  await expect(cards.nth(0).locator('.pet-card-days')).toHaveText('内置形象')
  await expect(cards.nth(builtinPetDefinitions.length).locator('.pet-card-days')).toHaveText(/^已陪伴 \d+ 天$/)
})

test('explicit edit opens either pet in one click and renamed cards stay in sync', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'settings-section', section: 'profile' }))
  settings = application.windows().find(page => !page.isClosed() && page.url().includes('view=settings'))!
  await settings.getByRole('button', { name: '编辑麻薯的桌宠档案', exact: true }).click()
  const profile = application.windows().find((page) => page.url().includes('view=profile'))!
  await expect(profile.getByLabel('桌宠名字')).toHaveValue('麻薯')
  const defaultPrompt = profile.getByLabel('桌宠提示词')
  await expect(defaultPrompt).toBeVisible()
  await expect(defaultPrompt).toHaveAttribute('readonly', '')
  await expect(defaultPrompt).toHaveValue(/布偶猫/)
  expect(await profile.evaluate(() => innerHeight)).toBe(580)
  const promptBounds = (await defaultPrompt.boundingBox())!
  expect(promptBounds.y + promptBounds.height).toBeLessThanOrEqual(580)
  await profile.screenshot({ path: '/tmp/mqmz-profile-default.png' })
  const presetPrompt = await defaultPrompt.inputValue()
  const reset = profile.getByRole('button', { name: '重置提示词', exact: true })
  await expect(reset).toBeDisabled()
  await profile.getByRole('button', { name: '编辑提示词', exact: true }).click()
  await defaultPrompt.fill('用温柔的语气陪我聊天。')
  await profile.screenshot({ path: '/tmp/mqmz-profile-prompt-editing.png' })
  await profile.getByRole('button', { name: '保存提示词', exact: true }).click()
  await expect(defaultPrompt).toHaveAttribute('readonly', '')
  await expect.poll(async () => {
    const result = await pet.evaluate(() => window.mqmz!.snapshot())
    return result.ok ? result.value.settings.defaultPetPrompt : ''
  }).toBe('用温柔的语气陪我聊天。')
  await expect(reset).toBeEnabled()
  await profile.getByRole('button', { name: '编辑提示词', exact: true }).click()
  await defaultPrompt.fill('尚未保存的内容')
  await reset.click()
  await expect(defaultPrompt).toHaveValue(presetPrompt)
  await expect(defaultPrompt).toHaveAttribute('readonly', '')
  await expect(reset).toBeDisabled()
  await expect.poll(async () => {
    const result = await pet.evaluate(() => window.mqmz!.snapshot())
    return result.ok ? result.value.settings.defaultPetPrompt : ''
  }).toBe(presetPrompt)
  await profile.getByLabel('桌宠名字').fill('团子')
  await profile.getByRole('button', { name: '保存名字', exact: true }).click()
  await expect(settings.locator('.pet-card-name').nth(0)).toHaveText('团子')

  await settings.getByRole('button', { name: '编辑测试桌宠的桌宠档案', exact: true }).click()
  await expect(profile.getByLabel('桌宠名字')).toHaveValue('测试桌宠')
  await expect(settings.getByRole('alert')).toHaveCount(0)
  await profile.getByLabel('桌宠名字').fill('小鱼')
  await profile.getByRole('button', { name: '保存名字', exact: true }).click()
  await expect(settings.locator('.pet-card-name').nth(builtinPetDefinitions.length)).toHaveText('小鱼')
  const stored = JSON.parse(await readFile(join(data, 'pets', petId, 'pet.json'), 'utf8'))
  expect(stored.name).toBe('小鱼')
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
  await expect(settings.locator('.pet-card-name').nth(0)).toHaveText('团子')
  await pet.evaluate((id) => window.mqmz!.command({ type: 'pet-select', id }), petId)
  await expect(profile.getByLabel('桌宠名字')).toHaveValue('小鱼')
  await pet.evaluate(() => window.mqmz!.command({ type: 'profile-open' }))
})

test('the compact profile keeps prompt focus and validation inside the window', async () => {
  await pet.evaluate((id) => window.mqmz!.command({ type: 'pet-select', id }), petId)
  await pet.evaluate(() => window.mqmz!.command({ type: 'profile-open' }))
  const profile = application.windows().find((page) => page.url().includes('view=profile'))!
  const originalName = await profile.getByLabel('桌宠名字').inputValue()
  const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
  const builtinName = snapshot.ok ? snapshot.value.pets[0]!.name : '麻薯'
  const prompt = profile.getByLabel('桌宠提示词')
  await expect(prompt).toHaveAttribute('readonly', '')
  await expect(profile.getByRole('button', { name: '重置提示词', exact: true })).toHaveCount(0)
  await profile.getByRole('button', { name: '编辑提示词', exact: true }).click()
  await prompt.fill('用朋友的口吻陪我聊天。')
  await profile.getByRole('button', { name: '保存提示词', exact: true }).click()
  await expect(prompt).toHaveAttribute('readonly', '')
  await expect(profile.getByRole('button', { name: '编辑提示词', exact: true })).toBeVisible()
  const contentMetrics = (element: Element) => {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return {
      left: rect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
      top: rect.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
      width: element.clientWidth,
      height: element.clientHeight,
    }
  }
  const promptBefore = await prompt.evaluate(contentMetrics)
  await prompt.focus()
  expect(await prompt.evaluate(contentMetrics)).toEqual(promptBefore)
  const layout = await profile.evaluate(() => {
    const input = document.querySelector<HTMLTextAreaElement>('.profile-prompt-input')!
    const body = document.querySelector<HTMLElement>('.profile-body')!
    const surface = document.querySelector<HTMLElement>('.profile-surface')!
    const rect = input.getBoundingClientRect()
    const clip = body.getBoundingClientRect()
    const style = getComputedStyle(input)
    return {
      height: innerHeight,
      scroll: surface.scrollHeight - surface.clientHeight,
      contained: rect.left >= clip.left && rect.right <= clip.right && rect.bottom <= clip.bottom + 1,
      input: { left: rect.left, right: rect.right, bottom: rect.bottom },
      clip: { left: clip.left, right: clip.right, bottom: clip.bottom },
      outline: style.outlineStyle,
      borderWidth: style.borderTopWidth,
      borderColor: style.borderTopColor,
      focusColor: (() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--color-focus)'
        document.body.appendChild(probe)
        const color = getComputedStyle(probe).color
        probe.remove()
        return color
      })(),
    }
  })
  expect(layout.height).toBe(580)
  expect(layout.scroll).toBe(0)
  await profile.screenshot({ path: '/tmp/mqmz-profile-focused.png' })
  expect(layout.contained, JSON.stringify(layout)).toBe(true)
  expect(layout.outline).toBe('none')
  expect(layout.borderWidth).toBe('1px')
  expect(layout.borderColor).toBe(layout.focusColor)
  const address = profile.getByLabel('TA 对你的称呼')
  const addressBefore = await address.evaluate(contentMetrics)
  await address.focus()
  expect(await address.evaluate(contentMetrics)).toEqual(addressBefore)
  await expect(address).toHaveCSS('outline-style', 'none')
  await expect(address).toHaveCSS('border-top-width', '1px')
  await expect(address).toHaveCSS('border-top-color', layout.focusColor)
  const name = profile.getByLabel('桌宠名字')
  const nameBefore = await name.evaluate(contentMetrics)
  await name.focus()
  expect(await name.evaluate(contentMetrics)).toEqual(nameBefore)
  await settings.screenshot({ path: '/tmp/mqmz-profile-cards.png' })
  await profile.getByRole('button', { name: '编辑提示词', exact: true }).click()
  await prompt.fill('字'.repeat(1001))
  await expect(profile.getByRole('alert')).toHaveCount(0)
  await expect(profile.getByRole('button', { name: '保存提示词', exact: true })).toBeDisabled()
  await prompt.fill('用朋友的口吻陪我聊天。')
  await profile.getByLabel('桌宠名字').fill('字'.repeat(21))
  await expect(profile.getByRole('button', { name: '保存名字', exact: true })).toBeDisabled()
  await expect(profile.getByRole('alert')).toHaveCount(0)
  await profile.getByLabel('桌宠名字').fill(builtinName)
  await expect(profile.getByRole('alert')).toHaveCount(0)
  await expect(profile.getByRole('button', { name: '保存名字', exact: true })).toBeDisabled()
  await profile.getByLabel('桌宠名字').fill(originalName)
})

test('addresses can be edited separately for the built-in and custom pets', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'profile-open' }))
  const profile = application.windows().find(page => page.url().includes('view=profile'))!
  const select = profile.getByLabel('TA 对你的称呼')
  await expect(select).toHaveValue('主人')
  const nameBox = (await profile.getByLabel('桌宠名字').boundingBox())!
  const addressBox = (await select.boundingBox())!
  expect(nameBox.width).toBeLessThan(150)
  expect(addressBox.width).toBe(nameBox.width)
  expect(addressBox.height).toBe(nameBox.height)
  await select.selectOption('Sir')
  await profile.getByRole('button', { name: '保存称呼' }).click()
  await expect.poll(async () => JSON.parse(await readFile(join(data, 'mqmz.settings.json'), 'utf8')).defaultPetAddress).toBe('Sir')

  await pet.evaluate(id => window.mqmz!.command({ type: 'pet-select', id }), petId)
  await expect(select).toHaveValue('主人')
  await expect(profile.getByLabel('桌宠名字')).toHaveValue('测试桌宠')
  await select.selectOption('__custom__')
  const input = profile.getByLabel('自定义称呼')
  const customField = select.locator('..')
  const customFieldBox = (await customField.boundingBox())!
  const customInputBox = (await input.boundingBox())!
  await expect(input).toBeFocused()
  await expect(profile.locator('.profile-address-custom')).toHaveCount(0)
  expect(customFieldBox.height).toBe(nameBox.height)
  expect(customFieldBox.width).toBe(nameBox.width)
  expect(Math.abs(customInputBox.x - addressBox.x)).toBeLessThanOrEqual(1)
  expect(
    Math.abs(customInputBox.x + customInputBox.width - customFieldBox.x - customFieldBox.width),
  ).toBeLessThanOrEqual(1)
  const addressRow = customField.locator('..').locator('..')
  const counter = addressRow.locator('.profile-name-count')
  const counterBox = (await counter.boundingBox())!
  const labelBox = (await addressRow.locator('.profile-label').boundingBox())!
  await expect(counter).toHaveText('0 / 16')
  expect(counterBox.x + counterBox.width).toBeLessThan(customFieldBox.x)
  expect(labelBox.x + labelBox.width).toBeLessThan(counterBox.x)
  expect(Math.abs(counterBox.y + counterBox.height / 2 - customFieldBox.y - customFieldBox.height / 2)).toBeLessThanOrEqual(1)
  expect(Math.abs(customFieldBox.x - nameBox.x)).toBeLessThanOrEqual(1)
  await profile.screenshot({ path: '/tmp/mqmz-profile-custom-address.png' })
  await input.fill('🙂'.repeat(17))
  await expect(counter).toHaveText('17 / 16')
  await expect(profile.getByRole('button', { name: '保存称呼' })).toBeDisabled()
  await input.fill('小伙伴')
  await input.press('End')
  await input.press('Backspace')
  await expect(input).toHaveValue('小伙')
  await input.press('Home')
  await input.press('Delete')
  await expect(input).toHaveValue('伙')
  await input.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
  await input.press('Backspace')
  await expect(input).toHaveValue('')
  await expect(counter).toHaveText('0 / 16')
  await expect(profile.getByRole('button', { name: '保存称呼' })).toBeDisabled()
  await input.pressSequentially('Buddy')
  await expect(input).toHaveValue('Buddy')
  expect(await input.evaluate(element => {
    const event = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })
    element.dispatchEvent(event)
    return event.defaultPrevented
  })).toBe(false)
  // Editing keys must leave the stored address untouched until explicit save.
  expect(JSON.parse(await readFile(join(data, 'pets', petId, 'pet.json'), 'utf8')).address).toBeUndefined()
  await input.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
  await input.press('Delete')
  await expect(input).toHaveValue('')
  await input.fill('小伙伴')
  await input.press('Enter')
  await expect.poll(async () => JSON.parse(await readFile(join(data, 'pets', petId, 'pet.json'), 'utf8')).address).toBe('小伙伴')
  await select.selectOption('Sir')
  await expect(input).toHaveCount(0)
  await select.selectOption('__custom__')
  await expect(input).toHaveValue('小伙伴')
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'default' }))
  await expect(select).toHaveValue('Sir')
  await pet.evaluate(id => window.mqmz!.command({ type: 'pet-select', id }), petId)
  await expect(select).toHaveValue('__custom__')
  await expect(input).toHaveValue('小伙伴')
})

test('the data cleanup removes old pet assets but keeps the active one', async () => {
  await pet.evaluate((id) => window.mqmz!.command({ type: 'pet-select', id }), petId)
  await expect
    .poll(async () => {
      const result = await pet.evaluate(() => window.mqmz!.snapshot())
      return result.ok
        ? result.value.pets.find((item) => item.active)?.id
        : undefined
    })
    .toBe(petId)

  const staleId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee2'
  const staleDirectory = join(data, 'pets', staleId)
  await mkdir(join(staleDirectory, 'source'), { recursive: true })
  await writeFile(join(staleDirectory, 'base.png'), Buffer.alloc(4096))
  await writeFile(join(staleDirectory, 'source', 'base.png'), Buffer.alloc(8192))

  await application.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({
      response: 1,
      checkboxChecked: false,
    })) as typeof dialog.showMessageBox
  })
  await pet.evaluate(() =>
    window.mqmz!.command({ type: 'settings-clear-pets' }),
  )

  await expect
    .poll(async () => {
      try {
        await access(staleDirectory)
        return true
      } catch {
        return false
      }
    })
    .toBe(false)
  await expect(
    access(join(data, 'pets', petId)).then(
      () => true,
      () => false,
    ),
  ).resolves.toBe(true)
  const result = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(result.ok ? result.value.pets.map((item) => item.id) : []).toEqual([
    ...builtinPetDefinitions.map(item => item.id), petId,
  ])
})

test('the built-in rabbit and its settings survive restart', async () => {
  await pet.evaluate(() => window.mqmz!.command({ type: 'pet-select', id: 'builtin-caramel' }))
  await pet.evaluate(() => window.mqmz!.command({ type: 'profile-open' }))
  const rabbitProfile = application.windows().find(page => page.url().includes('view=profile'))!
  if (await rabbitProfile.getByLabel('桌宠名字').inputValue() !== '小焦糖') {
    await rabbitProfile.getByLabel('桌宠名字').fill('小焦糖')
    await rabbitProfile.getByRole('button', { name: '保存名字' }).click()
  }
  if (await rabbitProfile.getByLabel('TA 对你的称呼').inputValue() !== 'Sir') {
    await rabbitProfile.getByLabel('TA 对你的称呼').selectOption('Sir')
    await rabbitProfile.getByRole('button', { name: '保存称呼' }).click()
  }
  if (await rabbitProfile.getByLabel('桌宠提示词').inputValue() !== '温柔地陪伴') {
    await rabbitProfile.getByRole('button', { name: '编辑提示词', exact: true }).click()
    await rabbitProfile.getByLabel('桌宠提示词').fill('温柔地陪伴')
    await rabbitProfile.getByRole('button', { name: '保存提示词' }).click()
  }
  await expect.poll(async () => {
    const stored = JSON.parse(await readFile(join(data, 'mqmz.settings.json'), 'utf8'))
    return {
      name: stored.caramelName,
      address: stored.caramelAddress,
      prompt: stored.caramelPrompt,
    }
  }).toEqual({ name: '小焦糖', address: 'Sir', prompt: '温柔地陪伴' })
  await application.close()
  const environment: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  )
  environment.MQMZ_DATA_DIR = data
  environment.MQMZ_SCREENSHOT_DIR = join(directory, 'shots')
  environment.MQMZ_DEEPSEEK_MODELS_URL = 'http://127.0.0.1:1/models'
  delete environment.ELECTRON_RUN_AS_NODE
  application = await electron.launch({ args: [resolve('.')], env: environment })
  await waitForAppWindows(application)
  pet = application.windows().find(page => page.url().includes('view=pet'))!
  const snapshot = await pet.evaluate(() => window.mqmz!.snapshot())
  expect(snapshot.ok && snapshot.value.petAssets).toMatchObject({ id: 'builtin-caramel', name: '小焦糖', address: 'Sir', prompt: '温柔地陪伴' })
  await pet.evaluate(() => window.mqmz!.command({ type: 'profile-open' }))
  const profile = application.windows().find(page => page.url().includes('view=profile'))!
  await expect(profile.locator('.profile-pose-stage img')).toHaveAttribute('src', /pet-builtin-caramel-base/)
})
