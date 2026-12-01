import { describe, expect, test } from 'vitest'
import { voicePreviewWindow } from '../../src/renderer/voice-recorder'
import { VoicePreview } from '../../src/shared/voice-preview'

describe('voice preview sliding windows', () => {
  test('caps long recordings and keeps overlapping audio across window transitions', () => {
    const rate = 16000
    const chunks = Array.from({ length: 30 }, (_, index) => new Float32Array(rate).fill(index + 1))
    const first = voicePreviewWindow(chunks.slice(0, 8), rate)
    const next = voicePreviewWindow(chunks.slice(0, 9), rate)
    const long = voicePreviewWindow(chunks, rate)
    expect(first.start).toBe(0)
    expect(next.start).toBe(6000)
    expect(next.chunks[0][0]).toBe(7)
    expect(next.chunks.reduce((total, chunk) => total + chunk.length, 0)).toBe(3 * rate)
    expect(long.start).toBe(24000)
    expect(long.chunks.reduce((total, chunk) => total + chunk.length, 0)).toBe(6 * rate)
  })
  test('replaces revisable text in a window, joins overlaps and rejects stale updates', () => {
    const preview = new VoicePreview()
    expect(preview.update(0, '请帮我整理今天的待办')).toBe('请帮我整理今天的待办')
    expect(preview.update(0, '请帮我整理今天的待办事项')).toBe('请帮我整理今天的待办事项')
    expect(preview.update(6000, '待办事项并提醒我')).toBe('请帮我整理今天的待办事项并提醒我')
    expect(preview.update(0, '旧结果')).toBe('请帮我整理今天的待办事项并提醒我')
    expect(preview.update(6000, '')).toBe('请帮我整理今天的待办事项并提醒我')
    preview.reset()
    expect(preview.update(0, '新的任务')).toBe('新的任务')
  })
  test('joins overlapping text despite punctuation and small recognition revisions', () => {
    const preview = new VoicePreview()
    preview.update(0, '请帮我整理今天的待办事项。')
    expect(preview.update(6000, '今天的代办事项，并提醒我')).toBe('请帮我整理今天的代办事项，并提醒我')
    expect(preview.update(6000, '今天的待办事项，并提醒我')).toBe('请帮我整理今天的待办事项，并提醒我')
  })
  test('does not discard unrelated windows or break surrogate pairs', () => {
    const preview = new VoicePreview()
    preview.update(0, '🐱请帮我记录今天的安排')
    expect(preview.update(6000, '今天的安排，并打开日历')).toBe('🐱请帮我记录今天的安排，并打开日历')
    const unrelated = new VoicePreview()
    unrelated.update(0, '帮我打开浏览器')
    expect(unrelated.update(6000, '然后搜索天气')).toBe('帮我打开浏览器 然后搜索天气')
  })
})
