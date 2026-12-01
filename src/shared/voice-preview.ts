/** Combine adjacent preview windows. The final transcript is always decoded independently. */
export class VoicePreview {
  private previousStart = -1
  private committed = ''
  private current = ''
  reset(): void { this.previousStart = -1; this.committed = ''; this.current = '' }
  update(start: number, text: string): string {
    const clean = text.trim()
    if (!clean || start < this.previousStart) return this.value()
    if (this.previousStart >= 0 && start > this.previousStart)
      this.committed = mergePreview(this.committed, this.current)
    this.previousStart = start
    this.current = clean
    return this.value()
  }
  value(): string { return mergePreview(this.committed, this.current) }
}
function mergePreview(left: string, right: string): string {
  if (!left) return right
  if (!right) return left
  // Ignore formatting differences and tolerate small recognition revisions in
  // the overlapping audio. Prefer the newer window for the shared words.
  const normalize = (value: string) => {
    const chars: { char: string; index: number }[] = []
    let index = 0
    for (const char of value) {
      if (/[\p{L}\p{N}]/u.test(char)) chars.push({ char: char.toLowerCase(), index })
      index += char.length
    }
    return chars
  }
  const a = normalize(left), b = normalize(right)
  let best: { start: number; score: number; length: number } | undefined
  const limitA = Math.min(a.length, 80), limitB = Math.min(b.length, 80)
  for (let aLength = 2; aLength <= limitA; aLength++) {
    const suffix = a.slice(a.length - aLength)
    let previous = Array.from({ length: limitB + 1 }, (_, i) => i)
    for (let i = 1; i <= aLength; i++) {
      const row = [i]
      for (let j = 1; j <= limitB; j++) row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + (suffix[i - 1].char === b[j - 1].char ? 0 : 1))
      previous = row
    }
    for (let bLength = Math.max(2, aLength - Math.floor(aLength / 4)); bLength <= Math.min(limitB, aLength + Math.floor(aLength / 4)); bLength++) {
      const length = Math.max(aLength, bLength), distance = previous[bLength]
      if (distance > 0 && (Math.min(aLength, bLength) < 6 || distance / length > 0.2)) continue
      const score = Math.min(aLength, bLength) - distance * 2
      if (!best || score > best.score || (score === best.score && length > best.length)) best = { start: a[a.length - aLength].index, score, length }
    }
  }
  if (best) return left.slice(0, best.start) + right
  return `${left} ${right}`
}
