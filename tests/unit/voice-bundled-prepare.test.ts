import { execFile } from 'node:child_process'
import { access, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from 'vitest'

const execute = promisify(execFile)
const script = resolve('scripts/prepare-voice-model.mjs')

test('packaging rejects an invalid bundled model without leaving a published file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-prepare-model-'))
  try {
    const bad = join(directory, 'bad.bin')
    await writeFile(bad, 'invalid')
    await expect(execute(process.execPath, [script], { cwd: directory, env: { ...process.env, MQMZ_BASE_MODEL_SOURCE: bad } })).rejects.toThrow()
    await expect(access(join(directory, 'resources/engines/whisper/models/ggml-base.bin'))).rejects.toThrow()
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test.skipIf(!process.env.MQMZ_WHISPER_TEST_MODEL)('packaging prepares and reuses verified base weights', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-prepare-model-'))
  try {
    const env = { ...process.env, MQMZ_BASE_MODEL_SOURCE: process.env.MQMZ_WHISPER_TEST_MODEL! }
    await execute(process.execPath, [script], { cwd: directory, env })
    const model = join(directory, 'resources/engines/whisper/models/ggml-base.bin')
    expect((await stat(model)).size).toBeGreaterThan(100_000_000)
    const again = await execute(process.execPath, [script], { cwd: directory, env })
    expect(again.stdout).toContain('已校验')
  } finally { await rm(directory, { recursive: true, force: true }) }
})
