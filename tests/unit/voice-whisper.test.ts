import { readFile } from 'node:fs/promises'
import { describe, expect, test } from 'vitest'
import { transcribeWhisper } from '../../src/main/voice-whisper'
import { simplifyVoiceText } from '../../src/shared/voice-text'
import { voiceWav } from '../../src/renderer/voice-recorder'

describe('voice PCM transport', () => {
  test('normalizes traditional transcripts without rewriting words or mixed-language content', () => {
    expect(simplifyVoiceText('請幫我整理今天的待辦事項，下午3點開會。')).toBe('请帮我整理今天的待办事项，下午3点开会。')
    expect(simplifyVoiceText('啟動 VS Code，打開 README.md，版本 v1.2。')).toBe('启动 VS Code，打开 README.md，版本 v1.2。')
    expect(simplifyVoiceText('唔該，幫我開會。')).toBe('唔该，帮我开会。')
  })
  test('encodes microphone audio as mono 16 kHz signed PCM', () => {
    const bytes = voiceWav([new Float32Array(48000).fill(0.5)], 48000)
    const view = new DataView(bytes.buffer)
    expect(bytes.length).toBe(32044)
    expect(view.getUint32(24, true)).toBe(16000)
    expect(view.getInt16(44, true)).toBe(16383)
  })
  test('rejects invalid and oversized recordings before starting a process', async () => {
    await expect(transcribeWhisper('missing', 'missing', new Uint8Array(10))).rejects.toThrow('录音格式无效')
    await expect(transcribeWhisper('missing', 'missing', new Uint8Array(3_000_000))).rejects.toThrow('录音格式无效')
  })
  test.skipIf(!process.env.MQMZ_WHISPER_TEST_CLI)('transcribes a real Chinese audio file with the installed base engine', async () => {
    const wav = new Uint8Array(await readFile(process.env.MQMZ_WHISPER_TEST_WAV!))
    const text = await transcribeWhisper(process.env.MQMZ_WHISPER_TEST_CLI!, process.env.MQMZ_WHISPER_TEST_MODEL!, wav)
    expect(text).toMatch(/今天/)
    expect(text).toMatch(/开会/)
    expect(text).not.toMatch(/[請幫辦開會點]/)
  })
})
