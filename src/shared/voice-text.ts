import { Converter } from 'opencc-js/t2cn'

let simplified: ReturnType<typeof Converter> | undefined
/** Normalize script only; preserve the speaker's wording, numbers and mixed-language terms. */
export function simplifyVoiceText(text: string): string {
  simplified ??= Converter({ from: 't', to: 'cn' })
  return simplified(text)
}
