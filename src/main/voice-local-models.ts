import { stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { voiceModels, type VoiceModelId, type VoiceModelState } from '../shared/voice-models'
import { verifyVoiceModel } from './voice-model-store'

export type LocalVoiceModel = VoiceModelState & { path: string }

/** Only known multilingual models with verified official weights are accepted. */
export async function scanLocalVoiceModels(directory: string): Promise<LocalVoiceModel[]> {
  if (!isAbsolute(directory) || !(await stat(directory)).isDirectory()) throw new Error('请选择有效的模型目录。')
  const found: LocalVoiceModel[] = []
  for (const model of voiceModels) {
    for (const path of [join(directory, `ggml-${model.id}.bin`), join(directory, model.id, `ggml-${model.id}.bin`)]) {
      const info = await stat(path).catch(() => null)
      if (!info?.isFile()) continue
      try {
        await verifyVoiceModel(path, model.id as VoiceModelId)
        found.push({ id: model.id, path, status: 'ready', progress: 100, downloadedBytes: info.size })
        break
      } catch { /* Try another location; a filename alone does not establish validity. */ }
    }
  }
  return found
}
