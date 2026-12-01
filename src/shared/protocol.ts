import type { VoiceModelId, VoiceModelState } from './voice-models'
import type { ClipboardConfig, ClipboardState } from './clipboard'
import type {
  AgentApprovalMode,
  AgentMode,
  AgentReasoning,
  AgentSkillDetail,
  AgentSkillView,
  AgentState,
  AgentAttachmentPick,
} from './agent'
import type { AgentModelId } from './agent-models'
import type { FfmpegEngineState } from './ffmpeg'
import type { GenerationParams } from './generation'
import type { FocusSession, WaterEntry } from './focus'
import type { AiQuotaState } from './ai-quota'
import type {
  MailAlert,
  MailAttachmentPick,
  MailComposeDraft,
  MailComposeState,
  MailConfig,
  MailPanelState,
  MailProvider,
  MailState,
} from './mail'
import type { RenameConfig } from './rename'
import type { SettingsState } from './settings'
import type { PetStatsView } from './pet-stats'
import type { PetPoseId, PetStyleId } from './pet-style'
import type { PetSpecies } from './pet-species'
import type { UpdateState } from './update'

/** Windows that can hold work which a forced quit would throw away. */
export type DirtyScope = 'mail-compose' | 'agent-input'
export type { ClipboardConfig, ClipboardEntry, ClipboardState } from './clipboard'
export type {
  AgentApprovalMode,
  AgentMode,
  AgentState,
  AgentAttachmentPick,
  AgentSkillDetail,
  AgentSkillView,
} from './agent'
export type { FfmpegEngineState, FfmpegEngineStatus } from './ffmpeg'
export type {
  MailAccount,
  MailAttachmentInfo,
  MailConfig,
  MailMessageDetail,
  MailMessageSummary,
  MailPanelState,
  MailProvider,
  MailState,
} from './mail'

export const channels = {
  snapshot: 'mqmz:prototype:snapshot',
  updated: 'mqmz:prototype:updated',
  command: 'mqmz:prototype:command',
  mask: 'mqmz:pet:hit-mask',
  pointer: 'mqmz:pet:pointer',
  hover: 'mqmz:pet:hover',
  selectFiles: 'mqmz:files:select',
  selectEntry: 'mqmz:files:select-entry',
  receiveFiles: 'mqmz:files:receive',
  petPhotos: 'mqmz:pet:photos',
  startDrag: 'mqmz:files:start-drag',
  capture: 'mqmz:capture:preview',
  saveCapture: 'mqmz:capture:save-preview',
  mailSecret: 'mqmz:mail:secret',
  mailAttachments: 'mqmz:mail:attachments',
  agentAttachments: 'mqmz:agent:attachments',
  agentAttachmentRemove: 'mqmz:agent:attachments-remove',
  agentAttachmentPrune: 'mqmz:agent:attachments-prune',
  agentAttachmentRetry: 'mqmz:agent:attachments-retry',
  agentAttachFiles: 'mqmz:agent:attach-files',
  agentAttachmentPaste: 'mqmz:agent:attachments-paste',
  agentAttachmentPreview: 'mqmz:agent:attachments-preview',
  agentOpenWithFiles: 'mqmz:agent:open-with-files',
  agentAttachmentCancel: 'mqmz:agent:attachments-cancel',
  agentCopyOutput: 'mqmz:agent:copy-output',
  agentSaveSession: 'mqmz:agent:save-session',
  agentSaveSource: 'mqmz:agent:save-source',
  agentSaveSourceAs: 'mqmz:agent:save-source-as',
  agentSaveMediaAs: 'mqmz:agent:save-media-as',
  agentSourceOpen: 'mqmz:agent:source-open',
  agentSourceDirectory: 'mqmz:agent:source-directory',
  agentRevealSource: 'mqmz:agent:reveal-source',
  agentDiagramExport: 'mqmz:agent:diagram-export',
  petVoiceShortcutCheck: 'mqmz:pet:voice-shortcut-check',
  petVoiceShortcutCapture: 'mqmz:pet:voice-shortcut-capture',
  petVoiceShortcut: 'mqmz:pet:voice-shortcut',
  petVoiceSetup: 'mqmz:pet:voice-setup',
  petVoice: 'mqmz:pet:voice',
  petVoiceToggle: 'mqmz:pet:voice-toggle',
  agentVoiceTranscribe: 'mqmz:agent:voice-transcribe',
  agentSkillsRefresh: 'mqmz:agent:skills-refresh',
  agentSkillInstall: 'mqmz:agent:skill-install',
  agentSkillRead: 'mqmz:agent:skill-read',
  agentSkillToggle: 'mqmz:agent:skill-toggle',
  agentSkillReveal: 'mqmz:agent:skill-reveal',
  agentSkillRemove: 'mqmz:agent:skill-remove',
  aiVerify: 'mqmz:ai:verify',
  minimaxVerify: 'mqmz:minimax:verify',
  volcanoVerify: 'mqmz:volcano:verify',
  openExternal: 'mqmz:open-external',
  pickDirectory: 'mqmz:directory:pick',
  toastFit: 'mqmz:toast:fit',
  toastHover: 'mqmz:toast:hover',
} as const

