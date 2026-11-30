import { simplifyVoiceText } from '../shared/voice-text'
import { execFile } from 'node:child_process'
import { verifyVoiceModel } from './voice-model-store'
import type { VoiceModelId } from '../shared/voice-models'
import { stat } from 'node:fs/promises'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
const execute = promisify(execFile)
let verifiedModel = ''
async function verifyModel(model: string, id: VoiceModelId): Promise<void> {
  const info = await stat(model)
  const identity = `${id}:${model}:${info.size}:${info.mtimeMs}`
  if (identity === verifiedModel) return
  await verifyVoiceModel(model, id)
  verifiedModel = identity
}

/** A CLI may exit zero on decode errors. Require a nonempty output file as well. */
export async function transcribeWhisper(executable: string, model: string, wav: Uint8Array, modelId: VoiceModelId = 'base'): Promise<string> {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  if (wav.length < 44 || wav.length > 2_000_044 || Buffer.from(wav.subarray(0, 4)).toString() !== 'RIFF' || Buffer.from(wav.subarray(8, 12)).toString() !== 'WAVE' || view.getUint32(24, true) !== 16000 || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16)
    throw new Error('录音格式无效，请重新录音。')
  await verifyModel(model, modelId)
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-whisper-'))
  const input = join(directory, 'voice.wav'), output = join(directory, 'result')
  try {
    await writeFile(input, wav)
    const { stderr } = await execute(executable, ['-m', model, '-f', input, '-l', 'zh', '-otxt', '-of', output, '-nt', '-np', '-ng'], { timeout: 120_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true })
    if (/error:|failed to/i.test(stderr)) throw new Error('语音识别失败，请重试。')
    const text = (await readFile(`${output}.txt`, 'utf8').catch(() => '')).trim().replace(/\[BLANK_AUDIO\]|\[无声音\]/g, '').trim()
    if (!text) throw new Error('没有识别到语音内容。')
    return simplifyVoiceText(text)
  } finally { await rm(directory, { recursive: true, force: true }) }
}
