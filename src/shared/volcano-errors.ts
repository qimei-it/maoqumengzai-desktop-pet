/** Ark inference codes: https://docs.volcengine.com/docs/ark/error-codes?lang=zh */
export const volcanoErrorMessages: Record<string, string> = {
  MissingParameter: '生成参数缺失，请检查设置',
  InvalidParameter: '生成参数有误，请检查设置',
  'InvalidParameter.UnsupportedParameter': '模型不支持当前生成参数',
  'InvalidParameter.TaskTypeConstraint': '素材与任务不符，请调整输入',
  'InvalidParameter.TaskTypeMismatch': '素材与任务不符，请调整输入',
  'InvalidParameter.TosURLInvalid': '参考图地址无效，请重新选图',
  InvalidArgumentError: '生成参数有误，请检查设置',
  InvalidImageURL: '参考图无效，请重新选图',
  OutofContextError: '输入内容过长，请精简',
  'InvalidEndpoint.ClosedEndpoint': '模型服务已关闭，请检查设置',
  SensitiveContentDetected: '提示词未通过审核，请修改',
  InputTextSensitiveContentDetected: '提示词未通过审核，请修改',
  InputTextRiskDetection: '提示词未通过审核，请修改',
  InputImageSensitiveContentDetected: '参考图未通过审核，请换图',
  InputImageRiskDetection: '参考图未通过审核，请换图',
  OutputImageSensitiveContentDetected: '生成结果未通过审核，请换图',
  OutputImageRiskDetection: '生成结果未通过审核，请换图',
  'InputTextSensitiveContentDetected.PolicyViolation': '提示词涉及版权限制，请修改',
  'InputImageSensitiveContentDetected.PolicyViolation': '参考图涉及版权限制，请换图',
  'OutputImageSensitiveContentDetected.PolicyViolation': '涉及版权限制，请换图或提示词',
  'InputImageSensitiveContentDetected.PrivacyInformation': '参考图涉及真人，请更换图片',
  'OutputImageSensitiveContentDetected.DeepFake': '生成结果有伪造风险，请换图',
  ContentSecurityDetectionError: '审核服务异常，请稍后重试',
  AuthenticationError: '方舟密钥无效，请重新设置',
  InvalidAccountStatus: '方舟账户异常，请检查账户',
  InvalidSubscription: '套餐未生效，请检查订阅',
  AccessDenied: '无访问权限，请检查方舟授权',
  'OperationDenied.PermissionDenied': '无访问权限，请检查方舟授权',
  'OperationDenied.ServiceNotOpen': '请先开通方舟生图模型',
  ModelNotOpen: '请先开通方舟生图模型',
  'OperationDenied.ServiceOverdue': '方舟账户欠费，请充值后重试',
  AccountOverdueError: '方舟账户欠费，请充值后重试',
  'OperationDenied.FileQuotaExceeded': '存储额度已满，请清理文件',
  'OperationDenied.ArkAccessRoleNotFound': '参考图无访问权限，请检查授权',
  'OperationDenied.TosAccessDenied': '参考图无访问权限，请检查授权',
  'OperationDenied.InvalidState': '资源暂不可用，请稍后重试',
  'OperationDenied.UnsupportedPhase': '资源状态异常，请稍后重试',
  'InvalidEndpointOrModel.NotFound': '模型不可用，请检查方舟设置',
  'InvalidEndpointOrModel.ModelIDAccessDisabled': '模型调用受限，请检查方舟授权',
  NotFound: '资源不存在，请检查设置',
  UnsupportedModel: '当前模型不支持此功能',
  InvalidAction: '接口不可用，请检查设置',
  PathNotFound: '接口地址有误，请检查设置',
  RequestTimeout: '生成超时，请重试',
  RateLimitExceeded: '请求过于频繁，请稍后重试',
  ModelAccountRpmRateLimitExceeded: '请求过于频繁，请稍后重试',
  ModelAccountTpmRateLimitExceeded: '请求过于频繁，请稍后重试',
  ModelAccountFlexTpmRateLimitExceeded: '请求过于频繁，请稍后重试',
  APIAccountRpmRateLimitExceeded: '请求过于频繁，请稍后重试',
  ModelAccountIpmRateLimitExceeded: '生图请求过多，请稍后重试',
  ModelAccountTpdRateLimitExceeded: '今日额度已用尽，请稍后再试',
  ModelAccountConcurrentRequestsLimitExceeded: '生成任务过多，请稍后重试',
  AccountRateLimitExceeded: '请求过于频繁，请稍后重试',
  AccountQuotaExceeded: '方舟额度不足，请调整额度',
  QuotaExceeded: '方舟额度不足，请调整额度',
  'QuotaExceeded.AgentPlanQuotaExceeded': '套餐额度已用尽，请补充额度',
  SetLimitExceeded: '已达用量上限，请调整限额',
  ServerOverloaded: '服务繁忙，请稍后重试',
  RequestBurstTooFast: '请求增长过快，请稍后重试',
  RequestCanceled: '已取消生成',
  InternalServiceError: '方舟服务异常，请稍后重试',
  ModelLoading: '模型加载中，请稍后重试',
  ServiceConnectionRefused: '方舟服务异常，请稍后重试',
  NoAvailableService: '模型服务暂不可用，请稍后重试',
}

const orderedCodes = Object.keys(volcanoErrorMessages).sort((a, b) => b.length - a.length)
const summaries = new Set(Object.values(volcanoErrorMessages))
const quotaSummaries = {
  trial: '试用额度已用尽，请开通模型',
  queue: '生成任务过多，请稍后重试',
  period: '周期额度已用尽，请稍后再试',
}
for (const summary of Object.values(quotaSummaries)) summaries.add(summary)

export function isVolcanoErrorSummary(message: string): boolean {
  return summaries.has(message)
}

export function volcanoErrorMessage(code?: string, detail = ''): string | undefined {
  if (!code) return undefined
  // Ark uses the same code for trial credit, queue capacity and period limits.
  if (code === 'QuotaExceeded') {
    if (/free trial/iu.test(detail)) return quotaSummaries.trial
    if (/queue|queued|tasks/iu.test(detail)) return quotaSummaries.queue
    if (/5-hour|weekly|monthly|reset/iu.test(detail)) return quotaSummaries.period
  }
  const match = orderedCodes.find(key => code === key || code.startsWith(`${key}.`))
  return match ? volcanoErrorMessages[match] : undefined
}
