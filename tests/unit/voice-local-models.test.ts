import { access, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { scanLocalVoiceModels } from '../../src/main/voice-local-models'

test('ignores invalid weights and leaves local files untouched', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-local-model-'))
  try {
    const invalid = join(directory, 'ggml-small.bin')
    await writeFile(invalid, 'not a model')
    expect(await scanLocalVoiceModels(directory)).toEqual([])
    await access(invalid)
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test.skipIf(!process.env.MQMZ_WHISPER_TEST_MODEL)('recognizes an official model in a model subdirectory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mqmz-local-model-'))
  try {
    await mkdir(join(directory, 'base'))
    await symlink(process.env.MQMZ_WHISPER_TEST_MODEL!, join(directory, 'base', 'ggml-base.bin'))
    const found = await scanLocalVoiceModels(directory)
    expect(found.map(model => [model.id, model.status])).toEqual([['base', 'ready']])
    await access(process.env.MQMZ_WHISPER_TEST_MODEL!)
  } finally { await rm(directory, { recursive: true, force: true }) }
})
