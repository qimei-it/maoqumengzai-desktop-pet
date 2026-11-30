/** Volcengine Ark model discovery and Seedream image generation. */

import { petCreateErrorMessage } from './pet-create-error'
import { volcanoErrorMessage } from './volcano-errors'

type ApiError = { code?: string; message?: string }

export class VolcanoRequestError extends Error {
  constructor(readonly code: string | undefined, readonly status: number, readonly detail: string) {
    const fallback = petCreateErrorMessage(detail)
    const statusMessages: Record<number, string> = {
      401: '方舟密钥无效，请重新设置',
      402: '方舟账户欠费，请充值后重试',
      403: '无访问权限，请检查方舟授权',
      404: '模型不可用，请检查方舟设置',
      408: '生成超时，请重试',
      429: '请求过于频繁，请稍后重试',
      499: '已取消生成',
    }
    super(volcanoErrorMessage(code, detail) ??
      (fallback && fallback !== '生成失败，请稍后重试' ? fallback :
        statusMessages[status] ?? (status >= 500 ? '方舟服务异常，请稍后重试' : '生成失败，请稍后重试')))
    this.name = 'VolcanoRequestError'
  }
}

function requestError(error: ApiError | undefined, status: number): VolcanoRequestError {
  return new VolcanoRequestError(error?.code, status, error?.message ?? '')
}

export const volcanoBaseUrl = 'https://ark.cn-beijing.volces.com/api/v3'
export const volcanoModelsEndpoint = `${volcanoBaseUrl}/models`
export const volcanoImagesEndpoint = `${volcanoBaseUrl}/images/generations`

/** Console pages opened from the API Key setup UI. */
export const volcanoApiKeyUrl =
  'https://console.volcengine.com/ark/region:cn-beijing/apiKey'
export const volcanoModelManagementUrl =
  'https://console.volcengine.com/ark/region:cn-beijing/openManagement?LLM=%7B%22PageSize%22%3A10%2C%22PageNumber%22%3A1%2C%22Filter%22%3A%7B%22VendorNameOrModelName%22%3A%5B%7B%22key%22%3A%22name%22%2C%22value%22%3A%22Seed%22%7D%5D%7D%7D&advancedActiveKey=model'

/** Public model IDs used when the model list cannot be reached. */
export const volcanoSeedreamFlashModel = 'doubao-seedream-5-0-flash-260915'
export const volcanoSeedreamModel = 'doubao-seedream-5-5-261028'

type Options = {
  endpoint?: string
  timeoutMs?: number
  signal?: AbortSignal
}

function requestSignal(options: Options, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? timeoutMs)
  return options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
}

function modelIds(value: unknown): string[] {
  if (!value || typeof value !== 'object') return []
  const data = (value as { data?: unknown }).data
  if (!Array.isArray(data)) return []
  return data
    .map((item) =>
      item && typeof item === 'object' && 'id' in item
        ? String((item as { id?: unknown }).id ?? '')
        : '',
    )
    .filter(Boolean)
}

async function requestModels(
  apiKey: string,
  options: Options = {},
): Promise<string[]> {
  const endpoint =
    options.endpoint ??
    process.env.MQMZ_VOLCANO_MODELS_URL ??
    volcanoModelsEndpoint
  const response = await fetch(endpoint, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: requestSignal(options, 20_000),
  }).catch(() => null)
  if (!response) throw new Error('连接失败，请检查网络')
  const data = await response.json().catch(() => null)
  if (!response.ok || data?.error) {
    throw requestError(data?.error, response.status)
  }
  const ids = modelIds(data)
  if (!ids.length) throw new Error('返回数据异常')
  return ids
}

export async function listVolcanoModels(
  apiKey: string,
  options: Options = {},
): Promise<string[]> {
  return requestModels(apiKey, options)
}

export async function testVolcanoConnection(
  apiKey: string,
  options: Options = {},
): Promise<number> {
  const started = performance.now()
  await requestModels(apiKey, options)
  return Math.max(0, Math.round(performance.now() - started))
}

export function isVolcanoImageModel(id: string): boolean {
  return /seedream/i.test(id)
}

export function hasVolcanoSeedreamModel(ids: string[]): boolean {
  return ids.some((id) => /seedream[-_ ]?5[-_.]?5/i.test(id))
}

/** Prefer Seedream 5.5 for native text/image RGBA, then 5.0 flash. */
export function resolveVolcanoImageModel(ids: string[]): string | undefined {
  const imageModels = ids.filter(isVolcanoImageModel)
  return (
    imageModels.find((id) => /seedream[-_ ]?5[-_.]?5/i.test(id)) ??
    imageModels.find((id) => /seedream[-_ ]?5[-_.]?0[-_.]?flash/i.test(id)) ??
    imageModels.find((id) => /seedream[-_ ]?5/i.test(id)) ??
    imageModels[0]
  )
}

export type VolcanoImageResult = {
  images: Array<{
    url?: string
    base64?: string
    size?: string
    format?: string
    background?: string
    error?: string
    errorCode?: string
  }>
  model?: string
  background?: string
  usage?: Record<string, unknown>
}

export async function generateVolcanoImage(
  apiKey: string,
  request: {
    model: string
    prompt: string
    images?: string[]
    size?: string
    background?: 'transparent' | 'opaque' | 'auto'
    outputFormat?: 'png' | 'jpeg'
    responseFormat?: 'url' | 'b64_json'
  },
  options: Options = {},
): Promise<VolcanoImageResult> {
  const body: Record<string, unknown> = {
    model: request.model,
    prompt: request.prompt,
    size: request.size ?? '1K',
    output_format: request.outputFormat ?? 'png',
    background: request.background ?? 'transparent',
    response_format: request.responseFormat ?? 'url',
    watermark: false,
  }
  if (request.images?.length)
    body.image = request.images.length === 1 ? request.images[0] : request.images
  const endpoint =
    options.endpoint ??
    process.env.MQMZ_VOLCANO_IMAGES_URL ??
    volcanoImagesEndpoint
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: requestSignal(options, 600_000),
  }).catch(() => null)
  if (!response) throw new Error('连接火山方舟失败，请检查网络后重试。')
  const data = (await response.json().catch(() => null)) as {
    model?: string
    data?: Array<{
      url?: string
      b64_json?: string
      size?: string
      output_format?: string
      background?: string
      error?: { code?: string; message?: string }
    }>
    error?: { code?: string; message?: string }
    usage?: Record<string, unknown>
  } | null
  if (!response.ok || data?.error) throw requestError(data?.error, response.status)
  if (!data?.data?.length) throw new Error('火山方舟没有返回图片。')
  return {
    images: data.data.map((item) => ({
      ...(item.url ? { url: item.url } : {}),
      ...(item.b64_json ? { base64: item.b64_json } : {}),
      ...(item.size ? { size: item.size } : {}),
      ...(item.output_format ? { format: item.output_format } : {}),
      ...(item.background ? { background: item.background } : {}),
      ...(item.error ? { error: requestError(item.error, response.status).message } : {}),
      ...(item.error?.code ? { errorCode: item.error.code } : {}),
    })),
    ...(data.model ? { model: data.model } : {}),
    ...(data.usage ? { usage: data.usage } : {}),
  }
}
