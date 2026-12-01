import { afterEach, expect, test, vi } from 'vitest'
import { startVoiceRecorder } from '../../src/renderer/voice-recorder'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

test('a 2 second pause continues recording, while 2.6 seconds of silence ends it', async () => {
  vi.useFakeTimers()
  const stopped = vi.fn()
  const finish = vi.fn(async (_data: Uint8Array) => {})
  const cancel = vi.fn(async () => {})
  let processor!: { onaudioprocess: ((event: unknown) => void) | null; connect: () => void; disconnect: () => void }
  const node = () => ({ connect() {}, disconnect() {} })
  class FakeAudioContext {
    sampleRate = 16000
    destination = {}
    async resume() {}
    async close() {}
    createMediaStreamSource() { return node() }
    createScriptProcessor() { processor = { ...node(), onaudioprocess: null }; return processor }
    createGain() { return { ...node(), gain: { value: 1 } } }
  }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: stopped }] }) } })
  vi.stubGlobal('AudioContext', FakeAudioContext)
  await startVoiceRecorder({ partial: async () => {}, finish, cancel, error: error => { throw error } })
  function audio(amplitude: number, frames: number) {
    for (let i = 0; i < frames; i++) {
      const input = new Float32Array(1600).fill(amplitude)
      processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => input }, outputBuffer: { getChannelData: () => new Float32Array(1600) } })
    }
  }
  audio(0.1, 2)
  audio(0, 20)
  expect(stopped).not.toHaveBeenCalled()
  expect(finish).not.toHaveBeenCalled()
  audio(0.1, 1) // Speaking again resets the silence counter.
  audio(0, 26)
  await vi.waitFor(() => expect(finish).toHaveBeenCalledOnce())
  expect(stopped).toHaveBeenCalledOnce()
  expect(cancel).not.toHaveBeenCalled()
})
