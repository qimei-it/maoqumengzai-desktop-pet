import { defaultVoiceShortcut, normalizeVoiceShortcut } from '../shared/voice-shortcut'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { maxPetAddressChars, petAddressLength } from '../shared/pet-address'
import { maxPetPromptChars, petPromptLength } from '../shared/pet-prompt'
import {
  defaultSettings,
  musicAiDailyLimits,
  musicBarStyles,
  petScales,
  themeIds,
  type Settings,
} from '../shared/settings'
import {
  hoverActions,
  maxWheelActions,
  minWheelActions,
  sliceActionCatalog,
  sliceActions,
} from '../shared/donut'
import { deepseekModelIds } from '../shared/deepseek'
import {
  modelInfo,
  migrateRemovedVolcanoModel,
  type AgentModelId,
  type AgentModelKind,
} from '../shared/agent-models'

const wheelActions = <T extends string>(
  catalog: readonly T[],
  defaults: readonly T[] = catalog,
) =>
  z
    .array(z.enum(catalog))
    .min(minWheelActions)
    .max(maxWheelActions)
    .refine(
      (actions) => new Set(actions).size === actions.length,
      '轮盘选项不能重复',
    )
    .default([...defaults])
    .catch([...defaults])

/** The hover order shipped before the shelf moved up beside the clipboard. */
const previousHoverActions = [
  'agent',
  'clipboard',
  'profile',
  'todo',
  'break',
  'water',
  'focus',
  'shelf',
  'mail',
  'settings',
] as const

/** The file orders shipped before the wheel copied a whole batch to a folder. */
const previousFileOrders = [
  [
    'stash',
    'convert',
    'archive',
    'extract',
    'shrink',
    'eat',
    'copy',
    'mail',
    'rename',
    'ask',
  ],
  [
    'ask',
    'stash',
    'archive',
    'extract',
    'shrink',
    'eat',
    'copy',
    'mail',
    'convert',
    'rename',
  ],
] as const

function matchesOrder<T extends string>(
  value: readonly T[],
  expected: readonly T[],
): boolean {
  return (
    value.length === expected.length &&
    value.every((action, index) => action === expected[index])
  )
}

const legacyHajimiName = '哈机米'

function migrateSettings(
  value: Omit<Settings, 'version'> & { version: 1 | 2 | 3 | 4 },
): Settings {
  const previousHover = matchesOrder(value.hoverWheelActions, previousHoverActions)
  const previousFile = previousFileOrders.some((order) =>
    matchesOrder(value.fileWheelActions, order),
  )
  /** v1 shipped MiniMax H3 Image as the default image model. */
  const previousImage =
    value.version === 1 && value.aiImageModel === 'MiniMax-H3-Image'
  const initializeBuiltinPrompts = value.version < 3
  const correctHajimiName =
    value.version < 4 && value.hajimiName === legacyHajimiName
  return {
    ...value,
    version: 4,
    ...(correctHajimiName ? { hajimiName: defaultSettings.hajimiName } : {}),
    ...(previousHover
      ? { hoverWheelActions: [...defaultSettings.hoverWheelActions] }
      : {}),
    ...(previousFile
      ? { fileWheelActions: [...defaultSettings.fileWheelActions] }
      : {}),
    ...(previousImage ? { aiImageModel: defaultSettings.aiImageModel } : {}),
    ...(initializeBuiltinPrompts
      ? {
          defaultPetPrompt: value.defaultPetPrompt || defaultSettings.defaultPetPrompt,
          caramelPrompt: value.caramelPrompt || defaultSettings.caramelPrompt,
          xiaokePrompt: value.xiaokePrompt || defaultSettings.xiaokePrompt,
          bigfishPrompt: value.bigfishPrompt || defaultSettings.bigfishPrompt,
          hajimiPrompt: value.hajimiPrompt || defaultSettings.hajimiPrompt,
          longniangPrompt: value.longniangPrompt || defaultSettings.longniangPrompt,
          xiaogePrompt: value.xiaogePrompt || defaultSettings.xiaogePrompt,
          awenPrompt: value.awenPrompt || defaultSettings.awenPrompt,
          ayuePrompt: value.ayuePrompt || defaultSettings.ayuePrompt,
          xiaozhiPrompt: value.xiaozhiPrompt || defaultSettings.xiaozhiPrompt,
        }
      : {}),
  }
}

const modelOfKind = (kind: AgentModelKind) =>
  z.custom<AgentModelId | ''>(
    (value) => value === '' || modelInfo(value as string)?.kind === kind,
  )

