import { defaultVoiceShortcut } from './voice-shortcut'
import type { VoiceModelId } from './voice-models'
/** User-facing settings shared by the main process and the settings panel. */

import {
  hoverActions,
  sliceActions,
  type DropAction,
  type HoverAction,
} from './donut'
import type { AgentModelId } from './agent-models'
import { builtinPetById, defaultBuiltinPet } from './pet-builtins'

export const themeIds = ['default', 'halloween', 'christmas'] as const
export type ThemeId = (typeof themeIds)[number]

export const musicBarStyles = ['compact', 'double', 'minimal'] as const
export type MusicBarStyle = (typeof musicBarStyles)[number]
export const musicBarStyleLabels: Record<MusicBarStyle, string> = {
  compact: '单行',
  double: '双行',
  minimal: '仅封面',
}

export const petScales = [0.75, 1, 1.5, 2] as const
export type PetScale = (typeof petScales)[number]

export const musicAiDailyLimits = [30, 45, 60, 90, 100] as const
export type MusicAiDailyLimit = (typeof musicAiDailyLimits)[number]

export const themeLabels: Record<ThemeId, string> = {
  default: '默认',
  halloween: '万圣节',
  christmas: '圣诞',
}

export type Settings = {
  version: 4
  petId: string
  petName: string
  defaultPetName: string
  defaultPetAddress: string
  defaultPetPrompt: string
  caramelName: string
  caramelAddress: string
  caramelPrompt: string
  xiaokeName: string
  xiaokeAddress: string
  xiaokePrompt: string
  bigfishName: string
  bigfishAddress: string
  bigfishPrompt: string
  hajimiName: string
  hajimiAddress: string
  hajimiPrompt: string
  longniangName: string
  longniangAddress: string
  longniangPrompt: string
  xiaogeName: string
  xiaogeAddress: string
  xiaogePrompt: string
  awenName: string
  awenAddress: string
  awenPrompt: string
  ayueName: string
  ayueAddress: string
  ayuePrompt: string
  xiaozhiName: string
  xiaozhiAddress: string
  xiaozhiPrompt: string
  theme: ThemeId
  scale: PetScale
  launchAtLogin: boolean
  speechModel: VoiceModelId | ''
  speechEnginePath: string
  speechLocalDirectory: string
  speechSource: 'managed' | 'local'
  speechShortcut: string
  speechEnabled: boolean
  statusBubbles: boolean
  musicBubbles: boolean
  musicAiEnabled: boolean
  musicAiDailyLimit: MusicAiDailyLimit
  musicBarStyle: MusicBarStyle
  shelfAutoScreenshots: boolean
  shelfClipboardImages: boolean
  shelfScreenshotBubble: boolean
  shelfMaxRecords: number
  screenshotFolder: string
  autoBackupEnabled: boolean
  aiModel: AgentModelId
  agentDefaultChatModel: AgentModelId | ''
  aiImageModel: AgentModelId | ''
  agentDefaultVideoModel: AgentModelId | ''
  agentDefaultAudioModel: AgentModelId | ''
  aiQuotaEnabled: boolean
  aiQuotaAlerts: boolean
  aiQuotaRefreshMinutes: number
  aiQuotaOpenAIPath: string
  agentAttachmentDir: string
  hoverWheelActions: HoverAction[]
  fileWheelActions: DropAction[]
}

export type SettingsState = Omit<Settings, 'version'>

export const defaultSettings: Settings = {
  version: 4,
  petId: '',
  petName: '麻薯',
  defaultPetName: '麻薯',
  defaultPetAddress: '主人',
  defaultPetPrompt: defaultBuiltinPet.presetPrompt,
  caramelName: '焦糖',
  caramelAddress: '主人',
  caramelPrompt: builtinPetById('builtin-caramel')!.presetPrompt,
  xiaokeName: '小克',
  xiaokeAddress: '主人',
  xiaokePrompt: builtinPetById('59fdbcf9-57dd-4859-8683-f33778162c60')!.presetPrompt,
  bigfishName: '大肥鱼',
  bigfishAddress: '主人',
  bigfishPrompt: builtinPetById('6ae0ad73-3654-46ae-a5e7-ae709b93a6dc')!.presetPrompt,
  hajimiName: '哈基米',
  hajimiAddress: '主人',
  hajimiPrompt: builtinPetById('cd30ed72-c093-405e-a34d-1051bcc73d02')!.presetPrompt,
  longniangName: '龙娘',
  longniangAddress: '主人',
  longniangPrompt: builtinPetById('5ae600a6-b143-4dd3-8715-971356960b3f')!.presetPrompt,
  xiaogeName: '小格',
  xiaogeAddress: '主人',
  xiaogePrompt: builtinPetById('e730f813-34ff-4850-8b80-87ad4a2fe7b9')!.presetPrompt,
  awenName: '阿问', awenAddress: '主人', awenPrompt: builtinPetById('ddda920d-741e-4d3a-9b74-511c51212b73')!.presetPrompt,
  ayueName: '阿月', ayueAddress: '主人', ayuePrompt: builtinPetById('b12b2ab0-93a9-4b90-9deb-b5c6a144fb77')!.presetPrompt,
  xiaozhiName: '小智', xiaozhiAddress: '主人', xiaozhiPrompt: builtinPetById('ee710563-d146-4518-a011-08b444686096')!.presetPrompt,
  theme: 'default',
  scale: 1,
  launchAtLogin: false,
  speechModel: '',
  speechEnginePath: '',
  speechLocalDirectory: '',
  speechSource: 'managed',
  speechShortcut: defaultVoiceShortcut,
  speechEnabled: true,
  statusBubbles: true,
  musicBubbles: true,
  musicAiEnabled: false,
  musicAiDailyLimit: 30,
  musicBarStyle: 'double',
  shelfAutoScreenshots: true,
  shelfClipboardImages: false,
  shelfScreenshotBubble: true,
  shelfMaxRecords: 100,
  screenshotFolder: '',
  autoBackupEnabled: true,
  aiModel: 'deepseek-flash',
  agentDefaultChatModel: 'deepseek-flash',
  aiImageModel: 'Doubao-Seedream-5.5',
  agentDefaultVideoModel: 'MiniMax-H3',
  agentDefaultAudioModel: 'speech-2.8-hd',
  aiQuotaEnabled: true,
  aiQuotaAlerts: true,
  aiQuotaRefreshMinutes: 5,
  aiQuotaOpenAIPath: '',
  agentAttachmentDir: '',
  hoverWheelActions: [...hoverActions],
  fileWheelActions: [...sliceActions],
}

export function isThemeId(value: string): value is ThemeId {
  return (themeIds as readonly string[]).includes(value)
}

export function isPetScale(value: number): value is PetScale {
  return (petScales as readonly number[]).includes(value)
}
