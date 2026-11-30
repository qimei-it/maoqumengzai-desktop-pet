import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { waitForAppWindows } from './app-windows'

test('generation errors are summarized into a fully visible Chinese sentence', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-pet-create-errors-'))
  const environment = Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  ))
  environment.MQMZ_DATA_DIR = join(directory, 'data')
  environment.MQMZ_VOLCANO_MODELS_URL = 'http://127.0.0.1:1/models'
  environment.MQMZ_VOLCANO_IMAGES_URL = 'http://127.0.0.1:1/images/generations'
  delete environment.ELECTRON_RUN_AS_NODE
  const app = await electron.launch({ args: [resolve('.')], env: environment })
  try {
    await waitForAppWindows(app)
    await app.evaluate(({ dialog }, photoPath) => {
      const globals = globalThis as typeof globalThis & { petTestError: string; petTestCode?: string; petTestStatus?: number; petTestItemError?: boolean }
      globals.petTestError = 'The request failed because the output image may be related to copyright restrictions.\nRequest id: 021795941215642359db854caeb7900'
      globalThis.fetch = async input => {
        if (!String(input).includes('/images/generations'))
          return Response.json({ data: [{ id: 'doubao-seedream-5-5-261028' }] })
        const error = { code: globals.petTestCode, message: globals.petTestError }
        return Response.json(globals.petTestItemError ? { data: [{ error }] } : { error }, { status: globals.petTestStatus ?? 400 })
      }
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [photoPath] })) as typeof dialog.showOpenDialog
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
    }, resolve('src/renderer/assets/pet/ragdoll/base.png'))
    const pet = app.windows().find(page => page.url().includes('view=pet'))!
    await pet.evaluate(() => window.mqmz!.command({ type: 'settings-open' }))
    const settings = app.windows().find(page => page.url().includes('view=settings'))!
    const errors: string[] = []
    settings.on('pageerror', error => errors.push(error.message))
    settings.on('console', message => {
      if (['warning', 'error'].includes(message.type())) errors.push(message.text())
    })
    expect(await settings.title()).toContain('设置')
    expect(settings.url()).toContain('view=settings')
    const configured = await settings.evaluate(() => window.mqmz!.command({ type: 'volcano-config', apiKey: 'ark-e2e-test', test: false }))
    expect(configured).toMatchObject({ ok: true })
    await settings.evaluate(() => window.mqmz!.command({ type: 'pet-create-open' }))
    const wizard = settings.getByRole('dialog', { name: '新建桌宠' })
    await wizard.getByLabel('桌宠名字').fill('错误提示测试')
    await wizard.getByLabel('桌宠种类').selectOption('猫')
    await expect.poll(async () => {
      const result = await settings.evaluate(() => window.mqmz!.snapshot())
      return result.ok && result.value.petCreate.species
    }).toBe('猫')
    await wizard.getByRole('button', { name: '添加照片' }).click()
    await expect(wizard.locator('.pet-wizard-photo')).toHaveCount(1)
    await expect(wizard.getByRole('alert')).toHaveCount(0)
    await wizard.getByRole('button', { name: '开始生成' }).click()
    const footerError = wizard.getByRole('alert')
    const cases: Array<[string, string, string?, number?, boolean?]> = [
      ['copyright', '涉及版权限制，请换图或提示词'],
      ['生成图片离边缘太近。\n请重新生成图片，并保留足够的透明留白。', '主体贴近边缘，请重新生成'],
      ['Unknown provider failure.\nRequest id: private-id', '生成失败，请稍后重试'],
      ['服务返回了无法识别的结果。\n此次请求未能完成，请稍后重新发起生成任务。', '生成失败，请稍后重试'],
      ['Request rejected', '方舟账户欠费，请充值后重试', 'OperationDenied.ServiceOverdue', 403],
      ['Request rejected', '请先开通方舟生图模型', 'OperationDenied.ServiceNotOpen', 403],
      ['Request rejected', '无访问权限，请检查方舟授权', 'AccessDenied', 403],
      ['Request rejected', '已达用量上限，请调整限额', 'SetLimitExceeded', 429],
      ['', '涉及版权限制，请换图或提示词', 'OutputImageSensitiveContentDetected.PolicyViolation', 200, true],
      ['', '审核服务异常，请稍后重试', 'ContentSecurityDetectionError', 400],
      ['Request rejected', '参考图涉及真人，请更换图片', 'InputImageSensitiveContentDetected.PrivacyInformation', 400],
    ]
    let footerHeight: number | undefined
    for (const [index, [raw, expected, code, status, nested]] of cases.entries()) {
      if (index > 0) {
        await app.evaluate((_, { raw, code, status, nested }) => {
          const globals = globalThis as typeof globalThis & { petTestError: string; petTestCode?: string; petTestStatus?: number; petTestItemError?: boolean }
          globals.petTestError = raw
          globals.petTestCode = code
          globals.petTestStatus = status
          globals.petTestItemError = nested
        }, { raw, code, status, nested })
        await wizard.getByRole('button', { name: '重新生成基础', exact: true }).click()
      }
      await expect(footerError).toHaveText(expected)
      await expect(footerError).toHaveAttribute('title', expected)
      await expect(wizard.locator('.pet-wizard-pose')).toHaveCount(6)
      await expect(wizard.locator('.pet-wizard-pose.is-error')).toHaveCount(1)
      await expect(wizard.locator('.pet-wizard-grid')).not.toContainText(/失败|copyright|Request id/)
      await expect(wizard.getByRole('button', { name: '继续生成', exact: true })).toBeEnabled()
      const layout = await wizard.evaluate(element => {
        const error = element.querySelector<HTMLElement>('[role="alert"]')!
        const foot = element.querySelector<HTMLElement>('footer')!
        const buttons = [...foot.querySelectorAll('button')].map(button => button.getBoundingClientRect())
        const box = error.getBoundingClientRect()
        const css = getComputedStyle(error)
        return {
          lineHeight: parseFloat(css.lineHeight), height: box.height,
          whiteSpace: css.whiteSpace, overflow: css.textOverflow,
          truncated: error.scrollWidth > error.clientWidth,
          errorRight: box.right, buttonLeft: buttons[0]!.left,
          centerDelta: Math.abs(box.y + box.height / 2 - (buttons[0]!.y + buttons[0]!.height / 2)),
          buttonHeights: buttons.map(button => button.height),
          footerHeight: foot.getBoundingClientRect().height,
          footerRight: foot.getBoundingClientRect().right, buttonRight: buttons.at(-1)!.right,
        }
      })
      expect(layout.height).toBeCloseTo(layout.lineHeight, 0)
      expect(layout.whiteSpace).toBe('nowrap')
      expect(layout.overflow).toBe('ellipsis')
      expect(layout.truncated).toBe(false)
      expect(expected).not.toMatch(/[。．.]$/u)
      expect(layout.errorRight).toBeLessThan(layout.buttonLeft)
      expect(layout.centerDelta).toBeLessThan(1)
      expect(layout.buttonHeights).toEqual([28, 28])
      expect(layout.buttonRight).toBeLessThan(layout.footerRight)
      footerHeight ??= layout.footerHeight
      expect(layout.footerHeight).toBe(footerHeight)
      await wizard.screenshot({ path: `/tmp/mqmz-pet-create-summary-${index}.png` })
    }
    await wizard.getByRole('button', { name: '返回', exact: true }).click()
    await expect(wizard.getByRole('heading', { name: '新建桌宠' })).toBeVisible()
    await expect(footerError).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})
