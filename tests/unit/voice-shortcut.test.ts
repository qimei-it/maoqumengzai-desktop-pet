import { describe, expect, test } from 'vitest'
import { compactVoiceShortcut, displayVoiceShortcut, normalizeVoiceShortcut, voiceShortcutFromEvent } from '../../src/shared/voice-shortcut'
describe('voice shortcut', () => {
  test('records physical keys and formats platform modifiers', () => {
    const shortcut = voiceShortcutFromEvent({ code: 'KeyV', metaKey: false, ctrlKey: false, altKey: true, shiftKey: true, isComposing: false })!
    expect(shortcut).toBe('Alt+Shift+V')
    expect(displayVoiceShortcut(shortcut, 'darwin')).toBe('Option (⌥) + Shift (⇧) + V')
    expect(displayVoiceShortcut(shortcut, 'win32')).toBe('Alt + Shift + V')
    expect(compactVoiceShortcut(shortcut, 'darwin')).toBe('Option + Shift + V')
    expect(compactVoiceShortcut('Command+Shift+M', 'darwin')).toBe('Command + Shift + M')
    expect(compactVoiceShortcut(shortcut, 'win32')).toBe('Alt + Shift + V')
    expect(voiceShortcutFromEvent({ code: 'KeyM', metaKey: true, ctrlKey: false, altKey: false, shiftKey: true, isComposing: false })).toBe('Command+Shift+M')
  })
  test('rejects incomplete, duplicate, untrusted and unsupported shortcuts', () => {
    for (const value of ['V', 'Alt+V', 'Alt+Alt+V', 'Alt+Shift+Escape', 'Alt+Shift+F13', 'Meta+Shift+V']) expect(normalizeVoiceShortcut(value)).toBeNull()
    expect(normalizeVoiceShortcut('Shift+Control+F12')).toBe('Control+Shift+F12')
  })
})
