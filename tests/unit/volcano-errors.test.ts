import { afterEach, expect, test, vi } from 'vitest'
import { generateVolcanoImage, listVolcanoModels, VolcanoRequestError } from '../../src/shared/volcano'
import { volcanoErrorMessage, volcanoErrorMessages } from '../../src/shared/volcano-errors'
import { petCreateErrorMessage } from '../../src/shared/pet-create-error'
import { generatePetPose } from '../../src/main/pet-generator'

afterEach(() => vi.unstubAllGlobals())

test('all mapped messages remain complete short Chinese sentences in the wizard', () => {
  for (const message of Object.values(volcanoErrorMessages)) {
    expect(message).not.toMatch(/[a-z\r\n]|[。．.]$/iu)
    expect(Array.from(message).length).toBeLessThanOrEqual(18)
    expect(petCreateErrorMessage(`基础生成失败：${message}`)).toBe(message)
  }
})

test.each([
  [403, 'OperationDenied.ServiceOverdue', '方舟账户欠费，请充值后重试'],
  [403, 'OperationDenied.ServiceNotOpen', '请先开通方舟生图模型'],
  [403, 'AccessDenied', '无访问权限，请检查方舟授权'],
  [401, 'InvalidAccountStatus', '方舟账户异常，请检查账户'],
  [401, 'AuthenticationError', '方舟密钥无效，请重新设置'],
  [429, 'SetLimitExceeded', '已达用量上限，请调整限额'],
  [429, 'ModelAccountTpdRateLimitExceeded', '今日额度已用尽，请稍后再试'],
  [429, 'RateLimitExceeded.EndpointRPMExceeded', '请求过于频繁，请稍后重试'],
  [429, 'ServerOverloaded', '服务繁忙，请稍后重试'],
  [400, 'InputImageSensitiveContentDetected.PolicyViolation', '参考图涉及版权限制，请换图'],
  [400, 'InputImageSensitiveContentDetected.PrivacyInformation', '参考图涉及真人，请更换图片'],
  [400, 'OutputImageSensitiveContentDetected.PolicyViolation', '涉及版权限制，请换图或提示词'],
  [400, 'OutputImageSensitiveContentDetected.DeepFake', '生成结果有伪造风险，请换图'],
  [400, 'InputTextSensitiveContentDetected', '提示词未通过审核，请修改'],
  [400, 'ContentSecurityDetectionError', '审核服务异常，请稍后重试'],
  [400, 'InvalidImageURL.InvalidFormat', '参考图无效，请重新选图'],
  [404, 'ModelNotOpen', '请先开通方舟生图模型'],
  [500, 'ModelLoading', '模型加载中，请稍后重试'],
])('uses code %s %s before HTTP status and ambiguous detail', async (status, code, expected) => {
  vi.stubGlobal('fetch', async () => Response.json({ error: { code, message: 'Request rejected' } }, { status }))
  await expect(generateVolcanoImage('test', { model: 'test', prompt: 'test' })).rejects.toMatchObject({
    code, status, message: expected, detail: 'Request rejected',
  })
  await expect(listVolcanoModels('test')).rejects.toThrow(expected)
})

test.each([
  ['free trial credit exhausted', '试用额度已用尽，请开通模型'],
  ['Too many queued tasks', '生成任务过多，请稍后重试'],
  ['weekly quota exhausted; reset later', '周期额度已用尽，请稍后再试'],
  ['quota exhausted', '方舟额度不足，请调整额度'],
])('disambiguates shared quota code: %s', (detail, expected) => {
  expect(volcanoErrorMessage('QuotaExceeded', detail)).toBe(expected)
  expect(petCreateErrorMessage(expected)).toBe(expected)
})

test('HTTP 200 top-level and per-image code-only failures remain errors', async () => {
  const error = { code: 'OutputImageSensitiveContentDetected.PolicyViolation' }
  vi.stubGlobal('fetch', async () => Response.json({ error }))
  await expect(generatePetPose({ apiKey: 'test', model: 'test', prompt: 'test' })).rejects.toMatchObject({
    code: error.code, message: '涉及版权限制，请换图或提示词',
  })
  vi.stubGlobal('fetch', async () => Response.json({ data: [{ error }] }))
  await expect(generatePetPose({ apiKey: 'test', model: 'test', prompt: 'test' })).rejects.toMatchObject({
    code: error.code, message: '涉及版权限制，请换图或提示词',
  })
})

test('new code suffixes retain their family and unknown errors have a safe fallback', () => {
  expect(volcanoErrorMessage('InputImageSensitiveContentDetected.PolicyViolation.NewVariant')).toBe('参考图涉及版权限制，请换图')
  expect(new VolcanoRequestError('Unknown', 403, '').message).toBe('无访问权限，请检查方舟授权')
  expect(new VolcanoRequestError('Unknown', 400, 'Technical error\nRequest ID: hidden').message).toBe('生成失败，请稍后重试')
})
