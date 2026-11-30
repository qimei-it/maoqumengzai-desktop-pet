/** Official multilingual ggml weights. Sizes are display estimates; SHA-1 pins exact files. */
export const voiceModels = [
  { id: 'base', size: '142 MiB', description: '体积小、资源占用低，适合快速识别清晰语音，复杂环境下准确度有限。', sha1: '465707469ff3a37a2b9b8d8f89f2f99de7299dac', maxBytes: 160 * 1024 ** 2 },
  { id: 'small', size: '466 MiB', description: '兼顾体积与识别能力，适合日常语音，资源需求高于 base。', sha1: '55356645c2b361a969dfd0ef2c5a50d530afd8d5', maxBytes: 500 * 1024 ** 2 },
  { id: 'medium', size: '1.5 GiB', description: '识别能力较强，适合更复杂的语音，运行速度和资源占用的代价更高。', sha1: 'fd9727b6e1217c2f614f9b698455c4ffd82463b4', maxBytes: 1700 * 1024 ** 2 },
  { id: 'large-v3-turbo-q5_0', size: '547 MiB', description: 'Turbo 的量化版本，体积较小、资源需求较低，识别效果可能略有损失。', sha1: 'e050f7970618a659205450ad97eb95a18d69c9ee', maxBytes: 600 * 1024 ** 2 },
  { id: 'large-v3-turbo', size: '1.5 GiB', description: 'Turbo 完整版本，兼顾较强识别能力与速度，需要更多存储和运行资源。', sha1: '4af2b29d7ec73d781377bfd1758ca957a807e941', maxBytes: 1700 * 1024 ** 2 },
] as const
export type VoiceModelId = typeof voiceModels[number]['id']
export type VoiceModelState = {
  id: VoiceModelId
  status: 'missing' | 'checking' | 'downloading' | 'ready' | 'error'
  progress: number
  downloadedBytes: number
  error?: string
}
export function voiceModel(id: string) { return voiceModels.find(model => model.id === id) }
export function voiceModelUrl(id: VoiceModelId): string {
  return `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${id}.bin`
}
