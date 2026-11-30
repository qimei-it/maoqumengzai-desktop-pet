import { isVolcanoErrorSummary } from './volcano-errors'

/** Summarize failures into a complete sentence that fits beside the buttons. */
export function petCreateErrorMessage(raw: string): string {
  const message = raw.replace(/\s+/gu, ' ').trim().replace(/[。．.]+$/u, '')
  if (!message) return ''
  const detail = message
    .replace(/^([\p{Script=Han}]{1,10}生成失败)[：:]\s*/u, '')
    .replace(/^火山方舟(?:请求|生成)失败[：:]\s*/u, '')
    .replace(/\s*(?:request[ _-]?id|请求\s*(?:编号|标识))[：:].*$/iu, '')
    .trim()
    .replace(/[。．.]+$/u, '')
  if (isVolcanoErrorSummary(detail)) return detail
  const summaries: [RegExp, string][] = [
    [/copyright|版权/iu, '涉及版权限制，请换图或提示词'],
    [/not activated|未开通|没有开通/iu, '请先开通方舟生图模型'],
    [/invalid.*(?:api.?key|authentication)|unauthorized|(?:API Key|密钥).*无效/iu, '方舟密钥无效，请重新设置'],
    [/insufficient|余额|额度不足/iu, '方舟额度不足，请充值后重试'],
    [/rate.?limit|too many requests|过于频繁/iu, '请求过于频繁，请稍后重试'],
    [/timeout|timed? ?out|超时/iu, '生成超时，请重试'],
    [/fetch failed|network|ECONN|ENOTFOUND|连接.*失败/iu, '网络连接失败，请检查网络'],
    [/service unavailable|internal server error|服务.*不可用/iu, '方舟服务异常，请稍后重试'],
    [/content.*(?:policy|filter)|sensitive|内容.*(?:拒绝|审核|违规)/iu, '内容未通过审核，请换图或提示词'],
    [/离边缘太近|贴近边缘/u, '主体贴近边缘，请重新生成'],
    [/超出安全区域/u, '图片超出边界，请重新生成'],
    [/图片尺寸/u, '图片尺寸不符，请重新生成'],
    [/透明通道/u, '图片缺少透明背景，请重新生成'],
    [/没有可见内容/u, '图片没有可见内容，请重新生成'],
    [/没有返回图片/u, '未收到生成图片，请重试'],
    [/无法读取|读取.*失败/u, '照片读取失败，请重新选图'],
    [/提示词.*超过上限/u, '提示词过长，请精简'],
    [/(?:名称|名字).*超过上限/u, '桌宠名字过长，请缩短'],
    [/称呼.*(?:不能为空|超过)/u, '称呼需填写且最多16个字符'],
  ]
  for (const [pattern, summary] of summaries) {
    if (pattern.test(detail)) return summary
  }
  const chinese = detail.replace(/\s*API Key\s*/giu, '密钥')
  // Preserve short local validation messages; never truncate long diagnostics.
  return /\p{Script=Han}/u.test(chinese) &&
    !/[a-z。！？!?；;]/iu.test(chinese) &&
    Array.from(chinese).length <= 18
    ? chinese
    : '生成失败，请稍后重试'
}
