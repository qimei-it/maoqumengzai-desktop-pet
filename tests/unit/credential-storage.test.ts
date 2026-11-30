import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const mock = vi.hoisted(() => ({
  root: '',
  available: vi.fn(async () => true),
  encrypt: vi.fn(async (value: string) => Buffer.from(`encrypted:${value}`)),
  decrypt: vi.fn(async (value: Buffer) => {
    if (!value.toString().startsWith('encrypted:')) throw new Error('Unreadable key')
    return { result: value.toString().slice(10), shouldReEncrypt: false }
  }),
}))
vi.mock('electron', () => ({
  app: { getPath: () => mock.root },
  safeStorage: {
    isAsyncEncryptionAvailable: mock.available,
    encryptStringAsync: mock.encrypt,
    decryptStringAsync: mock.decrypt,
  },
}))
import { clearStoredKey, loadStoredKey, saveStoredKey } from '../../src/main/ai-key'
import { clearProviderKey, loadProviderKey, saveProviderKey } from '../../src/main/provider-keys'
import { loadMailSecret, removeMailSecret, saveMailSecret } from '../../src/main/mail-secrets'

beforeEach(async () => {
  mock.root = await mkdtemp(join(tmpdir(), 'mqmz-credentials-'))
  mock.available.mockResolvedValue(true)
  vi.clearAllMocks()
})
afterEach(async () => { await rm(mock.root, { recursive: true, force: true }) })

test('async storage saves, decrypts and removes all credential types', async () => {
  const mailPath = join(mock.root, 'mail.json')
  await saveStoredKey('test-deepseek')
  await saveProviderKey('volcano', 'test-volcano')
  await saveMailSecret(mailPath, 'account', 'test-mail')
  expect(await loadStoredKey()).toBe('test-deepseek')
  expect(await loadProviderKey('volcano')).toBe('test-volcano')
  expect(await loadMailSecret(mailPath, 'account')).toBe('test-mail')
  expect(mock.encrypt).toHaveBeenCalledTimes(3)
  expect(mock.decrypt).toHaveBeenCalledTimes(3)
  await clearStoredKey()
  await clearProviderKey('volcano')
  await removeMailSecret(mailPath, 'account')
  expect(await loadStoredKey()).toBeUndefined()
  expect(await loadProviderKey('volcano')).toBeUndefined()
  expect(await loadMailSecret(mailPath, 'account')).toBeUndefined()
})

test('existing ciphertext format and legacy plaintext keys remain readable', async () => {
  const encrypted = Buffer.from('encrypted:old-key').toString('base64')
  await writeFile(join(mock.root, 'mqmz.ai.json'), JSON.stringify({ version: 1, key: `enc:${encrypted}` }))
  await writeFile(join(mock.root, 'mqmz.provider-keys.json'), JSON.stringify({ version: 1, keys: { volcano: `enc:${encrypted}`, minimax: 'plain:old-plain' } }))
  expect(await loadStoredKey()).toBe('old-key')
  expect(await loadProviderKey('volcano')).toBe('old-key')
  expect(await loadProviderKey('minimax')).toBe('old-plain')
})

test('unavailable storage preserves existing credential policy', async () => {
  mock.available.mockResolvedValue(false)
  await saveStoredKey('test-deepseek')
  await saveProviderKey('volcano', 'test-volcano')
  expect(await loadStoredKey()).toBe('test-deepseek')
  expect(await loadProviderKey('volcano')).toBe('test-volcano')
  expect(JSON.parse(await readFile(join(mock.root, 'mqmz.ai.json'), 'utf8')).key).toBe('plain:test-deepseek')
  await expect(saveMailSecret(join(mock.root, 'mail.json'), 'account', 'test-mail')).rejects.toThrow('系统凭据存储不可用')
  expect(mock.encrypt).not.toHaveBeenCalled()
})

test('unreadable ciphertext does not crash credential loading', async () => {
  const encrypted = Buffer.from('corrupt').toString('base64')
  await writeFile(join(mock.root, 'mqmz.ai.json'), JSON.stringify({ version: 1, key: `enc:${encrypted}` }))
  await writeFile(join(mock.root, 'mqmz.provider-keys.json'), JSON.stringify({ version: 1, keys: { volcano: `enc:${encrypted}` } }))
  const mailPath = join(mock.root, 'mail.json')
  await writeFile(mailPath, JSON.stringify({ version: 1, secrets: { account: encrypted } }))
  expect(await loadStoredKey()).toBeUndefined()
  expect(await loadProviderKey('volcano')).toBeUndefined()
  expect(await loadMailSecret(mailPath, 'account')).toBeUndefined()
})
