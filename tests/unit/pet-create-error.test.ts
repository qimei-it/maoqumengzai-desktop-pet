import { expect, test } from 'vitest'
import { petCreateErrorMessage } from '../../src/shared/pet-create-error'

test.each([
  ['', ''],
  ['  基础生成失败：生成图片离边缘太近，请重新生成。 \n', '主体贴近边缘，请重新生成'],
  ['基础生成失败：火山方舟请求失败：The request failed because the output image may be related to copyright restrictions.\nRequest id: 021795941215642359db854caeb7900', '涉及版权限制，请换图或提示词'],
  ['思考生成失败：火山方舟生成失败：request timeout. Request id: abc', '生成超时，请重试'],
  ['火山方舟还没有开通 Doubao Seedream 5.5，请在控制台开通后重试。', '请先开通方舟生图模型'],
  ['API Key 无效', '方舟密钥无效，请重新设置'],
  ['请先添加火山方舟 API Key。', '请先添加火山方舟密钥'],
  ['火山方舟账户余额或套餐额度不足。', '方舟额度不足，请充值后重试'],
  ['RateLimitExceeded: Too many requests', '请求过于频繁，请稍后重试'],
  ['fetch failed', '网络连接失败，请检查网络'],
  ['Internal server error', '方舟服务异常，请稍后重试'],
  ['基础生成失败：火山方舟请求失败：Unknown provider error. Request id: secret', '生成失败，请稍后重试'],
  ['生成失败：unexpected error', '生成失败，请稍后重试'],
  ['返回数据异常。\n请求编号：abc123', '返回数据异常'],
  ['生成图片尺寸为 512×512，应为 1024×1024。', '图片尺寸不符，请重新生成'],
  ['名字\n超过上限。。。', '桌宠名字过长，请缩短'],
  ['服务返回了无法识别的结果。\n此次请求未能完成，请稍后重新发起生成任务。', '生成失败，请稍后重试'],
  ['生成结果没有真实透明通道，请确认模型支持透明 PNG 图生图。', '图片缺少透明背景，请重新生成'],
  ['无法读取：照片一.png、照片二.jpg', '照片读取失败，请重新选图'],
  ['提示词超过上限，请酌情删除部分内容', '提示词过长，请精简'],
  ['称呼不能为空且不能超过 16 个字符', '称呼需填写且最多16个字符'],
])('normalizes wizard error %s', (raw, expected) => {
  const message = petCreateErrorMessage(raw)
  expect(message).toBe(expected)
  expect(Array.from(message).length).toBeLessThanOrEqual(18)
  expect(message).not.toMatch(/[\r\n]|[。．.]$/u)
  expect(message).not.toMatch(/[a-z]/iu)
})
