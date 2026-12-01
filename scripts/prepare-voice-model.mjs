import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const target = resolve('resources/engines/whisper/models/ggml-base.bin')
const part = `${target}.${process.pid}.part`
const checksum = '465707469ff3a37a2b9b8d8f89f2f99de7299dac'
const url = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin'
const limit = 160 * 1024 * 1024

async function valid(file) {
  const info = await stat(file).catch(() => null)
  if (!info?.isFile() || info.size > limit) return false
  const hash = createHash('sha1')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex') === checksum
}

await mkdir(dirname(target), { recursive: true })
if (await valid(target)) {
  console.log('已校验内置 base 模型。')
} else {
  try {
    await rm(part, { force: true })
    if (process.env.MQMZ_BASE_MODEL_SOURCE) {
      await copyFile(resolve(process.env.MQMZ_BASE_MODEL_SOURCE), part)
    } else {
      console.log('正在下载内置 base 模型……')
      let downloaded = false
      for (let attempt = 0; attempt < 4 && !downloaded; attempt++) {
        const offset = (await stat(part).catch(() => null))?.size ?? 0
        if (offset > limit) throw new Error('模型文件大小异常。')
        try {
          const response = await fetch(url, { headers: offset ? { Range: `bytes=${offset}-` } : {}, signal: AbortSignal.timeout(30 * 60_000) })
          if (!response.ok || !response.body) throw new Error(`下载失败（${response.status}）`)
          const append = offset > 0 && response.status === 206 && response.headers.get('content-range')?.startsWith(`bytes ${offset}-`)
          let size = append ? offset : 0
          const limiter = new Transform({ transform(chunk, _encoding, callback) {
            size += chunk.length
            callback(size > limit ? new Error('模型文件大小异常。') : null, chunk)
          } })
          await pipeline(Readable.fromWeb(response.body), limiter, createWriteStream(part, { flags: append ? 'a' : 'w' }))
          downloaded = true
        } catch (error) {
          if (attempt === 3) throw error
          console.warn(`模型下载中断，正在重试（${attempt + 1}/3）……`)
        }
      }
    }
    if (!await valid(part)) throw new Error('内置 base 模型校验失败。')
    await rm(target, { force: true })
    await rename(part, target)
    console.log('内置 base 模型已准备并校验。')
  } finally {
    await rm(part, { force: true }).catch(() => {})
  }
}
