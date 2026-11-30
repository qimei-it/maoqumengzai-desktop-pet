import sharp from 'sharp'
import { describe, expect, test } from 'vitest'
import {
  analyzePetImage,
  normalizePetImage,
  normalizePetImageSet,
} from '../../src/main/pet-image'

async function canvas(
  width: number,
  height: number,
  rect?: { left: number; top: number; width: number; height: number },
  alpha = 0,
): Promise<Buffer> {
  const channels = 4
  const data = Buffer.alloc(width * height * channels)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside =
        rect &&
        x >= rect.left &&
        x < rect.left + rect.width &&
        y >= rect.top &&
        y < rect.top + rect.height
      const offset = (y * width + x) * channels
      data[offset] = 180
      data[offset + 1] = 140
      data[offset + 2] = 110
      data[offset + 3] = inside ? 255 : alpha
    }
  }
  return sharp(data, { raw: { width, height, channels } }).png().toBuffer()
}

describe('pet image normalization', () => {
  test('detects real alpha and visible bounds', async () => {
    const buffer = await canvas(1024, 1024, {
      left: 300,
      top: 100,
      width: 400,
      height: 800,
    })
    const analysis = await analyzePetImage(buffer)
    expect(analysis).toMatchObject({
      width: 1024,
      height: 1024,
      hasAlphaChannel: true,
      hasTransparentPixels: true,
      hasOpaquePixels: true,
    })
    expect(analysis.bounds).toEqual({
      left: 300,
      top: 100,
      width: 400,
      height: 800,
    })
    expect(analysis.padding?.bottom).toBeCloseTo(124 / 1024)
  })

  test('fits into 448 and pins the bottom anchor', async () => {
    const buffer = await canvas(1024, 1024, {
      left: 300,
      top: 100,
      width: 400,
      height: 800,
    })
    const result = await normalizePetImage(buffer)
    const output = await sharp(result.buffer).metadata()
    expect(output).toMatchObject({ width: 448, height: 448, hasAlpha: true })
    expect(result.bounds.width).toBeLessThanOrEqual(413)
    expect(result.bounds.height).toBeLessThanOrEqual(413)
    expect(result.bounds.top + result.bounds.height).toBe(430)
    expect(result.bounds.left).toBe(
      Math.floor((448 - result.bounds.width) / 2),
    )
    const check = await analyzePetImage(result.buffer)
    expect(check.hasTransparentPixels).toBe(true)
    expect(check.padding?.bottom).toBeCloseTo(18 / 448, 2)
  })

  test('rejects opaque images', async () => {
    const buffer = await canvas(1024, 1024, undefined, 255)
    await expect(normalizePetImage(buffer)).rejects.toThrow('真实透明通道')
  })

  test('rejects empty images', async () => {
    const buffer = await canvas(1024, 1024, undefined, 0)
    await expect(normalizePetImage(buffer)).rejects.toThrow('没有可见内容')
  })

  test('keeps the same scale and position across poses with an extra prop', async () => {
    const base = await canvas(1024, 1024, { left: 412, top: 200, width: 200, height: 600 })
    const pose = await sharp(base).composite([{
      input: { create: { width: 100, height: 140, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } },
      left: 200, top: 650,
    }]).png().toBuffer()
    const [a, b] = await normalizePetImageSet([base, pose])
    const first = await sharp(a!.buffer).raw().toBuffer()
    const second = await sharp(b!.buffer).raw().toBuffer()
    let matching = 0
    let mismatches = 0
    for (let i = 0; i < first.length; i += 4) {
      if (first[i + 3] === 255) {
        if (!second.subarray(i, i + 4).equals(first.subarray(i, i + 4))) mismatches += 1
        matching += 1
      }
    }
    expect(matching).toBeGreaterThan(1000)
    // Independent pixel rounding may move the edge by one display pixel.
    expect(mismatches / matching).toBeLessThan(0.03)
    expect(b!.bounds.left).toBeLessThan(a!.bounds.left)
    expect(a!.bounds.top).toBeGreaterThanOrEqual(0)
    expect(b!.bounds.left).toBeGreaterThanOrEqual(0)
    expect(b!.bounds.top + b!.bounds.height).toBeLessThanOrEqual(448)
  })

  test('rejects mismatched source dimensions in a pose set', async () => {
    const a = await canvas(1024, 1024, { left: 10, top: 10, width: 20, height: 20 })
    const b = await canvas(512, 512, { left: 10, top: 10, width: 20, height: 20 })
    await expect(normalizePetImageSet([a, b])).rejects.toThrow('尺寸不一致')
  })

  test('aligns vertically shifted poses to a common bottom anchor', async () => {
    const a = await canvas(1024, 1024, { left: 412, top: 100, width: 200, height: 600 })
    const b = await canvas(1024, 1024, { left: 412, top: 250, width: 200, height: 600 })
    const [first, second] = await normalizePetImageSet([a, b])
    expect(first!.bounds).toEqual(second!.bounds)
  })
})
