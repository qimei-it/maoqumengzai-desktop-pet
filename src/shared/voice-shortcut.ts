export const defaultVoiceShortcut = 'Alt+Shift+V'
const modifiers = ['Command', 'Control', 'Alt', 'Shift'] as const
const keys = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/

/** Limit global shortcuts to predictable keys with at least two modifiers. */
export function normalizeVoiceShortcut(value: string): string | null {
  const parts = value.split('+')
  if (parts.length < 3 || parts.length > 5) return null
  const key = parts.pop()!
  if (!keys.test(key) || new Set(parts).size !== parts.length || parts.some(part => !modifiers.includes(part as typeof modifiers[number]))) return null
  return [...modifiers.filter(part => parts.includes(part)), key].join('+')
}
export function voiceShortcutFromEvent(event: Pick<KeyboardEvent, 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'isComposing'>): string | null {
  if (event.isComposing) return null
  const match = /^(?:Key([A-Z])|Digit([0-9])|(F(?:[1-9]|1[0-2])))$/.exec(event.code)
  if (!match) return null
  const held = [event.metaKey && 'Command', event.ctrlKey && 'Control', event.altKey && 'Alt', event.shiftKey && 'Shift'].filter(Boolean)
  return normalizeVoiceShortcut([...held, match[1] || match[2] || match[3]].join('+'))
}
export function displayVoiceShortcut(value: string, platform: string): string {
  const labels: Record<string, string> = platform === 'darwin'
    ? { Command: 'Command (⌘)', Control: 'Control (⌃)', Alt: 'Option (⌥)', Shift: 'Shift (⇧)' }
    : { Command: 'Win', Control: 'Ctrl', Alt: 'Alt', Shift: 'Shift' }
  return value.split('+').map(part => labels[part] ?? part).join(' + ')
}

/** Short labels keep the full key combination visible inside the editor. */
export function compactVoiceShortcut(value: string, platform: string): string {
  const labels: Record<string, string> = platform === 'darwin'
    ? { Command: 'Command', Control: 'Control', Alt: 'Option', Shift: 'Shift' }
    : { Command: 'Win', Control: 'Ctrl', Alt: 'Alt', Shift: 'Shift' }
  return value.split('+').map(part => labels[part] ?? part).join(' + ')
}
