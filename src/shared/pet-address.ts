export const defaultPetAddress = '主人'
export const maxPetAddressChars = 16
export const petAddressOptions = ['主人', '小主', '靓仔', '老大', 'Amigo', 'Buddy', 'Sir', '陛下', '公主', '主公', '殿下', '小姐', '少爷', '哥哥', '姐姐', 'お兄ちゃん', 'お姉ちゃん', '오빠', '언니', '형', '누나'] as const

export function petAddressLength(value: string): number {
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)].length
}
