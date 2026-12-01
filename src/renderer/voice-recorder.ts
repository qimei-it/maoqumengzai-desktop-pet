/** Microphone capture stays in the trusted pet renderer; only PCM WAV reaches main. */
export function voiceWav(chunks: Float32Array[], sourceRate: number): Uint8Array {
  const source = new Float32Array(chunks.reduce((n, chunk) => n + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) { source.set(chunk, offset); offset += chunk.length }
  const count = Math.floor(source.length * 16000 / sourceRate)
  const buffer = new ArrayBuffer(44 + count * 2)
  const view = new DataView(buffer)
  const string = (at: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)) }
  string(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); string(8, 'WAVE'); string(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  string(36, 'data'); view.setUint32(40, count * 2, true)
  for (let i = 0; i < count; i++) {
    const at = i * sourceRate / 16000
    const left = Math.floor(at), fraction = at - left
    const sample = Math.max(-1, Math.min(1, (source[left] ?? 0) * (1 - fraction) + (source[left + 1] ?? 0) * fraction))
    view.setInt16(44 + i * 2, sample * (sample < 0 ? 32768 : 32767), true)
  }
  return new Uint8Array(buffer)
}

/** Aligned 8-second previews with 2-second overlap; end grows until the next shift. */
export function voicePreviewWindow(chunks: Float32Array[], rate: number): { chunks: Float32Array[]; start: number } {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const stride = rate * 6
  const startSample = Math.max(0, Math.ceil((total - rate * 8) / stride)) * stride
  let offset = 0
  const selected: Float32Array[] = []
  for (const chunk of chunks) {
    const from = Math.max(0, startSample - offset)
    if (from < chunk.length) selected.push(chunk.subarray(from))
    offset += chunk.length
  }
  return { chunks: selected, start: Math.round(startSample / rate * 1000) }
}

export async function startVoiceRecorder(options: {
  partial(data: Uint8Array, windowStart: number): Promise<void>
  finish(data: Uint8Array): Promise<void>
  cancel(): Promise<void>
  error(error: unknown): void
}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
  const context = new AudioContext()
  let resumeTimer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([context.resume(), new Promise<never>((_, reject) => {
      resumeTimer = setTimeout(() => reject(new Error('无法启动录音音频上下文，请重试。')), 5000)
    })])
  } catch (error) {
    stream.getTracks().forEach(track => track.stop())
    await context.close().catch(() => {})
    throw error
  } finally { if (resumeTimer) clearTimeout(resumeTimer) }
  const source = context.createMediaStreamSource(stream)
  const processor = context.createScriptProcessor(4096, 1, 1)
  const mute = context.createGain(); mute.gain.value = 0
  const chunks: Float32Array[] = []
  let stopped = false, speaking = false, duration = 0, silence = 0, nextPartial = 1.5
  let pending: Promise<void> | undefined
  async function stop(cancel = false) {
    if (stopped) return
    stopped = true
    clearTimeout(timeout)
    source.disconnect(); processor.disconnect(); mute.disconnect()
    stream.getTracks().forEach(track => track.stop())
    await context.close()
    try {
      await pending
      if (cancel || !speaking) await options.cancel()
      else await options.finish(voiceWav(chunks, context.sampleRate))
    } catch (error) { options.error(error) }
  }
  const timeout = setTimeout(() => { void stop() }, 60_000)
  processor.onaudioprocess = event => {
    if (stopped) return
    const samples = new Float32Array(event.inputBuffer.getChannelData(0))
    event.outputBuffer.getChannelData(0).fill(0)
    chunks.push(samples)
    const seconds = samples.length / context.sampleRate
    duration += seconds
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
    if (rms > 0.012) { speaking = true; silence = 0 } else silence += seconds
    if ((speaking && silence > 2.5) || (!speaking && duration > 10)) { void stop(); return }
    if (speaking && duration >= nextPartial && !pending) {
      nextPartial = duration + 1.5
      const window = voicePreviewWindow(chunks, context.sampleRate)
      pending = options.partial(voiceWav(window.chunks, context.sampleRate), window.start).catch(error => { options.error(error); void stop(true) }).finally(() => { pending = undefined })
    }
  }
  source.connect(processor); processor.connect(mute); mute.connect(context.destination)
  return { stop }
}
