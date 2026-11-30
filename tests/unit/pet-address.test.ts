import { expect, test } from 'vitest'
import { petAddressLength, petAddressOptions } from '../../src/shared/pet-address'
import { commandSchema } from '../../src/main/schemas'
import { mailArrivalLine } from '../../src/shared/companion-lines'

test('address counts user-perceived characters and validates the IPC boundary', () => {
  const command = { type: 'pet-create-start', name: '团子', species: '猫', prompt: '' }
  expect(commandSchema.safeParse({ ...command, styleId: 'mqmz-retro-pixel' }).success).toBe(true)
  expect(commandSchema.safeParse({ ...command, styleId: 'unknown' }).success).toBe(false)
  for (const address of ['Sir', 'お兄ちゃん', '🙂'.repeat(16), 'a'.repeat(16), '👨‍👩‍👧‍👦'.repeat(16)]) {
    expect(commandSchema.safeParse({ ...command, address }).success).toBe(true)
  }
  expect(petAddressLength('👨‍👩‍👧‍👦')).toBe(1)
  expect(commandSchema.safeParse({ ...command, address: '🙂'.repeat(17) }).success).toBe(false)
  expect(commandSchema.safeParse({ ...command, address: '  ' }).success).toBe(false)
  expect(commandSchema.safeParse(command).success).toBe(true)
  expect(petAddressOptions).toContain('Sir')
  expect(mailArrivalLine('Sir')).toBe('Sir，来邮件啦')
})