export type Rect = { x: number; y: number; width: number; height: number }
export type HitMask = {
  rect: Rect
  width: number
  height: number
  alpha: number[]
}
export type DisplayInfo = {
  id: number
  label: string
  bounds: Rect
  workArea: Rect
  scaleFactor: number
}
export type LocalFile = {
  id: string
  name: string
  size: number
  modifiedAt: number
  kind: 'file' | 'folder'
  /** macOS Finder alias; the shelf renders it with the shortcut artwork. */
  shortcut?: boolean
  status: 'received' | 'shelved'
}
export type ReceivedFolder = { id: string; name: string }
export type ReceivedBatch = {
  token: number
  fileIds: string[]
  folders: ReceivedFolder[]
  skippedFolders: string[]
  /** Drop order across files and folders, used by index/counter renames. */
  order: { id: string; kind: 'file' | 'folder' }[]
}
export type BellyEntry = {
  id: string
  name: string
  size: number
  kind: 'file' | 'folder'
  eatenAt: number
  expiresAt: number
}
export type LabEvent = { time: string; message: string }
export type MusicState = {
  playing: boolean
  title?: string
  artist?: string
  source?: 'apple' | 'system'
  shuffle?: boolean
  repeat?: 'off' | 'all' | 'one'
  muted?: boolean
  volume?: number
  duration?: number
  position?: number
  positionAt?: number
  positionReliable?: boolean
  album?: string
  genre?: string
  cover?: string
  appName?: string
}
export type LyricsState = {
  key: string
  synced: string | null
  plain: string | null
  instrumental: boolean
  missing?: boolean
  version?: number
}
export type BubbleState = {
  text: string
  mood: string
  ai?: boolean
}
export type AiMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  error?: boolean
}
export type AiFile = { id: string; name: string; size: number }
export const archiveFormats = [
  'zip',
  '7z',
  'tar',
  'tgz',
  'gz',
  'bz2',
  'xz',
] as const
export type ArchiveFormat = (typeof archiveFormats)[number]
export const archiveFormatLabels: Record<ArchiveFormat, string> = {
  zip: 'ZIP',
  '7z': '7Z',
  tar: 'TAR',
  tgz: 'TGZ',
  gz: 'GZ',
  bz2: 'BZ2',
  xz: 'XZ',
}
export const multiFileArchiveFormats = [
  'zip',
  '7z',
  'tar',
  'tgz',
] as const satisfies readonly ArchiveFormat[]
export const singleFileArchiveFormats = [
  'gz',
  'bz2',
  'xz',
] as const satisfies readonly ArchiveFormat[]
export type ArchiveFile = {
  id: string
  name: string
  size: number
  kind: 'file' | 'folder'
  shortcut?: boolean
}
export type ArchiveOutcome = {
  count: number
  name: string
  size: number
  format: ArchiveFormat
  folderCount?: number
}
export type ArchiveState = {
  busy: boolean
  files: ArchiveFile[]
  outcome?: ArchiveOutcome
  notice?: string
  canReveal: boolean
}
export type ConvertFile = { id: string; name: string; size: number }
export type ConvertAction =
  | 'jpg'
  | 'png'
  | 'webp'
  | 'mp4'
  | 'mov'
  | 'mkv'
  | 'webm'
  | 'gif'
  | 'webp-anim'
  | 'mp3'
  | 'wav'
  | 'm4a'
  | 'flac'
  | 'ogg'
  | 'pdf-png'
  | 'pdf-jpg'
  | 'pdf-txt'
  | 'office-pdf'
  | 'office-docx'
  | 'office-xlsx'
  | 'office-pptx'
  | 'ofd-pdf'
  | 'ofd-png'
  | 'ofd-jpg'
  | 'csv-xlsx'
  | 'document-pdf'
  | 'pdf'
  | 'merge-pdf'
  | 'split-pdf'
  | 'pdf-encrypt'
  | 'pdf-decrypt'