const settingsSchema = z
  .object({
    version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    petId: z.string().trim().max(80).default(''),
    petName: z.string().trim().min(1).max(20).default('麻薯'),
    defaultPetName: z.string().trim().min(1).max(20).default('麻薯'),
    defaultPetAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    defaultPetPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.defaultPetPrompt),
    caramelName: z.string().trim().min(1).max(20).default('焦糖'),
    caramelAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    caramelPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.caramelPrompt),
    xiaokeName: z.string().trim().min(1).max(20).default('小克'),
    xiaokeAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    xiaokePrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.xiaokePrompt),
    bigfishName: z.string().trim().min(1).max(20).default('大肥鱼'),
    bigfishAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    bigfishPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.bigfishPrompt),
    hajimiName: z.string().trim().min(1).max(20).default(defaultSettings.hajimiName),
    hajimiAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    hajimiPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.hajimiPrompt),
    longniangName: z.string().trim().min(1).max(20).default('龙娘'),
    longniangAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    longniangPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.longniangPrompt),
    xiaogeName: z.string().trim().min(1).max(20).default('小格'),
    xiaogeAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    xiaogePrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.xiaogePrompt),
    awenName: z.string().trim().min(1).max(20).default(defaultSettings.awenName),
    awenAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    awenPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.awenPrompt),
    ayueName: z.string().trim().min(1).max(20).default(defaultSettings.ayueName),
    ayueAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    ayuePrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.ayuePrompt),
    xiaozhiName: z.string().trim().min(1).max(20).default(defaultSettings.xiaozhiName),
    xiaozhiAddress: z.string().trim().min(1).refine(value => petAddressLength(value) <= maxPetAddressChars).default('主人'),
    xiaozhiPrompt: z.string().trim().refine(value => petPromptLength(value) <= maxPetPromptChars).default(defaultSettings.xiaozhiPrompt),
    theme: z.enum(themeIds),
    scale: z.union(petScales.map((value) => z.literal(value))),
    launchAtLogin: z.boolean(),
    speechModel: z.enum(['', 'base', 'small', 'medium', 'large-v3-turbo-q5_0', 'large-v3-turbo']).default('').catch(''),
    speechEnginePath: z.string().default(''),
    speechLocalDirectory: z.string().default(''),
    speechSource: z.enum(['managed', 'local']).default('managed'),
    speechShortcut: z.string().transform(value => normalizeVoiceShortcut(value) ?? defaultVoiceShortcut).default(defaultVoiceShortcut),
    speechEnabled: z.boolean().default(true),
    statusBubbles: z.boolean(),
    musicBubbles: z.boolean(),
    musicAiEnabled: z.boolean().default(false),
    musicAiDailyLimit: z
      .union(musicAiDailyLimits.map((value) => z.literal(value)))
      .default(30),
    musicBarStyle: z.enum(musicBarStyles).default('double'),
    shelfAutoScreenshots: z.boolean().default(true),
    shelfClipboardImages: z.boolean().default(false),
    shelfScreenshotBubble: z.boolean().default(true),
    shelfMaxRecords: z.number().int().min(50).max(500).default(100),
    screenshotFolder: z.string().max(1024).default(''),
    autoBackupEnabled: z.boolean().default(true),
    aiModel: z.enum(deepseekModelIds).default('deepseek-flash'),
    agentDefaultChatModel: modelOfKind('text').optional().catch(undefined),
    aiImageModel: modelOfKind('image')
      .default('Doubao-Seedream-5.5')
      .catch('Doubao-Seedream-5.5'),
    agentDefaultVideoModel: modelOfKind('video')
      .default('MiniMax-H3')
      .catch('MiniMax-H3'),
    agentDefaultAudioModel: modelOfKind('speech')
      .default('speech-2.8-hd')
      .catch('speech-2.8-hd'),
    aiQuotaEnabled: z.boolean().default(true),
    aiQuotaAlerts: z.boolean().default(true),
    aiQuotaRefreshMinutes: z.number().int().min(1).max(1440).default(5),
    aiQuotaOpenAIPath: z.string().max(1024).default(''),
    agentAttachmentDir: z.string().trim().max(4096).default(''),
    archiveFormat: z.enum(['zip', '7z']).optional(),
    hoverWheelActions: wheelActions(hoverActions),
    fileWheelActions: wheelActions(sliceActionCatalog, sliceActions),
  })
  .strict()
  .transform(
    ({
      archiveFormat: _legacyArchiveFormat,
      agentDefaultChatModel,
      ...rest
    }) => ({
      ...rest,
      agentDefaultChatModel:
        agentDefaultChatModel ?? rest.aiModel ?? 'deepseek-flash',
    }),
  )

export type LoadedSettings = {
  settings: Settings
  existed: boolean
  /** The file on disk used an older schema and should be rewritten. */
  upgraded?: boolean
  missingPetFields?: string[]
}

export async function loadSettingsFile(path: string): Promise<LoadedSettings> {
  try {
    const raw = JSON.parse(await readFile(path, 'utf8'))
    const migratedModel = migrateRemovedVolcanoModel(raw?.agentDefaultChatModel)
    const modelUpgraded = migratedModel !== raw?.agentDefaultChatModel
    const parsed = settingsSchema.parse({
      ...raw,
      defaultPetName: raw.defaultPetName ?? (raw.petId ? '麻薯' : raw.petName),
      ...(modelUpgraded ? { agentDefaultChatModel: migratedModel } : {}),
    })
    const settings = migrateSettings(parsed)
    return {
      settings,
      existed: true,
      upgraded: modelUpgraded || JSON.stringify(parsed) !== JSON.stringify(settings),
      missingPetFields: ['awen', 'ayue', 'xiaozhi'].flatMap(prefix => ['Name', 'Address', 'Prompt'].map(suffix => prefix + suffix)).filter(key => !Object.hasOwn(raw, key)),
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      return { settings: { ...defaultSettings }, existed: false }
    return { settings: { ...defaultSettings }, existed: false }
  }
}

let queue = Promise.resolve()

export async function saveSettingsFile(
  path: string,
  settings: Settings,
): Promise<void> {
  const value = JSON.stringify(settingsSchema.parse(settings))
  const operation = queue.then(async () => {
    await writeFile(`${path}.tmp`, value, { mode: 0o600 })
    await rename(`${path}.tmp`, path)
  })
  queue = operation.catch(() => {})
  await operation
}