export type ConvertTargetGroup = 'image' | 'video' | 'audio' | 'pdf'
export type ConvertTarget = {
  id: ConvertAction
  label: string
  group: ConvertTargetGroup
}
export type ConvertOutputKind =
  | 'image'
  | 'video'
  | 'audio'
  | 'text'
  | 'office'
  | 'pdf'
export type ConvertOutput = {
  id: string
  name: string
  size: number
  format: string
  kind: ConvertOutputKind
  preview?: string
}
export type ConvertProgress = {
  done: number
  total: number
  percent?: number
}
export type ConvertOutcome = {
  converted: number
  failed: number
  messages: string[]
  outputs: ConvertOutput[]
}
export type FocusPhase = 'focus' | 'short' | 'long'
export type TodoListColor =
  | 'red'
  | 'orange'
  | 'amber'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'sky'
  | 'pink'
  | 'brown'
  | 'gray'
  | 'slate'
export const todoListColors: readonly TodoListColor[] = [
  'red',
  'orange',
  'amber',
  'yellow',
  'green',
  'teal',
  'blue',
  'sky',
  'pink',
  'brown',
  'gray',
  'slate',
]
export const defaultTodoListIcon = 'u1F4CB-clipboard'
export type TodoRepeat =
  | 'none'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'monthly'
  | 'yearly'
export const todoRepeats: readonly TodoRepeat[] = [
  'none',
  'daily',
  'weekdays',
  'weekly',
  'monthly',
  'yearly',
]
export type FocusTodo = {
  id: string
  text: string
  done: boolean
  listId: string | null
  dueAt: number | null
  urgent: boolean
  flagged: boolean
  notes: string
  tags: string[]
  repeat: TodoRepeat
  repeatFromId: string | null
}
export type TodoList = {
  id: string
  name: string
  groupId: string | null
  color: TodoListColor
  icon: string
}
export type TodoGroup = { id: string; name: string }
export type BreakKind = 'sitting' | 'eyes'
export type SettingsSection =
  | 'appearance'
  | 'data'
  | 'profile'
  | 'clipboard'
  | 'shelf'
  | 'conversion'
  | 'speech'
  | 'mail'
  | 'music'
  | 'ai'
  | 'about'
export type FocusState = {
  phase: FocusPhase
  running: boolean
  remaining: number
  completed: number
  focusMinutes: number
  shortMinutes: number
  longMinutes: number
  focusSeconds: number
  shortSeconds: number
  longSeconds: number
  water: boolean
  waterInterval: number
  waterStart: number
  waterEnd: number
  waterNextAt?: number
  waterGoal: number
  breakSitting: boolean
  breakSittingInterval: number
  breakSittingNextAt?: number
  breakEyes: boolean
  breakEyesInterval: number
  breakEyesNextAt?: number
  breakDnd: boolean
  breakDndStart: number
  breakDndEnd: number
  todos: FocusTodo[]
  todoLists: TodoList[]
  todoGroups: TodoGroup[]
  todoTags: string[]
  sessions: FocusSession[]
  waterLog: WaterEntry[]
}
export type RenameFile = {
  id: string
  name: string
  kind: 'file' | 'folder'
}
export type RenameOutcome = { count: number; undone: boolean }
export type RenameState = {
  busy: boolean
  files: RenameFile[]
  canUndo: boolean
  outcome?: RenameOutcome
}
export type ConvertState = {
  mode: 'convert' | 'audio'
  busy: boolean
  files: ConvertFile[]
  targets: ConvertTarget[]
  progress: ConvertProgress
  outcome?: ConvertOutcome
  notice?: string
  canReveal: boolean
}
export type AiTestState = {
  status: 'idle' | 'testing' | 'ok' | 'error'
  latencyMs?: number
  error?: string
}
export type AgentAttachmentProgress = {
  total: number
  done: number
  name: string
  stage?: string
}
export type AiProviderState = {
  configured: boolean
  test: AiTestState
  models?: string[]
  modelsError?: string
}
export type SettingsPrompt = {
  provider: 'volcano'
  action: 'add-key'
  at: number
}
export type PetCard = {
  id: string
  name: string
  species?: PetSpecies
  cover?: string
  active: boolean
  builtin?: boolean
}
export type PetAssets = {
  id: string
  name: string
  address?: string
  styleName: string
  species?: PetSpecies
  poses: Record<PetPoseId, string>
  prompt?: string
}
export type PetCreateStep = 'edit' | 'generating' | 'base-preview' | 'preview'
export type PetCreatePhoto = {
  id: string
  name: string
  url: string
}
export type PetCreatePose = {
  id: PetPoseId
  label: string
  status: 'pending' | 'generating' | 'done' | 'error'
  url?: string
  error?: string
}
export type PetCreateState = {
  open: boolean
  step: PetCreateStep
  name: string
  address: string
  species: PetSpecies | ''
  styleId: PetStyleId
  prompt: string
  photos: PetCreatePhoto[]
  poses: PetCreatePose[]
  busy: boolean
  volcanoReady: boolean
  existingNames: string[]
  error?: string
}
export type AiState = {
  configured: boolean
  busy: boolean
  files: AiFile[]
  messages: AiMessage[]
  test: AiTestState
  models?: string[]
  modelsError?: string
  minimax: AiProviderState
  volcano: AiProviderState
}
export type LocalEngineState = {
  status: 'missing' | 'ready' | 'error'
  source: string
  version?: string
  error?: string
}
export type ToastPart = { text: string; code?: boolean }
/** Click target carried by an actionable toast bubble. */
export type ToastAction = {
  type: 'todo'
  todoId: string
  listId: string | null
} | { type: 'update' }
/** One-shot request that opens the todo panel on a specific row. */
export type TodoFocusTarget = {
  todoId: string
  listId: string | null
  /** Bumped for every request so clicking the same reminder again re-applies. */
  nonce: number
}

export type BackupSnapshot = {
  id: string
  createdAt: number
  bytes: number
}

export type BackupState = {
  autoEnabled: boolean
  retention: number
  snapshots: BackupSnapshot[]
  busy: boolean
  lastAt?: number
  error?: string
  restore?: { ok: boolean; at: number; message?: string }
}

export type ShelfFolderView = {
  path: string
  label: string
  exists: boolean
}

export type Snapshot = {
  runtime: { platform: string; arch: string; electron: string; version: string; homeDir?: string }
  updater: UpdateState
  unsaved: DirtyScope[]
  petBounds: Rect
  displays: DisplayInfo[]
  scale: number
  dropArmed: boolean
  wheelOpen: boolean
  passthrough: boolean
  maskReady: boolean
  screenPermission: string
  shortcutRegistered: boolean
  files: LocalFile[]
  received?: ReceivedBatch
  belly: BellyEntry[]
  events: LabEvent[]
  blockedRequests: number
  music: MusicState
  barVisible: boolean
  lyricsOpen: boolean
  lyrics?: LyricsState
  lyricsAvailable?: boolean
  bubble?: BubbleState
  musicAiCache: {
    count: number
    bytes: number
    today: number
    limit: number
  }
  toast?: string
  toastParts?: ToastPart[]
  toastAction?: ToastAction
  todoFocus?: TodoFocusTarget
  mailAlert?: MailAlert
  aiOpen: boolean
  ai: AiState
  speech?: { phase: 'idle' | 'listening' | 'processing'; ready: boolean; shortcutRegistered: boolean; selectedModel: VoiceModelId | ''; source: 'managed' | 'local'; models: VoiceModelState[]; localModels: VoiceModelState[] }
  agent: AgentState
  agentDraftAttachments: AgentAttachmentPick[]
  agentAttachmentProgress?: AgentAttachmentProgress
  agentSkills: AgentSkillView[]
  agentMaximized: boolean
  aiQuota: AiQuotaState
  backup: BackupState
  convertOpen: boolean
  convert: ConvertState
  archiveOpen: boolean
  archive: ArchiveState
  renameOpen: boolean
  rename: RenameState
  settingsOpen: boolean
  settings: SettingsState
  settingsSection: SettingsSection
  settingsPrompt?: SettingsPrompt
  mail: MailState
  mailPanel: MailPanelState
  mailMaximized: boolean
  mailCompose: MailComposeState
  pomodoroOpen: boolean
  waterOpen: boolean
  breakOpen: boolean
  todoOpen: boolean
  todoMaximized: boolean
  profileOpen: boolean
  clipboardOpen: boolean
  clipboard: ClipboardState
  petAssets?: PetAssets
  pets: PetCard[]
  petStats: PetStatsView
  petCreate: PetCreateState
  shelfFolders: ShelfFolderView[]
  dataDir: string
  shelfInvalidCount: number
  engines: {
    ffmpeg: FfmpegEngineState
    libreoffice: LocalEngineState
    builtin: Record<
      string,
      { status: 'ready' | 'error'; version: string; error?: string }
    >
  }
  focus: FocusState
}
export type Command =
  | { type: 'recover' }
  | { type: 'show-lab' }
  | { type: 'show-pocket' }
  | { type: 'hide-pocket' }
  | { type: 'drop-arm'; armed: boolean }
  | { type: 'scale'; scale: number }
  | { type: 'move-display'; displayId: number }
  | { type: 'remove-file'; fileId: string }
  | { type: 'clear-shelf' }
  | { type: 'reveal-file'; fileId: string }
  | { type: 'save-copy'; fileId: string }
  | { type: 'copy-to'; fileIds: string[]; folderIds: string[]; destination: string }
  | { type: 'move-to'; fileIds: string[]; folderIds: string[]; destination: string }
  | { type: 'wheel'; open: boolean }
  | { type: 'eat-files'; fileIds: string[]; folderIds: string[] }
  | { type: 'restore-eaten'; entryId: string }
  | {
      type: 'music-control'
      action: 'previous' | 'toggle' | 'next' | 'shuffle' | 'repeat' | 'mute'
    }
  | { type: 'music-ai-clear' }
  | { type: 'bar-toggle' }
  | { type: 'lyrics' }
  | { type: 'lyrics-width'; width: number }
  | { type: 'ai-open'; fileIds: string[] }
  | { type: 'ai-close' }
  | { type: 'ai-config'; apiKey: string; test?: boolean }
  | { type: 'ai-clear' }
  | { type: 'ai-delete' }
  | { type: 'ai-test'; apiKey?: string }
  | { type: 'ai-models'; apiKey?: string }
  | { type: 'minimax-config'; apiKey: string; test?: boolean }
  | { type: 'minimax-test'; apiKey?: string }
  | { type: 'minimax-delete' }
  | { type: 'volcano-config'; apiKey: string; test?: boolean }
  | { type: 'volcano-test'; apiKey?: string }
  | { type: 'volcano-models'; apiKey?: string }
  | { type: 'volcano-delete' }
  | { type: 'ai-quota-refresh' }
  | {
      type: 'ai-quota-config'
      patch: {
        enabled?: boolean
        refreshMinutes?: number
        openaiPath?: string
      }
    }
  | { type: 'ai-quota-choose-openai' }
  | { type: 'ai-send'; prompt: string }
  | { type: 'ai-keys' }
  | { type: 'agent-open' }
  | { type: 'agent-close' }
  | {
      type: 'agent-send'
      prompt: string
      attachmentIds?: string[]
      generation?: GenerationParams
      skills?: string[]
    }
  | { type: 'agent-retry' }
  | { type: 'agent-message-regenerate' }
  | { type: 'agent-cancel' }
  | { type: 'agent-approve'; id: string }
  | { type: 'agent-approve-same'; id: string }
  | { type: 'agent-deny'; id: string }
  | { type: 'agent-session-new' }
  | { type: 'agent-project-open'; projectId: string }
  | {
      type: 'agent-project-create'
      name: string
      workspace: string
    }
  | {
      type: 'agent-project-update'
      id: string
      name?: string
      workspace?: string
    }
  | { type: 'agent-project-delete'; id: string }
  | { type: 'agent-project-pin'; id: string; pinned: boolean }
  | {
      type: 'agent-project-policy'
      id: string
      policy: 'ask' | 'allow' | 'deny'
    }
  | { type: 'agent-project-reveal'; id: string }
  | { type: 'agent-session-rename'; id: string; title: string }
  | { type: 'agent-session-pin'; id: string; pinned: boolean }
  | {
      type: 'agent-session-move'
      id: string
      projectId: string | null
    }
  | { type: 'agent-session-select'; id: string }
  | { type: 'agent-session-delete'; id: string }
  | { type: 'agent-session-archive'; id: string; archived: boolean }
  | { type: 'agent-session-clear'; id: string }
  | { type: 'agent-mode'; mode: AgentMode }
  | { type: 'agent-approval-mode'; mode: AgentApprovalMode }
  | { type: 'agent-model'; model: AgentModelId }
  | {
      type: 'agent-generation-model'
      kind: 'image' | 'video' | 'speech'
      model: AgentModelId
    }
  | { type: 'agent-reasoning'; reasoning: AgentReasoning }
  | { type: 'agent-workspace'; projectId: string | null }
  | { type: 'agent-config'; apiKey: string }
  | { type: 'agent-keys' }
  | { type: 'profile-create' }
  | { type: 'profile-bind' }
  | { type: 'pet-create-open' }
  | { type: 'pet-create-close' }
  | { type: 'pet-create-pick-photos' }
  | { type: 'pet-create-remove-photo'; id: string }
  | { type: 'pet-create-species'; species: PetSpecies }
  | {
      type: 'pet-create-start'
      name: string
      address?: string
      species: PetSpecies
      styleId?: PetStyleId
      prompt: string
    }
  | { type: 'pet-create-retry'; pose: PetPoseId }
  | { type: 'pet-create-confirm-base' }
  | { type: 'pet-create-cancel' }
  | { type: 'pet-create-save' }
  | { type: 'pet-prompt-save'; prompt: string }
  | { type: 'pet-address-save'; address: string }
  | { type: 'pet-default' }
  | { type: 'pet-select'; id: string }
  | { type: 'pet-delete'; id: string }
  | { type: 'update-check' }
  | { type: 'update-download' }
  | { type: 'update-cancel' }
  | { type: 'update-install' }
  | { type: 'dirty-state'; scope: DirtyScope; dirty: boolean }
  | { type: 'extract-audio'; fileIds: string[] }
  | { type: 'convert-open'; fileIds: string[] }
  | { type: 'convert-start'; action: ConvertAction; password?: string }
  | { type: 'convert-cancel' }
  | { type: 'convert-move-file'; fileId: string; direction: 'up' | 'down' }
  | { type: 'convert-remove-file'; fileId: string }
  | { type: 'convert-output-open'; outputId: string }
  | { type: 'convert-close' }
  | { type: 'convert-reveal' }
  | { type: 'notify'; text: string; parts?: ToastPart[] }
  | { type: 'rename-open'; fileIds: string[]; folderIds: string[] }
  | { type: 'rename-apply'; config: RenameConfig }
  | { type: 'rename-undo' }
  | { type: 'rename-close' }
  | { type: 'archive-open'; fileIds: string[]; folderIds: string[] }
  | { type: 'archive-start'; format: ArchiveFormat }
  | { type: 'archive-remove-file'; fileId: string }
  | { type: 'archive-close' }
  | { type: 'archive-reveal' }
  | { type: 'extract-archives'; fileIds: string[] }
  | { type: 'shrink-files'; fileIds: string[] }
  | { type: 'settings-open' }
  | { type: 'settings-close' }
  | { type: 'settings-section'; section: SettingsSection }
  | {
      type: 'settings-update'
      patch: Partial<SettingsState>
    }
  | { type: 'settings-open-data' }
  | { type: 'settings-auto-backup'; enabled: boolean }
  | { type: 'settings-backup-export' }
  | { type: 'settings-backup-restore'; snapshot?: string }
  | { type: 'settings-choose-agent-dir' }
  | { type: 'settings-open-agent-dir' }
  | { type: 'settings-clear-cache' }
  | { type: 'settings-clear-belly' }
  | { type: 'settings-clear-pets' }
  | { type: 'settings-delete-data' }
  | { type: 'settings-open-licenses' }
  | { type: 'hover-mode'; active: boolean }
  | { type: 'pomodoro-open' }
  | { type: 'pomodoro-close' }
  | { type: 'water-open' }
  | { type: 'water-close' }
  | { type: 'water-drink' }
  | { type: 'todo-open'; todoId?: string; listId?: string | null }
  | { type: 'todo-focus-ack'; nonce: number }
  | { type: 'todo-close' }
  | { type: 'focus-start' }
  | { type: 'focus-pause' }
  | { type: 'focus-reset' }
  | { type: 'focus-skip' }
  | { type: 'focus-phase'; phase: FocusPhase }
  | { type: 'focus-water'; enabled: boolean }
  | {
      type: 'focus-water-config'
      interval: number
      start: number
      end: number
    }
  | {
      type: 'focus-durations'
      focus: number
      short: number
      long: number
      focusSeconds: number
      shortSeconds: number
      longSeconds: number
    }
  | {
      type: 'focus-duration-bump'
      unit: 'minutes' | 'seconds'
      delta: number
    }
  | { type: 'water-goal'; goal: number }
  | { type: 'water-snooze'; minutes?: number }
  | { type: 'break-open' }
  | { type: 'break-close' }
  | { type: 'profile-open' }
  | { type: 'profile-close' }
  | { type: 'pet-poke' }
  | { type: 'clipboard-open' }
  | { type: 'clipboard-close' }
  | { type: 'clipboard-copy'; id: string }
  | { type: 'clipboard-pin'; id: string; pinned: boolean }
  | { type: 'clipboard-remove'; id: string }
  | { type: 'clipboard-clear' }
  | { type: 'clipboard-config'; patch: Partial<ClipboardConfig> }
  | { type: 'shelf-scan' }
  | { type: 'shelf-clear-invalid' }
  | { type: 'shelf-choose-folder' }
  | { type: 'engine-install'; id: 'ffmpeg' | 'libreoffice' }
  | { type: 'engine-cancel'; id: 'ffmpeg' }
  | { type: 'engine-recheck'; id: 'ffmpeg' }
  | { type: 'engine-detect'; id: 'ffmpeg' | 'libreoffice' }
  | { type: 'engine-use-local'; id: 'ffmpeg' | 'libreoffice' }
  | { type: 'engine-remove'; id: 'ffmpeg' | 'libreoffice' }
  | { type: 'engine-self-check' }
  | {
      type: 'mail-add-account'
      provider: MailProvider
      email: string
      secret: string
      displayName?: string
    }
  | {
      type: 'mail-reauthorize'
      accountId: string
      secret: string
      displayName?: string
    }
  | { type: 'mail-remove-account'; accountId: string }
  | {
      type: 'mail-help'
      provider: MailProvider
      target?: 'client' | 'app-password'
    }
  | { type: 'mail-sync'; accountId?: string }
  | { type: 'mail-load-more' }
  | { type: 'mail-search'; query: string }
  | {
      type: 'mail-compose-open'
      accountId?: string
      draftId?: string
      draft?: MailComposeDraft
    }
  | { type: 'mail-compose-close' }
  | {
      type: 'mail-draft-save'
      draftId?: string
      accountId: string
      to: string
      cc: string
      bcc: string
      subject: string
      body: string
      bodyHtml: string
      attachmentIds: string[]
    }
  | { type: 'mail-draft-delete'; id: string }
  | { type: 'mail-remove-attachment'; id: string }
  | { type: 'mail-archive'; uid: number }
  | { type: 'mail-delete'; uid: number }
  | { type: 'mail-move'; uid: number; folder: string }
  | { type: 'mail-copy-code' }
  | { type: 'mail-alert-copy' }
  | { type: 'mail-alert-open' }
  | { type: 'mail-alert-dismiss' }
  | {
      type: 'mail-send'
      accountId: string
      draftId?: string
      to: string
      cc?: string
      bcc?: string
      subject: string
      body: string
      bodyHtml?: string
      attachmentIds: string[]
    }
  | { type: 'mail-update-config'; patch: Partial<MailConfig> }
  | { type: 'mail-clear-cache' }
  | { type: 'mail-choose-attachment-dir' }
  | { type: 'mail-open-attachment-dir' }
  | { type: 'mail-compose-files'; fileIds: string[] }
  | { type: 'mail-open'; accountId?: string; folder?: string }
  | { type: 'mail-folder'; accountId: string; folder: string }
  | { type: 'mail-close' }
  | { type: 'mail-refresh' }
  | { type: 'mail-select'; uid: number }
  | {
      type: 'mail-save-attachment'
      uid: number
      part: string
      open?: boolean
    }
  | { type: 'break-toggle'; kind: BreakKind; enabled: boolean }
  | { type: 'break-interval'; kind: BreakKind; minutes: number }
  | { type: 'break-snooze'; kind: BreakKind; minutes?: number }
  | { type: 'break-dnd'; enabled: boolean; start: number; end: number }
  | {
      type: 'todo-add'
      text: string
      listId?: string | null
      dueAt?: number | null
      urgent?: boolean
      flagged?: boolean
      tags?: string[]
      repeat?: TodoRepeat
    }
  | { type: 'todo-toggle'; id: string }
  | { type: 'todo-remove'; id: string }
  | { type: 'todo-clear-done'; ids?: string[] }
  | { type: 'todo-tag-rename'; from: string; to: string }
  | { type: 'todo-tag-remove'; tag: string }
  | {
      type: 'todo-update'
      id: string
      patch: {
        text?: string
        listId?: string | null
        dueAt?: number | null
        urgent?: boolean
        flagged?: boolean
        notes?: string
        tags?: string[]
        repeat?: TodoRepeat
      }
    }
  | {
      type: 'todo-list-add'
      name: string
      groupId?: string | null
      color?: TodoListColor
      icon?: string
    }
  | {
      type: 'todo-list-update'
      id: string
      name?: string
      color?: TodoListColor
      icon?: string
      groupId?: string | null
    }
  | { type: 'todo-list-remove'; id: string }
  | { type: 'todo-group-add'; name: string }
  | { type: 'todo-group-update'; id: string; name: string }
  | { type: 'todo-group-remove'; id: string }
  | {
      type: 'panel-control'
      action: 'minimize' | 'maximize' | 'close' | 'toggle-default'
    }
  | { type: 'volume-popup'; show: boolean }
  | { type: 'volume'; value: number }
  | { type: 'refresh' }
  | { type: 'open-data' }
  | { type: 'screen-settings' }
  | { type: 'quit' }
export type Result<T> = { ok: true; value: T } | { ok: false; error: string }
export type CapturePreview = { id: string; name: string; dataUrl: string }
export interface PrototypeApi {
  readonly bridgeStatus: {
    readonly sandboxed: boolean
    readonly contextIsolated: boolean
  }
  snapshot(): Promise<Result<Snapshot>>
  command(command: Command): Promise<Result<Snapshot>>
  setHitMask(mask: HitMask): Promise<Result<void>>
  pointer(phase: 'down' | 'up' | 'cancel'): Promise<Result<void>>
  selectFiles(): Promise<Result<Snapshot>>
  selectEntry(): Promise<Result<Snapshot>>
  receiveFiles(files: File[]): Promise<Result<Snapshot>>
  addPetPhotos(files: File[]): Promise<Result<Snapshot>>
  startDrag(fileId: string): void
  capturePreview(): Promise<Result<CapturePreview[]>>
  saveCapture(id: string): Promise<Result<Snapshot>>
  mailSecret(accountId: string): Promise<Result<string>>
  mailChooseAttachments(): Promise<Result<MailAttachmentPick[]>>
  pickAgentAttachments(): Promise<
    Result<{ added: AgentAttachmentPick[]; skipped: string[] }>
  >
  attachAgentFiles(
    files: File[],
  ): Promise<Result<{ added: AgentAttachmentPick[]; skipped: string[] }>>
  openAgentWithFiles(files: File[]): Promise<Result<void>>
  attachAgentClipboardImage(): Promise<
    Result<{ added: AgentAttachmentPick[]; skipped: string[] } | null>
  >
  readAgentAttachmentPreview(id: string): Promise<Result<string | null>>
  cancelAgentAttachmentParsing(): Promise<Result<void>>
  retryAgentAttachment(
    id: string,
  ): Promise<Result<AgentAttachmentPick>>
  releaseAgentAttachment(id: string): Promise<Result<void>>
  pruneAgentAttachments(): Promise<Result<string[]>>
  copyAgentOutput(text: string): Promise<Result<void>>
  saveAgentSession(id: string): Promise<Result<string>>
  saveAgentSource(id: string): Promise<Result<string>>
  saveAgentSourceAs(id: string): Promise<Result<string | null>>
  saveAgentMediaAs(ids: string[]): Promise<Result<string[] | null>>
  openAgentSource(id: string): Promise<Result<void>>
  openAgentSourceDirectory(id: string): Promise<Result<void>>
  revealAgentSource(id: string): Promise<Result<void>>
  exportAgentDiagram(
    kind: 'svg' | 'png',
    data: string,
  ): Promise<Result<string | null>>
  checkVoiceShortcut(shortcut: string): Promise<Result<void>>
  setVoiceShortcutCapture(active: boolean): Promise<Result<void>>
  setVoiceShortcut(shortcut: string): Promise<Result<void>>
  petVoiceSetup(action: 'download' | 'cancel' | 'local' | 'check' | 'remove' | 'apply' | 'apply-local', model?: VoiceModelId): Promise<Result<void>>
  petVoice(action: 'start' | 'partial' | 'finish' | 'cancel', data?: Uint8Array, windowStart?: number): Promise<Result<string>>
  onPetVoiceToggle(listener: () => void): () => void
  transcribeAgentVoice(data: Uint8Array): Promise<Result<string>>
  refreshAgentSkills(): Promise<Result<AgentSkillView[]>>
  addAgentSkill(): Promise<Result<AgentSkillDetail[]>>
  readAgentSkill(id: string): Promise<Result<AgentSkillDetail>>
  setAgentSkillEnabled(
    id: string,
    enabled: boolean,
  ): Promise<Result<AgentSkillView>>
  revealAgentSkill(id: string): Promise<Result<void>>
  removeAgentSkill(id: string): Promise<Result<boolean>>
  verifyAgentKey(apiKey: string): Promise<Result<void>>
  verifyMiniMaxKey(apiKey: string): Promise<Result<void>>
  verifyVolcanoKey(apiKey: string): Promise<Result<void>>
  openExternal(url: string): Promise<Result<void>>
  pickDirectory(title?: string): Promise<Result<string | null>>
  toastFit(width: number, height: number): void
  toastHover(hovering: boolean): void
  onSnapshot(listener: (snapshot: Snapshot) => void): () => void
  onHover(listener: () => void): () => void
}
