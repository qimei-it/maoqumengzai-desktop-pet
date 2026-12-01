<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { compactVoiceShortcut, defaultVoiceShortcut, displayVoiceShortcut, voiceShortcutFromEvent } from '../shared/voice-shortcut'
import { voiceModels, type VoiceModelId } from '../shared/voice-models'
import { Archive, AudioLines, Boxes, ClipboardList, CpuAi, Database, ExternalLink, Info, Mail, Palette, PawPrint, PenLine, Plus, SixteenthNotes, Trash } from '@lucide/vue'
import {
  formatOpenAiAccountStatus,
  formatQuotaClock,
  formatQuotaFreshness,
} from '../shared/ai-quota'
import type { AiQuotaProviderState } from '../shared/ai-quota'
import type {
  AiTestState,
  Command,
  SettingsSection,
  Snapshot,
} from '../shared/protocol'
import type { ClipboardConfig } from '../shared/clipboard'
import { clipboardDefaults } from '../shared/clipboard'
import { builtinEngines, optionalEngines } from '../shared/conversion-engines'
import { minimaxModelCatalog } from '../shared/minimax'
import {
  hasVolcanoSeedreamModel,
  volcanoApiKeyUrl,
  volcanoModelManagementUrl,
} from '../shared/volcano'
import {
  agentModels,
  agentImageModels,
  agentProviderLabels,
  agentTextModels,
  integratedVolcanoModels,
  volcanoModelListed,
  type AgentModelId,
  type AgentModelInfo,
  type AgentProvider,
} from '../shared/agent-models'
import PetCreateWizard from './PetCreateWizard.vue'
import UpdateDialog from './UpdateDialog.vue'
import {
  defaultSettings,
  musicBarStyleLabels,
  musicBarStyles,
  petScales,
  musicAiDailyLimits,
  themeIds,
  themeLabels,
  type MusicAiDailyLimit,
  type PetScale,
  type SettingsState,
  type ThemeId,
} from '../shared/settings'
import {
  hoverActionLabels,
  hoverActions,
  hoverLabels,
  maxWheelActions,
  minWheelActions,
  sliceActionCatalog,
  sliceActions,
  sliceLabelColumns,
  sliceLabels,
  type DropAction,
  type HoverAction,
} from '../shared/donut'
import ClipboardSettings from './ClipboardSettings.vue'
import catBase from './assets/pet/ragdoll/base.png'
import MusicBarPreview from './MusicBarPreview.vue'
import MailSettings from './MailSettings.vue'
import MiddleEllipsis from './MiddleEllipsis.vue'
import PanelHeader from './PanelHeader.vue'
import SegmentedControl from './SegmentedControl.vue'
import SelectField from './SelectField.vue'
import WheelConfigurator from './WheelConfigurator.vue'
import WheelPreview from './WheelPreview.vue'

const window = globalThis.window

const props = defineProps<{ state?: Snapshot; error?: string }>()
const emit = defineEmits<{
  command: [command: Command]
  editPet: [id: string]
}>()
function markPetEditPointer(): void {
  document.body.dataset.input = 'pointer'
}

const nav = [
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'data', label: '数据', icon: Database },
  { id: 'profile', label: '桌宠档案', icon: PawPrint },
  { id: 'clipboard', label: '剪贴板', icon: ClipboardList },
  { id: 'shelf', label: '文件置物架', icon: Archive },
  { id: 'conversion', label: '格式转换', icon: Boxes },
  { id: 'speech', label: '语音识别', icon: AudioLines },
  { id: 'mail', label: '邮件客户端', icon: Mail },
  { id: 'music', label: '音乐播放器', icon: SixteenthNotes },
  { id: 'ai', label: '智能体', icon: CpuAi },
  { id: 'about', label: '关于', icon: Info },
] as const
const speechModels = voiceModels
const speechActionErrors = ref<Partial<Record<VoiceModelId, string>>>({})
const localSpeechError = ref('')
function speechModelState(id: VoiceModelId) {
  return props.state?.speech?.models.find(model => model.id === id)
}
function speechModelLabel(id: VoiceModelId): string {
  const status = speechModelState(id)?.status
  if (status === 'ready') return props.state?.speech?.source !== 'local' && props.state?.speech?.selectedModel === id ? '正在使用' : '可用'
  if (status === 'downloading') return '下载中'
  if (status === 'checking') return '校验中'
  if (status === 'error') return '不可用'
  return '未安装'
}
async function setupSpeechModel(action: 'download' | 'cancel' | 'remove' | 'local' | 'check' | 'apply' | 'apply-local', model: VoiceModelId = 'base') {
  speechActionErrors.value[model] = ''
  if (action === 'local' || action === 'apply-local') localSpeechError.value = ''
  const result = await window.mqmz?.petVoiceSetup(action, model)
  if (result && !result.ok) {
    if (action === 'local' || action === 'apply-local') localSpeechError.value = result.error
    else speechActionErrors.value[model] = result.error
  }
}
const section = computed<SettingsSection>(
  () => props.state?.settingsSection ?? 'appearance',
)
const apiKey = ref('')
const keyError = ref('')
const verifyingKey = ref(false)
const editingKey = ref(false)
const minimaxKey = ref('')
const minimaxKeyError = ref('')
const verifyingMiniMaxKey = ref(false)
const editingMiniMaxKey = ref(false)
const minimaxModelsOpen = ref(false)
const minimaxModelPreview = ref('')
const volcanoKey = ref('')
const volcanoKeyError = ref('')
const verifyingVolcanoKey = ref(false)
const editingVolcanoKey = ref(false)
const volcanoModelsOpen = ref(false)
const volcanoModelPreview = ref('')
const volcanoRow = ref<HTMLElement | null>(null)
const volcanoInput = ref<HTMLInputElement | null>(null)
const wheelEditor = ref<'hover' | 'file' | null>(null)

const settings = computed<SettingsState>(
  () => props.state?.settings ?? defaultSettings,
)
const backup = computed(() => props.state?.backup)
const updater = computed(() => props.state?.updater)
const updateDialogOpen = ref(false)
watch(
  () => updater.value?.status,
  (status) => { updateDialogOpen.value = status === 'downloading' || status === 'downloaded' },
  { immediate: true },
)
const updateText = computed(() => {
  const state = updater.value
  if (!state) return '未连接'
  switch (state.status) {
    case 'checking':
      return '检查中'
    case 'available':
      return `发现 v${state.version ?? ''}`
    case 'downloading':
      return `下载中 ${state.percent ?? 0}%`
    case 'downloaded':
      return `v${state.version ?? ''} 已下载`
    case 'up-to-date':
      return '已是最新'
    case 'error':
      return '检查失败'
    case 'unavailable':
      return '当前版本不检查更新'
    default:
      return '待检查'
  }
})
const updateAction = computed<'check' | 'download' | 'install' | null>(() => {
  switch (updater.value?.status) {
    case 'available':
      return 'download'
    case 'downloaded':
      return 'install'
    case 'downloading':
    case 'unavailable':
      return null
    default:
      return 'check'
  }
})
const updateActionLabel = computed(() => {
  if (updateAction.value === 'download') return '下载'
  if (updateAction.value === 'install') return '查看'
  return '检查'
})
function runUpdateAction(): void {
  const action = updateAction.value
  if (action === 'download') emit('command', { type: 'update-download' })
  else if (action === 'install') updateDialogOpen.value = true
  else if (action === 'check') emit('command', { type: 'update-check' })
}
const restoreOpen = ref(false)
function backupSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
function backupTime(at: number): string {
  return new Date(at).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}
const manualBackupDescription = '立即把本地数据打包导出为 ZIP 文件。'
const restoreDescription = '用备份覆盖当前本地数据并重启应用。'
const cacheDescription = '浏览器缓存与临时文件，清理后不影响设置、待办与素材。'
const appDataDescription =
  '设置、密钥、待办、邮件缓存与桌宠素材，删除后应用会重启并回到初始状态。'
const petAssetsDescription =
  '删除除当前正在使用的桌宠之外的自定义素材，删除后无法恢复。'
const bellyDescription =
  '拖给桌宠「丢掉」的文件，7 天内可在置物架取回，过期后自动删除。'
const chatModelDescription = '用于智能体对话、工具调用与音乐互动。'
const imageModelDescription =
  '用于自定义桌宠出图与图像生成，未设置时这些功能不可用。'
const videoModelDescription = '用于视频生成工具，未设置时该功能不可用。'
const audioModelDescription = '用于智能体语音合成，未设置时该功能不可用。'
const musicAiDescription = computed(() =>
  textModelConfigured.value
    ? '根据歌曲信息与歌词生成互动内容，使用「默认推理模型」，可能联网搜索并把歌曲信息与歌词发送给对应供应商。'
    : '根据歌曲信息与歌词生成互动内容；需要先在设置中配置一个文本模型。',
)
const autoBackupDescription = computed(
  () =>
    `每天自动备份一次本地数据，保留最近 ${backup.value?.retention ?? 7} 份。`,
)
function toggleAutoBackup(): void {
  emit('command', {
    type: 'settings-auto-backup',
    enabled: !(backup.value?.autoEnabled ?? true),
  })
}
function restoreSnapshot(snapshot: string): void {
  emit('command', { type: 'settings-backup-restore', snapshot })
}
const providerOrder: AgentProvider[] = ['deepseek', 'minimax', 'volcano']
const kindOrder = ['text', 'image', 'video', 'speech']
function groupedModels(
  models: readonly AgentModelInfo[],
  available: (provider: AgentProvider) => boolean,
) {
  return providerOrder
    .map((provider) => ({
      provider,
      label: agentProviderLabels[provider],
      models: models
        .filter((model) => model.provider === provider)
        .sort(
          (left, right) =>
            kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind),
        ),
    }))
    .filter((group) => group.models.length > 0 && available(group.provider))
}
const musicAiCache = computed(() => props.state?.musicAiCache)
const musicAiCacheLabel = computed(() => {
  const cache = musicAiCache.value
  if (!cache?.count) return '暂无缓存'
  const mb = cache.bytes / (1024 * 1024)
  const size =
    mb >= 1
      ? `${mb.toFixed(1)} MB`
      : `${Math.max(1, Math.round(cache.bytes / 1024))} KB`
  return `${cache.count} 首 / ${size}`
})
const clipboardConfig = computed<ClipboardConfig>(
  () => props.state?.clipboard ?? clipboardDefaults,
)
const themes = themeIds.map((id) => ({ id, label: themeLabels[id] }))
const activePetCover = computed(
  () => props.state?.petAssets?.poses.base ?? catBase,
)
const petProfiles = computed(() =>
  (props.state?.pets ?? []).map((pet) => ({
    id: pet.id,
    name: pet.name,
    cover: pet.cover ?? catBase,
    active: pet.active,
    builtin: Boolean(pet.builtin || pet.id === 'default'),
    note: pet.builtin || pet.id === 'default'
      ? '内置形象'
      : `已陪伴 ${props.state?.petStats.daysTogether ?? 0} 天`,
  })),
)
const configured = computed(() => Boolean(props.state?.ai.configured))
const aiQuota = computed(() => props.state?.aiQuota)
const openAiAccountStatus = computed(() =>
  formatOpenAiAccountStatus(aiQuota.value?.openai),
)
const aiModels = computed(() => props.state?.ai.models ?? [])
const aiModelsError = computed(() => props.state?.ai.modelsError)
const minimax = computed(() => props.state?.ai.minimax)
const minimaxConfigured = computed(() => minimax.value?.configured === true)
const minimaxTest = computed<AiTestState>(
  () => minimax.value?.test ?? { status: 'idle' },
)
const minimaxVerifiedKey = ref('')
const minimaxModelsVisible = computed(() => {
  if (editingMiniMaxKey.value) {
    const key = minimaxKey.value.trim()
    return Boolean(key) && key === minimaxVerifiedKey.value
  }
  return minimaxConfigured.value
})
const minimaxLatencyClass = computed(() => {
  const latency = minimaxTest.value.latencyMs ?? 0
  if (latency <= 400) return 'is-fast'
  if (latency <= 1200) return 'is-medium'
  return 'is-slow'
})
const volcano = computed(() => props.state?.ai.volcano)
const volcanoConfigured = computed(() => volcano.value?.configured === true)
/** 任意一家配置了 Key 就能提供一个文本模型，音乐互动跟随默认推理模型。 */
const textModelConfigured = computed(
  () => configured.value || minimaxConfigured.value || volcanoConfigured.value,
)
const volcanoTest = computed<AiTestState>(
  () => volcano.value?.test ?? { status: 'idle' },
)
const volcanoModels = computed(() => volcano.value?.models ?? [])
const supportedVolcanoModels = computed(() => integratedVolcanoModels(volcanoModels.value))
const volcanoModelsError = computed(() => volcano.value?.modelsError)
const volcanoVerifiedKey = ref('')
const volcanoModelsVisible = computed(() => {
  if (editingVolcanoKey.value) {
    const key = volcanoKey.value.trim()
    return Boolean(key) && key === volcanoVerifiedKey.value
  }
  return volcanoConfigured.value
})
const volcanoLatencyClass = computed(() => {
  const latency = volcanoTest.value.latencyMs ?? 0
  if (latency <= 400) return 'is-fast'
  if (latency <= 1200) return 'is-medium'
  return 'is-slow'
})
/** The key works, but the pet image model is not activated on this account. */
const volcanoSeedreamMissing = computed(
  () =>
    volcanoModelsVisible.value &&
    volcanoModels.value.length > 0 &&
    !hasVolcanoSeedreamModel(volcanoModels.value),
)
const volcanoSeedreamWarning = computed(
  () =>
    volcanoSeedreamMissing.value &&
    volcanoTest.value.status !== 'testing' &&
    volcanoTest.value.status !== 'error',
)
function providerHasKey(provider: AgentProvider): boolean {
  if (provider === 'minimax') return minimaxConfigured.value
  if (provider === 'volcano') return volcanoConfigured.value
  return configured.value
}
const textModelGroups = computed(() =>
  groupedModels(agentTextModels, providerHasKey),
)
const imageModelGroups = computed(() =>
  groupedModels(agentImageModels, providerHasKey),
)
const videoModelGroups = computed(() =>
  groupedModels(
    agentModels.filter((model) => model.kind === 'video'),
    providerHasKey,
  ),
)
const audioModelGroups = computed(() =>
  groupedModels(
    agentModels.filter((model) => model.kind === 'speech'),
    providerHasKey,
  ),
)
const modelPreview = ref('')
const modelsOpen = ref(false)
watch(
  aiModels,
  (models) => {
    if (!models.includes(modelPreview.value))
      modelPreview.value = models[0] ?? ''
  },
  { immediate: true },
)
watch(editingKey, (value) => {
  if (!value) modelsOpen.value = false
})
watch(configured, (value) => {
  if (!value) modelsOpen.value = false
})
function addMiniMaxKey(): void {
  minimaxKey.value = ''
  editingMiniMaxKey.value = true
}
function cancelMiniMaxKey(): void {
  editingMiniMaxKey.value = false
  minimaxKey.value = ''
}
function deleteMiniMaxKey(): void {
  emit('command', { type: 'minimax-delete' })
}
function openProviderKeys(provider: 'deepseek' | 'minimax' | 'volcano'): void {
  void window.mqmz?.openExternal(
    provider === 'deepseek'
      ? 'https://platform.deepseek.com/api_keys'
      : provider === 'minimax'
        ? 'https://platform.minimax.cn/console/keys'
        : volcanoApiKeyUrl,
  )
}
function openVolcanoModels(): void {
  void window.mqmz?.openExternal(volcanoModelManagementUrl)
}
/** Hover text is a sentence; the visible status text stays bare. */
function tooltipText(text?: string): string {
  const value = text?.trim()
  if (!value) return ''
  return /[。！？.!?]$/.test(value) ? value : `${value}。`
}
function testSavedMiniMaxKey(): void {
  if (!minimaxConfigured.value || minimaxTest.value.status === 'testing') return
  emit('command', { type: 'minimax-test' })
}
function testDraftMiniMaxKey(): void {
  const value = minimaxKey.value.trim()
  if (!value || minimaxTest.value.status === 'testing') return
  emit('command', { type: 'minimax-test', apiKey: value })
}
function testAndPullMiniMaxModels(): void {
  const value = minimaxKey.value.trim()
  if (!value) return
  emit('command', { type: 'minimax-test', apiKey: value })
}
async function saveMiniMaxKey(): Promise<void> {
  const value = minimaxKey.value.trim()
  if (!value || verifyingMiniMaxKey.value) return
  minimaxKeyError.value = ''
  verifyingMiniMaxKey.value = true
  const result = await window.mqmz?.verifyMiniMaxKey(value)
  verifyingMiniMaxKey.value = false
  if (!result?.ok) {
    minimaxKeyError.value = result?.error ?? 'API Key 验证失败'
    return
  }
  emit('command', { type: 'minimax-config', apiKey: value, test: false })
  minimaxKey.value = ''
  editingMiniMaxKey.value = false
}
function toggleMiniMaxModels(): void {
  if (minimaxModelsOpen.value) {
    minimaxModelsOpen.value = false
    return
  }
  modelsOpen.value = false
  minimaxModelsOpen.value = true
}
function addVolcanoKey(): void {
  volcanoKey.value = ''
  editingVolcanoKey.value = true
}
function cancelVolcanoKey(): void {
  editingVolcanoKey.value = false
  volcanoKey.value = ''
}
function deleteVolcanoKey(): void {
  emit('command', { type: 'volcano-delete' })
}
function testSavedVolcanoKey(): void {
  if (!volcanoConfigured.value || volcanoTest.value.status === 'testing') return
  emit('command', { type: 'volcano-test' })
}
function testDraftVolcanoKey(): void {
  const value = volcanoKey.value.trim()
  if (!value || volcanoTest.value.status === 'testing') return
  emit('command', { type: 'volcano-test', apiKey: value })
  emit('command', { type: 'volcano-models', apiKey: value })
}
async function saveVolcanoKey(): Promise<void> {
  const value = volcanoKey.value.trim()
  if (!value || verifyingVolcanoKey.value) return
  volcanoKeyError.value = ''
  verifyingVolcanoKey.value = true
  const result = await window.mqmz?.verifyVolcanoKey(value)
  verifyingVolcanoKey.value = false
  if (!result?.ok) {
    volcanoKeyError.value = result?.error ?? 'API Key 验证失败'
    return
  }
  emit('command', { type: 'volcano-config', apiKey: value, test: false })
  volcanoKey.value = ''
  editingVolcanoKey.value = false
}
function toggleVolcanoModels(): void {
  if (volcanoModelsOpen.value) {
    volcanoModelsOpen.value = false
    return
  }
  modelsOpen.value = false
  minimaxModelsOpen.value = false
  volcanoModelsOpen.value = true
  emit('command', { type: 'volcano-models' })
}
watch(editingMiniMaxKey, (value) => {
  if (!value) minimaxModelsOpen.value = false
})
watch(minimaxConfigured, (value) => {
  if (!value) minimaxModelsOpen.value = false
})
watch(
  () => minimaxTest.value.status,
  (status) => {
    if (status === 'ok' && editingMiniMaxKey.value)
      minimaxVerifiedKey.value = minimaxKey.value.trim()
    if (status === 'error') minimaxVerifiedKey.value = ''
  },
)
watch(minimaxKey, (value) => {
  minimaxKeyError.value = ''
  if (editingMiniMaxKey.value && value.trim() !== minimaxVerifiedKey.value)
    minimaxModelsOpen.value = false
})
watch(
  minimaxModelsVisible,
  (visible) => {
    if (
      visible &&
      !minimaxModelCatalog.includes(
        minimaxModelPreview.value as (typeof minimaxModelCatalog)[number],
      )
    )
      minimaxModelPreview.value = minimaxModelCatalog[0]
  },
  { immediate: true },
)
watch(editingVolcanoKey, (value) => {
  if (!value) volcanoModelsOpen.value = false
})
watch(volcanoConfigured, (value) => {
  if (!value) volcanoModelsOpen.value = false
})
watch(
  () => volcanoTest.value.status,
  (status) => {
    if (status === 'ok' && editingVolcanoKey.value)
      volcanoVerifiedKey.value = volcanoKey.value.trim()
    if (status === 'error') volcanoVerifiedKey.value = ''
  },
)
watch(volcanoKey, (value) => {
  volcanoKeyError.value = ''
  if (
    editingVolcanoKey.value &&
    value.trim() !== volcanoVerifiedKey.value
  )
    volcanoModelsOpen.value = false
})
watch(
  supportedVolcanoModels,
  (models) => {
    if (!models.some((model) => model.id === volcanoModelPreview.value))
      volcanoModelPreview.value = models[0]?.id ?? ''
  },
  { immediate: true },
)
watch(
  () => props.state?.settingsPrompt?.at,
  async (at) => {
    if (!at) return
    const prompt = props.state?.settingsPrompt
    if (prompt?.provider !== 'volcano') return
    addVolcanoKey()
    await nextTick()
    volcanoRow.value?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    })
    volcanoInput.value?.focus()
  },
)
function toggleModels(): void {
  if (modelsOpen.value) {
    modelsOpen.value = false
    return
  }
  minimaxModelsOpen.value = false
  modelsOpen.value = true
  const draft = editingKey.value ? apiKey.value.trim() : ''
  emit('command', {
    type: 'ai-models',
    ...(draft ? { apiKey: draft } : {}),
  })
}
const quotaStatus = computed(() => {
  if (!settings.value.aiQuotaEnabled)
    return { label: '已关闭', tone: 'muted', title: '额度监控未开启。' }
  const state = aiQuota.value
  const items: Array<{ label: string; provider: AiQuotaProviderState }> = []
  if (state?.openai.configured)
    items.push({ label: 'OpenAI 额度', provider: state.openai })
  if (state?.deepseek.configured)
    items.push({ label: 'DeepSeek 余额', provider: state.deepseek })
  if (!items.length)
    return { label: '未配置', tone: 'muted', title: '尚未配置额度来源。' }
  const title = items
    .map(({ label, provider }) => {
      const updated = provider.updatedAt
        ? `更新于 ${formatQuotaClock(provider.updatedAt)}（${formatQuotaFreshness(provider.updatedAt)}）`
        : '尚未更新'
      const error = provider.error ? `\n读取失败：${provider.error}` : ''
      return `${label}：${updated}${error}`
    })
    .join('\n')
  if (state?.loading) return { label: '刷新中…', tone: 'muted', title }
  const failed = items.filter(
    ({ provider }) =>
      provider.status === 'stale' || provider.status === 'error',
  )
  if (failed.length === items.length)
    return { label: '刷新失败', tone: 'error', title }
  if (failed.length) return { label: '部分刷新失败', tone: 'error', title }
  const newest = Math.max(
    ...items.map(({ provider }) => provider.updatedAt ?? 0),
  )
  return {
    label: newest ? `${formatQuotaClock(newest)} 更新` : '尚未刷新',
    tone: 'ready',
    title,
  }
})
const aiTest = computed<AiTestState>(
  () => props.state?.ai.test ?? { status: 'idle' },
)
const aiTestLatencyClass = computed(() => {
  const latency = aiTest.value.latencyMs ?? 0
  if (latency <= 400) return 'is-fast'
  if (latency <= 1200) return 'is-medium'
  return 'is-slow'
})
const bellyCount = computed(() => props.state?.belly.length ?? 0)
const bellySize = computed(() => {
  const bytes = (props.state?.belly ?? []).reduce((sum, entry) => sum + entry.size, 0)
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${bytes ? Math.max(1, Math.round(bytes / 1024)) : 0} KB`
})
const shelfInvalidCount = computed(
  () => props.state?.shelfInvalidCount ?? 0,
)
const ffmpeg = computed(() => props.state?.engines.ffmpeg)
const libreOffice = computed(() => props.state?.engines.libreoffice)
const libreOfficeReady = computed(
  () => libreOffice.value?.status === 'ready',
)
const libreOfficeStatusLabel = computed(() => {
  if (libreOfficeReady.value) return '可用'
  if (libreOffice.value?.status === 'error') return '不可用'
  return '未选择'
})
const ffmpegStatus = computed(() => ffmpeg.value?.status ?? 'missing')
const ffmpegStatusLabel = computed(() => {
  switch (ffmpegStatus.value) {
    case 'downloading':
      return `下载中 ${ffmpeg.value?.progress ?? 0}%`
    case 'installed':
      return '可用'
    case 'error':
      return '安装失败'
    case 'unsupported':
      return '平台不支持'
    default:
      return '未安装'
  }
})
const ffmpegSource = computed(() => {
  if (ffmpeg.value?.origin === 'local') return '本地程序'
  return ffmpeg.value?.source ?? 'AgentDVR FFmpeg · LGPL v3'
})
function formatEngineSize(bytes: number): string {
  if (!bytes) return '—'
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}
function installFfmpeg(): void {
  emit('command', { type: 'engine-install', id: 'ffmpeg' })
}
function cancelFfmpeg(): void {
  emit('command', { type: 'engine-cancel', id: 'ffmpeg' })
}
function recheckFfmpeg(): void {
  emit('command', { type: 'engine-recheck', id: 'ffmpeg' })
}
function useLocalFfmpeg(): void {
  emit('command', { type: 'engine-use-local', id: 'ffmpeg' })
}
function useLocalLibreOffice(): void {
  emit('command', { type: 'engine-use-local', id: 'libreoffice' })
}
function installLibreOffice(): void {
  emit('command', { type: 'engine-install', id: 'libreoffice' })
}
function detectLibreOffice(): void {
  emit('command', { type: 'engine-detect', id: 'libreoffice' })
}
function removeEngine(id: 'ffmpeg' | 'libreoffice'): void {
  emit('command', { type: 'engine-remove', id })
}
function checkBuiltin(): void {
  emit('command', { type: 'engine-self-check' })
}
function builtinState(id: string) {
  return props.state?.engines.builtin?.[id]
}
function builtinStatus(id: string): string {
  if (!builtinState(id)) return '检查中'
  return builtinState(id)?.status === 'error' ? '组件损坏' : '可用'
}
function engineStatusClass(id: string): string {
  if (id === 'ffmpeg') return ffmpegStatus.value
  if (id === 'libreoffice')
    return libreOfficeReady.value ? 'installed' : 'idle'
  return 'idle'
}
function engineStatusText(id: string): string {
  if (id === 'ffmpeg') return ffmpegStatusLabel.value
  if (id === 'libreoffice') return libreOfficeStatusLabel.value
  return '未接入'
}
const clipboardUnpinnedCount = computed(
  () =>
    props.state?.clipboard.entries.filter((entry) => !entry.pinned).length ??
    0,
)
const shelfMaxOptions = [50, 100, 200, 500]
const themeOptions = themes.map((item) => ({
  value: item.id,
  label: item.label,
}))
const petScaleOptions = petScales.map((value) => ({
  value,
  label: `${value}×`,
}))
const shelfMaxControlOptions = shelfMaxOptions.map((value) => ({
  value,
  label: String(value),
}))
const aiQuotaRefreshOptions = [5, 15, 30, 60].map((value) => ({
  value,
  label: `${value} 分钟`,
}))


watch(configured, (value) => {
  if (!value) return
  editingKey.value = false
  apiKey.value = ''
})
watch(
  section,
  (value) => {
    if (value === 'data' || value === 'shelf')
      emit('command', { type: 'shelf-scan' })
  },
  { immediate: true },
)

function selectSection(section: SettingsSection): void {
  wheelEditor.value = null
  emit('command', { type: 'settings-section', section })
}
function update(patch: Partial<SettingsState>): void {
  emit('command', { type: 'settings-update', patch })
}
function updateDailyLimit(value: string): void {
  const limit = Number(value)
  if ((musicAiDailyLimits as readonly number[]).includes(limit))
    update({ musicAiDailyLimit: limit as MusicAiDailyLimit })
}
function updateHoverWheel(actions: string[]): void {
  update({ hoverWheelActions: actions as HoverAction[] })
}
function updateFileWheel(actions: string[]): void {
  update({ fileWheelActions: actions as DropAction[] })
}
function restoreHoverWheel(): void {
  updateHoverWheel([...hoverActions])
}
function restoreFileWheel(): void {
  updateFileWheel([...sliceActions])
}
function updateClipboardConfig(patch: Partial<ClipboardConfig>): void {
  emit('command', { type: 'clipboard-config', patch })
}
function toggle(
  key:
    | 'speechEnabled'
    | 'launchAtLogin'
    | 'statusBubbles'
    | 'musicBubbles'
    | 'musicAiEnabled'
    | 'shelfAutoScreenshots'
    | 'shelfClipboardImages'
    | 'shelfScreenshotBubble'
    | 'aiQuotaEnabled'
    | 'aiQuotaAlerts',
): void {
  if (key === 'musicAiEnabled' && !textModelConfigured.value) return
  if (key === 'aiQuotaAlerts' && !settings.value.aiQuotaEnabled) return
  update({ [key]: !settings.value[key] })
}
const shelfFolders = computed(() => props.state?.shelfFolders ?? [])
const dataDir = computed(() => props.state?.dataDir ?? '')
const shelfFolderLabel = computed(() => {
  const folders = shelfFolders.value
  if (!folders.length) return '读取中'
  return folders
    .map((folder) =>
      folder.exists ? folder.path : `${folder.path}（不存在）`,
    )
    .join(' · ')
})
const shelfFolderTitle = computed(() =>
  shelfFolders.value.map((folder) => folder.path).join('\n'),
)
function addKey(): void {
  apiKey.value = ''
  editingKey.value = true
}
function cancelKey(): void {
  editingKey.value = false
  apiKey.value = ''
}
function deleteKey(): void {
  emit('command', { type: 'ai-delete' })
}
function testSavedKey(): void {
  if (!configured.value || aiTest.value.status === 'testing') return
  emit('command', { type: 'ai-test' })
}
function testDraftKey(): void {
  const value = apiKey.value.trim()
  if (!value || aiTest.value.status === 'testing') return
  emit('command', { type: 'ai-test', apiKey: value })
}
function testAndPullModels(): void {
  const value = apiKey.value.trim()
  if (!value) return
  emit('command', { type: 'ai-test', apiKey: value })
  emit('command', { type: 'ai-models', apiKey: value })
}
async function saveAndTestKey(): Promise<void> {
  const value = apiKey.value.trim()
  if (!value || verifyingKey.value) return
  keyError.value = ''
  verifyingKey.value = true
  const result = await window.mqmz?.verifyAgentKey(value)
  verifyingKey.value = false
  if (!result?.ok) {
    keyError.value = result?.error ?? 'API Key 验证失败'
    return
  }
  emit('command', { type: 'ai-config', apiKey: value, test: false })
  apiKey.value = ''
  editingKey.value = false
}
function close(): void {
  emit('command', { type: 'settings-close' })
}
const editingVoiceShortcut = ref(false)
const voiceShortcutDraft = ref('')
const voiceShortcutMessage = ref('')
const voiceShortcutAvailable = ref(false)
const checkingVoiceShortcut = ref(false)
let voiceShortcutCheckSequence = 0
const savingVoiceShortcut = ref(false)
const shortcutInput = ref<HTMLInputElement | null>(null)
watch(editingVoiceShortcut, active => {
  if (!active) void window.mqmz?.setVoiceShortcutCapture(false)
})
watch(section, () => { editingVoiceShortcut.value = false })
async function editVoiceShortcut(): Promise<void> {
  editingVoiceShortcut.value = true
  await window.mqmz?.setVoiceShortcutCapture(true)
  voiceShortcutDraft.value = ''
  voiceShortcutMessage.value = ''
  voiceShortcutAvailable.value = false
  checkingVoiceShortcut.value = false
  voiceShortcutCheckSequence++
  await nextTick()
  shortcutInput.value?.focus()
}
async function checkVoiceShortcut(shortcut: string): Promise<void> {
  const sequence = ++voiceShortcutCheckSequence
  checkingVoiceShortcut.value = true
  voiceShortcutAvailable.value = false
  voiceShortcutMessage.value = ''
  try {
    const result = await window.mqmz?.checkVoiceShortcut(shortcut)
    if (sequence !== voiceShortcutCheckSequence || !editingVoiceShortcut.value) return
    if (!result?.ok) voiceShortcutMessage.value = result?.error ?? '快捷键检测失败。'
    else voiceShortcutAvailable.value = true
  } catch {
    if (sequence === voiceShortcutCheckSequence) voiceShortcutMessage.value = '快捷键检测失败。'
  } finally {
    if (sequence === voiceShortcutCheckSequence) checkingVoiceShortcut.value = false
  }
}
function captureVoiceShortcut(event: KeyboardEvent): void {
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') { cancelVoiceShortcut(); return }
  if (event.repeat || event.isComposing) return
  const shortcut = voiceShortcutFromEvent(event)
  if (shortcut) {
    voiceShortcutDraft.value = shortcut
    void checkVoiceShortcut(shortcut)
  } else {
    voiceShortcutCheckSequence++
    voiceShortcutAvailable.value = false
    checkingVoiceShortcut.value = false
    const held = [event.metaKey && 'Command', event.ctrlKey && 'Control', event.altKey && 'Alt', event.shiftKey && 'Shift'].filter(Boolean)
    const match = /^(?:Key([A-Z])|Digit([0-9])|(F(?:[1-9]|1[0-2])))$/.exec(event.code)
    voiceShortcutDraft.value = [...held, ...(match ? [match[1] || match[2] || match[3]] : [])].join('+')
    voiceShortcutMessage.value = !['Shift', 'Control', 'Alt', 'Meta'].includes(event.key) ? '请按住至少两个修饰键，再按字母、数字或 F1–F12。' : ''
  }
  void nextTick(() => {
    shortcutInput.value?.setSelectionRange(0, 0)
    if (shortcutInput.value) shortcutInput.value.scrollLeft = 0
  })
}
function cancelVoiceShortcut(): void {
  voiceShortcutCheckSequence++
  editingVoiceShortcut.value = false
  voiceShortcutAvailable.value = false
  checkingVoiceShortcut.value = false
  voiceShortcutMessage.value = ''
}
async function saveVoiceShortcut(shortcut = voiceShortcutDraft.value): Promise<void> {
  if (!shortcut || savingVoiceShortcut.value) return
  voiceShortcutMessage.value = ''
  savingVoiceShortcut.value = true
  try {
    const result = await window.mqmz?.setVoiceShortcut(shortcut)
    if (!result?.ok) { voiceShortcutMessage.value = result?.error ?? '快捷键保存失败。'; return }
    editingVoiceShortcut.value = false
  } catch {
    voiceShortcutMessage.value = '快捷键保存失败。'
  } finally { savingVoiceShortcut.value = false }
}
function onEscape(): void {
  if (editingVoiceShortcut.value) { cancelVoiceShortcut(); return }
  if (props.state?.petCreate.open) return
  if (wheelEditor.value) {
    wheelEditor.value = null
    return
  }
  close()
}
</script>

<template>
  <main class="settings-shell" @keydown.esc="onEscape">
    <section class="settings-surface" aria-label="设置">
      <PanelHeader
        title="设置"
        :platform="state?.runtime.platform"
        @minimize="
          emit('command', { type: 'panel-control', action: 'minimize' })
        "
        @close="emit('command', { type: 'panel-control', action: 'close' })"
      />

      <div class="settings-body">
        <nav class="settings-nav" aria-label="设置分类">
          <button
            v-for="item in nav"
            :key="item.id"
            type="button"
            :class="{ active: section === item.id }"
            :aria-current="section === item.id ? 'page' : undefined"
            @click="selectSection(item.id)"
          >
            <component
              :is="item.icon"
              :size="15"
              :stroke-width="2"
              aria-hidden="true"
              focusable="false"
            />
            <span>{{ item.label }}</span>
          </button>
        </nav>

        <div class="settings-content panel-scroll">
          <WheelConfigurator
            v-if="wheelEditor === 'hover'"
            title="悬停轮盘"
            :actions="settings.hoverWheelActions"
            :catalog="hoverActions"
            :labels="hoverActionLabels"
            :wheel-labels="hoverLabels"
            :defaults="hoverActions"
            :min="minWheelActions"
            :max="maxWheelActions"
            single-line
            :pet-image="activePetCover"
            @update="updateHoverWheel"
            @close="wheelEditor = null"
          />
          <WheelConfigurator
            v-else-if="wheelEditor === 'file'"
            title="文件轮盘"
            :actions="settings.fileWheelActions"
            :catalog="sliceActionCatalog"
            :labels="sliceLabels"
            :wheel-labels="sliceLabelColumns"
            :defaults="sliceActions"
            :min="minWheelActions"
            :max="maxWheelActions"
            single-line
            :pet-image="activePetCover"
            @update="updateFileWheel"
            @close="wheelEditor = null"
          />
          <template v-else-if="section === 'appearance'">
            <div class="settings-row">
              <span class="settings-label">主题</span>
              <SegmentedControl
                :model-value="settings.theme"
                :options="themeOptions"
                aria-label="主题"
                @update="value => update({ theme: value as ThemeId })"
              />
            </div>
            <div class="settings-row">
              <span class="settings-label">桌宠大小</span>
              <SegmentedControl
                :model-value="settings.scale"
                :options="petScaleOptions"
                aria-label="桌宠大小"
                @update="value => update({ scale: value as PetScale })"
              />
            </div>
            <div class="wheel-settings-grid">
              <section class="wheel-setting">
                <div class="wheel-setting-head">
                  <span class="settings-label">悬停轮盘</span>
                  <div class="wheel-setting-actions">
                    <button
                      type="button"
                      class="settings-button"
                      @click="restoreHoverWheel"
                    >
                      恢复默认
                    </button>
                    <button
                      type="button"
                      class="settings-button primary"
                      @click="wheelEditor = 'hover'"
                    >
                      配置
                    </button>
                  </div>
                </div>
                <WheelPreview
                  :scale="0.75"
                  :actions="settings.hoverWheelActions"
                  :labels="hoverLabels"
                  :label-size="11"
                  single-line
                  :pet-image="activePetCover"
                  aria-label="悬停轮盘预览"
                />
              </section>
              <section class="wheel-setting">
                <div class="wheel-setting-head">
                  <span class="settings-label">文件轮盘</span>
                  <div class="wheel-setting-actions">
                    <button
                      type="button"
                      class="settings-button"
                      @click="restoreFileWheel"
                    >
                      恢复默认
                    </button>
                    <button
                      type="button"
                      class="settings-button primary"
                      @click="wheelEditor = 'file'"
                    >
                      配置
                    </button>
                  </div>
                </div>
                <WheelPreview
                  :scale="0.75"
                  :actions="settings.fileWheelActions"
                  :labels="sliceLabelColumns"
                  :label-size="11"
                  single-line
                  :pet-image="activePetCover"
                  aria-label="文件轮盘预览"
                />
              </section>
            </div>

            <div class="settings-row">
              <span id="setting-launch" class="settings-label">开机启动</span>
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-launch"
                :aria-checked="settings.launchAtLogin"
                @click="toggle('launchAtLogin')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span id="setting-status-bubbles" class="settings-label">状态提示气泡</span>
                <span class="settings-info" tabindex="0" aria-label="显示桌宠的状态、操作反馈和新邮件提示；语音任务结果仍会显示。">
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip settings-tooltip-above" role="tooltip">显示桌宠的状态、操作反馈和新邮件提示；语音任务结果仍会显示。</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-status-bubbles"
                :aria-checked="settings.statusBubbles"
                @click="toggle('statusBubbles')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
          </template>

          <template v-else-if="section === 'data'">
            <div class="settings-row">
              <span class="settings-label">数据目录</span>
              <span class="settings-inline settings-path-inline">
                <MiddleEllipsis class="settings-path" :value="dataDir" />
                <button
                  type="button"
                  class="settings-button primary"
                  @click="emit('command', { type: 'settings-open-data' })"
                >
                  打开
                </button>
              </span>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span class="settings-label">应用数据</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="appDataDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    appDataDescription
                  }}</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-button danger"
                aria-label="删除应用数据"
                @click="emit('command', { type: 'settings-delete-data' })"
              >
                删除
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span class="settings-label">可清理缓存</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="cacheDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    cacheDescription
                  }}</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-button danger"
                @click="emit('command', { type: 'settings-clear-cache' })"
              >
                清理
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span class="settings-label">桌宠素材</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="petAssetsDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    petAssetsDescription
                  }}</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-button danger"
                @click="emit('command', { type: 'settings-clear-pets' })"
              >
                清理
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span class="settings-label">丢掉的文件</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="bellyDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    bellyDescription
                  }}</span>
                </span>
              </span>
              <span class="settings-inline">
                <span class="settings-value">{{ bellyCount }} 项 / {{ bellySize }}</span>
                <button
                  type="button"
                  class="settings-button danger"
                  @click="emit('command', { type: 'settings-clear-belly' })"
                >
                  清空
                </button>
              </span>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span id="setting-auto-backup" class="settings-label"
                  >自动备份</span
                >
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="autoBackupDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    autoBackupDescription
                  }}</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-auto-backup"
                :aria-checked="backup?.autoEnabled ?? true"
                :disabled="backup?.busy"
                @click="toggleAutoBackup"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span class="settings-label">手动备份</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="manualBackupDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    manualBackupDescription
                  }}</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-button primary"
                :disabled="backup?.busy"
                @click="emit('command', { type: 'settings-backup-export' })"
              >
                {{ backup?.busy ? '处理中…' : '导出' }}
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label-icon">
                <span class="settings-label">恢复</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="restoreDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    restoreDescription
                  }}</span>
                </span>
              </span>
              <button
                type="button"
                class="settings-button danger"
                :disabled="backup?.busy"
                @click="restoreOpen = !restoreOpen"
              >
                {{ restoreOpen ? '收起' : '导入' }}
              </button>
            </div>
            <template v-if="restoreOpen">
              <div
                v-for="item in backup?.snapshots ?? []"
                :key="item.id"
                class="settings-row"
              >
                <span class="settings-value"
                  >{{ backupTime(item.createdAt) }} ·
                  {{ backupSize(item.bytes) }}</span
                >
                <button
                  type="button"
                  class="settings-button danger"
                  :disabled="backup?.busy"
                  @click="restoreSnapshot(item.id)"
                >
                  恢复
                </button>
              </div>
              <div v-if="!backup?.snapshots?.length" class="settings-row">
                <span class="settings-value">暂无备份</span>
              </div>
              <div class="settings-row">
                <span class="settings-label">从文件</span>
                <button
                  type="button"
                  class="settings-button"
                  :disabled="backup?.busy"
                  @click="
                    emit('command', { type: 'settings-backup-restore' })
                  "
                >
                  选择 ZIP…
                </button>
              </div>
            </template>
            <p v-if="backup?.error" class="settings-error" role="alert">
              {{ backup.error }}
            </p>
          </template>

          <template v-else-if="section === 'profile'">
            <div class="pet-head">
              <button
                type="button"
                class="settings-button pet-create-button"
                @click="emit('command', { type: 'profile-create' })"
              >
                <Plus :size="15" :stroke-width="2" aria-hidden="true" />
                新建桌宠
              </button>
            </div>
            <div class="pet-grid">
              <div
                v-for="pet in petProfiles"
                :key="pet.id"
                class="pet-card"
                :class="{ 'is-active': pet.active }"
              >
                <button
                  type="button"
                  class="pet-select"
                  :aria-label="`切换到${pet.name}`"
                  :aria-current="pet.active ? 'true' : undefined"
                  :title="pet.name"
                  @click="!pet.active && emit('command', { type: 'pet-select', id: pet.id })"
                >
                  <span class="pet-cover">
                    <img :src="pet.cover" alt="" draggable="false" />
                  </span>
                </button>
                <PenLine
                  class="pet-edit"
                  :class="{ 'has-delete': !pet.builtin }"
                  :size="16"
                  :stroke-width="2"
                  role="button"
                  tabindex="0"
                  :aria-label="`编辑${pet.name}的桌宠档案`"
                  :title="pet.active ? '编辑档案' : '切换并编辑档案'"
                  @pointerdown="markPetEditPointer"
                  @click="emit('editPet', pet.id)"
                  @keydown.enter.prevent="emit('editPet', pet.id)"
                  @keydown.space.prevent="emit('editPet', pet.id)"
                />
                <Trash
                  v-if="!pet.builtin"
                  class="pet-delete"
                  :size="16"
                  :stroke-width="2"
                  role="button"
                  tabindex="0"
                  :aria-label="`删除${pet.name}的桌宠档案`"
                  title="删除桌宠"
                  @pointerdown="markPetEditPointer"
                  @click="emit('command', { type: 'pet-delete', id: pet.id })"
                  @keydown.enter.prevent="emit('command', { type: 'pet-delete', id: pet.id })"
                  @keydown.space.prevent="emit('command', { type: 'pet-delete', id: pet.id })"
                />
                <span class="pet-card-meta">
                  <span class="pet-card-name" :title="pet.name">{{ pet.name }}</span>
                  <span class="pet-card-days">{{ pet.note }}</span>
                </span>
              </div>
            </div>
          </template>

          <template v-else-if="section === 'clipboard'">
            <ClipboardSettings
              :config="clipboardConfig"
              :clear-count="clipboardUnpinnedCount"
              @update="updateClipboardConfig"
              @clear="emit('command', { type: 'clipboard-clear' })"
            />
          </template>

          <template v-else-if="section === 'shelf'">
            <div class="settings-row">
              <span id="setting-shelf-screenshots" class="settings-label"
                >截图自动放入置物架</span
              >
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-shelf-screenshots"
                :aria-checked="settings.shelfAutoScreenshots"
                @click="toggle('shelfAutoScreenshots')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span id="setting-shelf-clipboard" class="settings-label"
                >剪贴板图片自动放入置物架</span
              >
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-shelf-clipboard"
                :aria-checked="settings.shelfClipboardImages"
                @click="toggle('shelfClipboardImages')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span id="setting-shelf-bubble" class="settings-label"
                >入架气泡提示</span
              >
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-shelf-bubble"
                :aria-checked="settings.shelfScreenshotBubble"
                @click="toggle('shelfScreenshotBubble')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label">记录上限</span>
              <SegmentedControl
                :model-value="settings.shelfMaxRecords"
                :options="shelfMaxControlOptions"
                aria-label="置物架记录上限"
                @update="value => update({ shelfMaxRecords: value as number })"
              />
            </div>
            <div class="settings-row">
              <span class="settings-label">截图目录</span>
              <span class="settings-inline settings-path-inline">
                <MiddleEllipsis class="settings-path" :value="shelfFolderLabel" :title="shelfFolderTitle" />
                <button
                  type="button"
                  class="settings-button"
                  @click="emit('command', { type: 'shelf-choose-folder' })"
                >
                  选择
                </button>
              </span>
            </div>
            <div class="settings-row">
              <span class="settings-label">失效置物架记录</span>
              <span class="settings-inline">
                <span class="settings-value">{{ shelfInvalidCount }} 项</span>
                <button
                  type="button"
                  class="settings-button danger"
                  :disabled="shelfInvalidCount === 0"
                  @click="emit('command', { type: 'shelf-clear-invalid' })"
                >
                  清理
                </button>
              </span>
            </div>
          </template>

          <template v-else-if="section === 'conversion'">
            <div class="engine-section-head">
              <h3 class="settings-group-title">内置引擎</h3>
              <button
                type="button"
                class="settings-button engine-check"
                @click="checkBuiltin"
              >
                重新检查
              </button>
            </div>
            <div class="engine-cards">
              <article
                v-for="engine in builtinEngines"
                :key="engine.id"
                class="engine-card builtin"
              >
                <div class="engine-card-head">
                  <span class="engine-card-title">
                    {{ engine.name }}
                    <span class="engine-version">v{{ engine.version }}</span>
                    <span class="engine-role">{{ engine.role }}</span>
                  </span>
                  <span
                    class="engine-status"
                    :class="
                      builtinState(engine.id)?.status === 'error'
                        ? 'error'
                        : 'installed'
                    "
                  >
                    {{ builtinStatus(engine.id) }}
                  </span>
                </div>
                <p class="engine-card-line">支持 {{ engine.formats }}</p>
                <p
                  v-if="builtinState(engine.id)?.error"
                  class="engine-error"
                  role="alert"
                >
                  {{ builtinState(engine.id)?.error }}
                </p>
              </article>
            </div>
            <h3 class="settings-group-title spaced settings-section-divider">可选引擎</h3>
            <div class="engine-cards">
              <article
                v-for="engine in optionalEngines"
                :key="engine.id"
                class="engine-card"
                :class="engineStatusClass(engine.id)"
              >
                <div class="engine-card-head">
                  <span class="engine-card-title">
                    {{ engine.name }}
                    <span
                      v-if="engine.id === 'ffmpeg'"
                      class="engine-version"
                      >v{{ ffmpeg?.version ?? '6.0' }}</span
                    >
                    <span class="engine-role">{{ engine.role }}</span>
                  </span>
                  <span
                    class="engine-status"
                    :class="engineStatusClass(engine.id)"
                  >
                    {{ engineStatusText(engine.id) }}
                  </span>
                </div>
                <p class="engine-card-desc">{{ engine.description }}</p>
                <p class="engine-card-line">支持 {{ engine.formats }}</p>
                <p class="engine-card-line">
                  <template v-if="engine.id === 'ffmpeg'">
                    来源 {{ ffmpegSource }} · 下载
                    {{ formatEngineSize(ffmpeg?.downloadBytes ?? 0) }} · 占用
                    {{ formatEngineSize(ffmpeg?.installedBytes ?? 0) }}
                  </template>
                  <template v-else-if="engine.id === 'libreoffice'">
                    {{
                      libreOfficeReady
                        ? `来源 本地程序${libreOffice?.version ? ` · v${libreOffice.version}` : ''}`
                        : '需要本机安装 LibreOffice'
                    }}
                  </template>

                </p>
                <div class="engine-card-footer">
                  <div
                    v-if="
                      engine.id === 'ffmpeg' && ffmpegStatus === 'downloading'
                    "
                    class="engine-progress"
                  >
                    <span :style="{ width: `${ffmpeg?.progress ?? 0}%` }" />
                  </div>
                  <template v-if="engine.id === 'ffmpeg'">
                    <button
                      v-if="ffmpegStatus === 'missing'"
                      type="button"
                      class="settings-button primary"
                      @click="installFfmpeg"
                    >
                      安装
                    </button>
                    <button
                      v-else-if="ffmpegStatus === 'error'"
                      type="button"
                      class="settings-button primary"
                      @click="installFfmpeg"
                    >
                      重试
                    </button>
                    <button
                      v-else-if="ffmpegStatus === 'downloading'"
                      type="button"
                      class="settings-button"
                      disabled
                    >
                      安装中
                    </button>
                    <template v-else-if="ffmpegStatus === 'installed'">
                      <button
                        type="button"
                        class="settings-button"
                        @click="recheckFfmpeg"
                      >
                        重新检查
                      </button>
                      <button
                        type="button"
                        class="settings-button danger"
                        title="删除应用内 FFmpeg 与临时文件"
                        @click="removeEngine('ffmpeg')"
                      >
                        卸载
                      </button>
                    </template>
                    <button
                      v-if="ffmpegStatus === 'downloading'"
                      type="button"
                      class="settings-button"
                      @click="cancelFfmpeg"
                    >
                      取消
                    </button>
                    <button
                      v-if="ffmpegStatus !== 'downloading'"
                      type="button"
                      class="settings-button"
                      @click="useLocalFfmpeg"
                    >
                      使用本地程序…
                    </button>
                  </template>
                  <template v-else-if="engine.id === 'libreoffice'">
                    <button
                      v-if="!libreOfficeReady"
                      type="button"
                      class="settings-button primary"
                      @click="installLibreOffice"
                    >
                      安装
                    </button>
                    <button
                      v-else
                      type="button"
                      class="settings-button danger"
                      @click="removeEngine('libreoffice')"
                    >
                      卸载
                    </button>
                    <button
                      type="button"
                      class="settings-button"
                      @click="useLocalLibreOffice"
                    >
                      使用本地程序…
                    </button>
                    <button
                      type="button"
                      class="settings-button"
                      @click="detectLibreOffice"
                    >
                      自动检测
                    </button>
                  </template>

                </div>
                <p
                  v-if="engine.id === 'libreoffice' && libreOffice?.error"
                  class="engine-error"
                  role="alert"
                >
                  {{ libreOffice.error }}
                </p>

              </article>
            </div>
            <div class="settings-group-head settings-section-divider">
              <h3 class="settings-group-title">第三方许可</h3>
              <button
                type="button"
                class="settings-button primary"
                @click="emit('command', { type: 'settings-open-licenses' })"
              >
                查看
              </button>
            </div>
          </template>

          <template v-else-if="section === 'speech'">
            <div class="settings-row">
              <span id="setting-speech-enabled" class="settings-label">语音识别</span>
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-speech-enabled"
                :aria-checked="settings.speechEnabled"
                @click="toggle('speechEnabled')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row voice-shortcut-row">
              <span class="settings-label-icon voice-shortcut-label">
                <span id="voice-shortcut-label" class="settings-label">快捷键</span>
                <span class="settings-info" tabindex="0" aria-label="按下快捷键开始录音，再次按下结束；说话停顿后也会自动结束。">
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">按下快捷键开始录音，再次按下结束；说话停顿后也会自动结束。</span>
                </span>
                <span v-if="voiceShortcutMessage" class="voice-shortcut-error" role="alert" :title="voiceShortcutMessage">{{ voiceShortcutMessage.includes('不可用') ? '快捷键不可用' : voiceShortcutMessage.includes('至少两个') ? '组合键无效' : voiceShortcutMessage.includes('检测失败') ? '检测失败' : '保存失败' }}</span>
                <span v-else-if="editingVoiceShortcut && voiceShortcutAvailable" class="voice-shortcut-available" role="status">快捷键可用</span>
                <span v-else-if="editingVoiceShortcut && checkingVoiceShortcut" class="settings-value" role="status">检测中</span>
              </span>
              <span v-if="!editingVoiceShortcut" class="settings-inline voice-shortcut-actions">
                <span class="settings-value" :title="state?.speech?.shortcutRegistered === false ? '快捷键未能注册，可能已被其他应用或系统占用' : undefined">{{ displayVoiceShortcut(settings.speechShortcut, state?.runtime.platform ?? '') }}{{ state?.speech?.shortcutRegistered === false ? '（注册失败）' : '' }}</span>
                <button type="button" class="settings-button" :disabled="savingVoiceShortcut" @click="saveVoiceShortcut(defaultVoiceShortcut)">重置</button>
                <button type="button" class="settings-button" :disabled="savingVoiceShortcut" @click="editVoiceShortcut">自定义</button>
              </span>
              <span v-else class="settings-inline voice-shortcut-actions">
                <input id="voice-shortcut-input" ref="shortcutInput" class="settings-inline-input voice-shortcut-input" aria-label="按下快捷键" readonly :value="voiceShortcutDraft ? compactVoiceShortcut(voiceShortcutDraft, state?.runtime.platform ?? '') : ''" :title="voiceShortcutDraft ? displayVoiceShortcut(voiceShortcutDraft, state?.runtime.platform ?? '') : ''" placeholder="按住组合键" @keydown="captureVoiceShortcut" />
                <button type="button" class="settings-button" :disabled="savingVoiceShortcut" @click="cancelVoiceShortcut">取消</button>
                <button type="button" class="settings-button primary" :disabled="!voiceShortcutAvailable || checkingVoiceShortcut || savingVoiceShortcut" @click="saveVoiceShortcut()">保存</button>
              </span>
            </div>
            <div class="settings-group-head voice-models-head">
              <h3 class="settings-group-title">可用模型</h3>
              <button type="button" class="settings-button" :disabled="state?.speech?.phase !== 'idle'" @click="setupSpeechModel('local')">使用本地模型…</button>
            </div>
            <p v-if="localSpeechError" class="engine-error" role="alert">{{ localSpeechError }}</p>
            <div class="engine-cards">
              <article v-for="model in state?.speech?.localModels ?? []" :key="`local-${model.id}`" class="engine-card" :class="{ installed: model.status === 'ready' && state?.speech?.source === 'local' && state?.speech?.selectedModel === model.id }">
                <div class="engine-card-head">
                  <span class="engine-card-title">whisper.cpp {{ model.id }}（本地）</span>
                  <span class="engine-status" :class="{ installed: model.status === 'ready' }">{{ model.status !== 'ready' ? '不可用' : state?.speech?.source === 'local' && state?.speech?.selectedModel === model.id ? '正在使用' : '可用' }}</span>
                </div>
                <div class="engine-card-footer">
                  <button type="button" class="settings-button" :disabled="model.status !== 'ready' || (state?.speech?.source === 'local' && state?.speech?.selectedModel === model.id) || state?.speech?.phase !== 'idle'" @click="setupSpeechModel('apply-local', model.id)">应用</button>
                </div>
              </article>
              <article v-for="model in speechModels" :key="model.id" class="engine-card" :class="{ installed: speechModelState(model.id)?.status === 'ready' && state?.speech?.source !== 'local' && state?.speech?.selectedModel === model.id }">
                <div class="engine-card-head">
                  <span class="engine-card-title">
                    whisper.cpp {{ model.id }}
                  </span>
                  <span class="engine-status" :class="{ installed: speechModelState(model.id)?.status === 'ready', error: speechModelState(model.id)?.status === 'error' }">{{ speechModelLabel(model.id) }}</span>
                </div>
                <p class="engine-card-desc">{{ model.description }}</p>
                <p class="engine-card-line">模型大小 {{ model.size }}</p>
                <div v-if="speechModelState(model.id)?.status === 'downloading'" class="speech-download">
                  <div class="speech-download-percentage" aria-hidden="true">{{ speechModelState(model.id)?.progress ?? 0 }}%</div>
                  <div class="engine-progress" role="progressbar" :aria-label="`${model.id} 下载进度`" :aria-valuenow="speechModelState(model.id)?.progress ?? 0" aria-valuemin="0" aria-valuemax="100">
                    <span :style="{ width: `${speechModelState(model.id)?.progress ?? 0}%` }" />
                  </div>
                </div>
                <div class="engine-card-footer">
                  <button v-if="speechModelState(model.id)?.status === 'ready'" type="button" class="settings-button danger" :disabled="state?.speech?.phase !== 'idle'" @click="setupSpeechModel('remove', model.id)">卸载</button>
                  <button v-else-if="speechModelState(model.id)?.status === 'downloading'" type="button" class="settings-button danger" @click="setupSpeechModel('cancel', model.id)">取消</button>
                  <button v-else-if="speechModelState(model.id)?.status !== 'downloading'" type="button" class="settings-button primary" :disabled="speechModelState(model.id)?.status === 'checking'" @click="setupSpeechModel('download', model.id)">下载</button>
                  <button type="button" class="settings-button" :disabled="state?.speech?.phase !== 'idle' || ['downloading', 'checking'].includes(speechModelState(model.id)?.status ?? '')" @click="setupSpeechModel('check', model.id)">自动检测</button>
                  <button type="button" class="settings-button" :disabled="speechModelState(model.id)?.status !== 'ready' || (state?.speech?.source !== 'local' && state?.speech?.selectedModel === model.id) || state?.speech?.phase !== 'idle'" @click="setupSpeechModel('apply', model.id)">应用</button>
                </div>
                <p v-if="speechActionErrors[model.id] || speechModelState(model.id)?.error" class="engine-error" role="alert">{{ speechActionErrors[model.id] || speechModelState(model.id)?.error }}</p>
              </article>
            </div>
            <div class="settings-group-head settings-section-divider">
              <h3 class="settings-group-title">第三方许可</h3>
              <button
                type="button"
                class="settings-button primary"
                @click="emit('command', { type: 'settings-open-licenses' })"
              >
                查看
              </button>
            </div>
          </template>

          <template v-else-if="section === 'mail'">
            <MailSettings
              :mail="state?.mail"
              @command="emit('command', $event)"
            />
          </template>

          <template v-else-if="section === 'music'">
            <h3 class="settings-group-title">控制栏样式</h3>
            <div class="bar-styles" role="radiogroup" aria-label="控制栏样式">
              <button
                v-for="style in musicBarStyles"
                :key="style"
                type="button"
                class="bar-style"
                :class="{ active: settings.musicBarStyle === style }"
                role="radio"
                :aria-checked="settings.musicBarStyle === style"
                @click="update({ musicBarStyle: style })"
              >
                <MusicBarPreview :variant="style" />
                <span class="bar-style-name">{{
                  musicBarStyleLabels[style]
                }}</span>
              </button>
            </div>
            <div class="settings-rows">
              <div class="settings-row">
                <span id="setting-music-bubbles" class="settings-label"
                  >音乐互动气泡</span
                >
                <button
                  type="button"
                  class="settings-switch"
                  role="switch"
                  aria-labelledby="setting-music-bubbles"
                  :aria-checked="settings.musicBubbles"
                  @click="toggle('musicBubbles')"
                >
                  <span class="settings-switch-thumb" />
                </button>
              </div>
              <div class="settings-row">
                <span class="settings-label-icon">
                  <span id="setting-music-ai" class="settings-label"
                    >AI 智能互动</span
                  >
                  <span
                    class="settings-info"
                    tabindex="0"
                    :aria-label="musicAiDescription"
                  >
                    <Info :size="14" :stroke-width="2" aria-hidden="true" />
                    <span class="settings-tooltip" role="tooltip">{{
                      musicAiDescription
                    }}</span>
                  </span>
                </span>
                <button
                  type="button"
                  class="settings-switch"
                  role="switch"
                  aria-labelledby="setting-music-ai"
                  :aria-checked="textModelConfigured && settings.musicAiEnabled"
                  :aria-disabled="!textModelConfigured"
                  @click="toggle('musicAiEnabled')"
                >
                  <span class="settings-switch-thumb" />
                </button>
              </div>
              <div class="settings-row">
                <span class="settings-label">AI 互动缓存</span>
                <span class="settings-inline">
                  <span class="settings-value">{{ musicAiCacheLabel }}</span>
                  <button
                    type="button"
                    class="settings-button danger"
                    :disabled="!musicAiCache?.count"
                    @click="emit('command', { type: 'music-ai-clear' })"
                  >
                    清除
                  </button>
                </span>
              </div>
              <div class="settings-row settings-row-last">
                <span class="settings-label">今日 AI 生成</span>
                <span class="settings-inline">
                  <span class="settings-value"
                    >{{ musicAiCache?.today ?? 0 }} 首 /</span
                  >
                  <SelectField
                    :model-value="settings.musicAiDailyLimit"
                    aria-label="每日 AI 生成上限"
                    @update:model-value="updateDailyLimit"
                  >
                    <option
                      v-for="limit in musicAiDailyLimits"
                      :key="limit"
                      :value="limit"
                    >
                      {{ limit }} 首
                    </option>
                  </SelectField>
                </span>
              </div>
            </div>
          </template>

          <template v-else-if="section === 'ai'">
            <div
              class="settings-row"
              :class="{
                'settings-row-connected': editingKey || modelsOpen,
                'settings-row-editing': editingKey,
              }"
            >
              <span class="settings-label settings-provider-label">DeepSeek</span>
              <template v-if="editingKey">
                <div class="settings-key-fields">
                  <input
                    v-model="apiKey"
                    class="settings-inline-input settings-key-input"
                    type="password"
                    autocomplete="off"
                    aria-label="DeepSeek API Key"
                    :placeholder="configured ? '替换 API Key' : 'API Key'"
                    @input="keyError = ''"
                    @keydown.enter="saveAndTestKey"
                  />
                  <SelectField
                    :model-value="modelPreview"
                    aria-label="可用模型"
                    title="测试后显示当前 Key 可用模型"
                    wide
                    @update:model-value="value => (modelPreview = value)"
                  >
                    <option value="" disabled>模型列表</option>
                    <option
                      v-for="model in aiModels"
                      :key="model"
                      :value="model"
                    >
                      {{ model }}
                    </option>
                  </SelectField>
                </div>
                <button
                  type="button"
                  class="settings-button"
                  :disabled="!apiKey.trim() || aiTest.status === 'testing'"
                  @click="testAndPullModels"
                >
                  测试
                </button>
              </template>
              <span v-else class="settings-inline">
                <span
                  v-if="configured && aiTest.status === 'testing'"
                  class="ai-latency"
                  >测试中…</span
                >
                <span
                  v-else-if="configured && aiTest.status === 'ok'"
                  class="ai-latency"
                  :class="aiTestLatencyClass"
                  >{{ aiTest.latencyMs }} ms</span
                >
                <span
                  v-else-if="configured && aiTest.status === 'error'"
                  class="ai-latency is-slow"
                  :title="tooltipText(aiTest.error)"
                  >测试失败</span
                >
                <button
                  v-if="configured"
                  type="button"
                  class="settings-button"
                  :disabled="aiTest.status === 'testing'"
                  @click="testSavedKey"
                >
                  延迟测试
                </button>
                <button
                  v-if="configured"
                  type="button"
                  class="settings-button"
                  @click="toggleModels"
                >
                  模型列表
                </button>
                <button
                  v-if="configured"
                  type="button"
                  class="settings-button danger"
                  @click="deleteKey"
                >
                  删除
                </button>
                <button
                  v-if="!configured"
                  type="button"
                  class="settings-button primary"
                  @click="addKey"
                >
                  添加
                </button>
              </span>
            </div>
            <div v-if="editingKey" class="settings-field settings-field-end">
              <button
                type="button"
                class="settings-key-link"
                @click="openProviderKeys('deepseek')"
              >
                <span>获取 API Key</span>
                <ExternalLink
                  :size="13"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </button>
              <span v-if="keyError" class="settings-key-error" :title="tooltipText(keyError)">{{
                keyError
              }}</span>
              <span
                v-if="aiTest.status === 'testing'"
                class="ai-latency"
                >测试中…</span
              >
              <span
                v-else-if="aiTest.status === 'ok'"
                class="ai-latency"
                :class="aiTestLatencyClass"
                >{{ aiTest.latencyMs }} ms</span
              >
              <span
                v-else-if="aiTest.status === 'error'"
                class="ai-latency is-slow"
                :title="tooltipText(aiTest.error)"
                >测试失败</span
              >
              <button
                type="button"
                class="settings-button"
                @click="cancelKey"
              >
                取消
              </button>
              <button
                type="button"
                class="settings-button primary"
                :disabled="!apiKey.trim() || verifyingKey"
                @click="saveAndTestKey"
              >
                添加
              </button>
            </div>
            <div
              v-if="
                !editingKey &&
                modelsOpen &&
                (aiModels.length || aiModelsError)
              "
              class="settings-model-list"
            >
              <SelectField
                v-if="aiModels.length"
                :model-value="modelPreview"
                aria-label="可用模型"
                title="仅查看，不会切换当前模型"
                min-width="220px"
                @update:model-value="value => (modelPreview = value)"
              >
                <option
                  v-for="model in aiModels"
                  :key="model"
                  :value="model"
                >
                  {{ model }}
                </option>
              </SelectField>
              <p v-else class="settings-error">{{ aiModelsError }}</p>
            </div>
            <div
              class="settings-row"
              :class="{
                'settings-row-connected':
                  editingMiniMaxKey || minimaxModelsOpen,
                'settings-row-editing': editingMiniMaxKey,
              }"
            >
              <span class="settings-label settings-provider-label">MiniMax</span>
              <template v-if="editingMiniMaxKey">
                <div class="settings-key-fields">
                  <input
                    v-model="minimaxKey"
                    class="settings-inline-input settings-key-input"
                    type="password"
                    autocomplete="off"
                    aria-label="MiniMax API Key"
                    :placeholder="
                      minimaxConfigured ? '替换 API Key' : 'API Key'
                    "
                    @input="minimaxKeyError = ''"
                    @keydown.enter="saveMiniMaxKey"
                  />
                  <SelectField
                    :model-value="
                      minimaxModelsVisible
                        ? minimaxModelPreview ||
                          minimaxModelCatalog[0]
                        : ''
                    "
                    aria-label="MiniMax 可用模型"
                    title="测试后显示当前 Key 可用模型"
                    wide
                    @update:model-value="
                      value => (minimaxModelPreview = value)
                    "
                  >
                    <option value="" disabled>模型列表</option>
                    <template v-if="minimaxModelsVisible">
                      <option
                        v-for="model in minimaxModelCatalog"
                        :key="model"
                        :value="model"
                      >
                        {{ model }}
                      </option>
                    </template>
                  </SelectField>
                </div>
                <button
                  type="button"
                  class="settings-button"
                  :disabled="
                    !minimaxKey.trim() || minimaxTest.status === 'testing'
                  "
                  @click="testAndPullMiniMaxModels"
                >
                  测试
                </button>
              </template>
              <span v-else class="settings-inline">
                <span
                  v-if="minimaxTest.status === 'testing'"
                  class="ai-latency"
                  >测试中…</span
                >
                <span
                  v-else-if="minimaxTest.status === 'ok'"
                  class="ai-latency"
                  :class="minimaxLatencyClass"
                  >{{ minimaxTest.latencyMs }} ms</span
                >
                <span
                  v-else-if="minimaxTest.status === 'error'"
                  class="ai-latency is-slow"
                  :title="tooltipText(minimaxTest.error)"
                  >测试失败</span
                >
                <button
                  v-if="minimaxConfigured"
                  type="button"
                  class="settings-button"
                  :disabled="minimaxTest.status === 'testing'"
                  @click="testSavedMiniMaxKey"
                >
                  延迟测试
                </button>
                <button
                  v-if="minimaxConfigured"
                  type="button"
                  class="settings-button"
                  @click="toggleMiniMaxModels"
                >
                  模型列表
                </button>
                <button
                  v-if="minimaxConfigured"
                  type="button"
                  class="settings-button danger"
                  @click="deleteMiniMaxKey"
                >
                  删除
                </button>
                <button
                  v-if="!minimaxConfigured"
                  type="button"
                  class="settings-button primary"
                  @click="addMiniMaxKey"
                >
                  添加
                </button>
              </span>
            </div>
            <div
              v-if="editingMiniMaxKey"
              class="settings-field settings-field-end"
            >
              <button
                type="button"
                class="settings-key-link"
                @click="openProviderKeys('minimax')"
              >
                <span>获取 API Key</span>
                <ExternalLink
                  :size="13"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </button>
              <span
                v-if="minimaxKeyError"
                class="settings-key-error"
                :title="tooltipText(minimaxKeyError)"
                >{{ minimaxKeyError }}</span
              >
              <span
                v-if="minimaxTest.status === 'testing'"
                class="ai-latency"
                >测试中…</span
              >
              <span
                v-else-if="minimaxTest.status === 'ok'"
                class="ai-latency"
                :class="minimaxLatencyClass"
                >{{ minimaxTest.latencyMs }} ms</span
              >
              <span
                v-else-if="minimaxTest.status === 'error'"
                class="ai-latency is-slow"
                :title="tooltipText(minimaxTest.error)"
                >测试失败</span
              >
              <button
                type="button"
                class="settings-button"
                @click="cancelMiniMaxKey"
              >
                取消
              </button>
              <button
                type="button"
                class="settings-button primary"
                :disabled="!minimaxKey.trim() || verifyingMiniMaxKey"
                @click="saveMiniMaxKey"
              >
                添加
              </button>
            </div>
            <div
              v-if="
                !editingMiniMaxKey &&
                minimaxModelsOpen &&
                minimaxModelsVisible
              "
              class="settings-model-list"
            >
              <SelectField
                :model-value="
                  minimaxModelPreview || minimaxModelCatalog[0]
                "
                aria-label="MiniMax 可用模型"
                title="仅查看，不会切换当前模型"
                min-width="240px"
                @update:model-value="
                  value => (minimaxModelPreview = value)
                "
              >
                <option
                  v-for="model in minimaxModelCatalog"
                  :key="model"
                  :value="model"
                >
                  {{ model }}
                </option>
              </SelectField>
            </div>
            <div
              ref="volcanoRow"
              class="settings-row"
              :class="{
                'settings-row-connected':
                  editingVolcanoKey || volcanoModelsOpen,
                'settings-row-editing': editingVolcanoKey,
              }"
            >
              <span class="settings-label settings-provider-label"
                >火山方舟</span
              >
              <template v-if="editingVolcanoKey">
                <div class="settings-key-fields">
                  <input
                    ref="volcanoInput"
                    v-model="volcanoKey"
                    class="settings-inline-input settings-key-input"
                    type="password"
                    autocomplete="off"
                    aria-label="火山方舟 API Key"
                    :placeholder="
                      volcanoConfigured ? '替换 API Key' : 'API Key'
                    "
                    @input="volcanoKeyError = ''"
                    @keydown.enter="saveVolcanoKey"
                  />
                  <SelectField
                    :model-value="
                      volcanoModelsVisible
                        ? volcanoModelPreview || supportedVolcanoModels[0]?.id || ''
                        : ''
                    "
                    aria-label="火山方舟可用模型"
                    title="测试后显示当前 Key 可用模型"
                    wide
                    @update:model-value="
                      value => (volcanoModelPreview = value)
                    "
                  >
                    <option value="" disabled>模型列表</option>
                    <template v-if="volcanoModelsVisible">
                      <option
                        v-for="model in supportedVolcanoModels"
                        :key="model.id"
                        :value="model.id"
                      >
                        {{ model.label }}
                      </option>
                    </template>
                  </SelectField>
                </div>
                <button
                  type="button"
                  class="settings-button"
                  :disabled="
                    !volcanoKey.trim() || volcanoTest.status === 'testing'
                  "
                  @click="testDraftVolcanoKey"
                >
                  测试
                </button>
              </template>
              <span v-else class="settings-inline">
                <span
                  v-if="volcanoTest.status === 'testing'"
                  class="ai-latency"
                  >测试中…</span
                >
                <span
                  v-else-if="volcanoTest.status === 'error'"
                  class="ai-latency is-slow"
                  :title="tooltipText(volcanoTest.error)"
                  >测试失败</span
                >
                <span
                  v-else-if="volcanoSeedreamWarning"
                  class="ai-latency is-warning"
                  title="在火山方舟控制台开通 Doubao Seedream 5.5 后重试。"
                  >未开通 Seedream 5.5</span
                >
                <span
                  v-else-if="volcanoTest.status === 'ok'"
                  class="ai-latency"
                  :class="volcanoLatencyClass"
                  >{{ volcanoTest.latencyMs }} ms</span
                >
                <button
                  v-if="volcanoConfigured"
                  type="button"
                  class="settings-button"
                  :disabled="volcanoTest.status === 'testing'"
                  @click="testSavedVolcanoKey"
                >
                  延迟测试
                </button>
                <button
                  v-if="volcanoConfigured"
                  type="button"
                  class="settings-button"
                  @click="toggleVolcanoModels"
                >
                  模型列表
                </button>
                <button
                  v-if="volcanoConfigured"
                  type="button"
                  class="settings-button danger"
                  @click="deleteVolcanoKey"
                >
                  删除
                </button>
                <button
                  v-if="!volcanoConfigured"
                  type="button"
                  class="settings-button primary"
                  @click="addVolcanoKey"
                >
                  添加
                </button>
              </span>
            </div>
            <div
              v-if="editingVolcanoKey"
              class="settings-field settings-field-end"
            >
              <span class="settings-key-links">
                <button
                  type="button"
                  class="settings-key-link"
                  @click="openProviderKeys('volcano')"
                >
                  <span>获取 API Key</span>
                  <ExternalLink
                    :size="13"
                    :stroke-width="2"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  class="settings-key-link"
                  @click="openVolcanoModels"
                >
                  <span>开通大模型</span>
                  <ExternalLink
                    :size="13"
                    :stroke-width="2"
                    aria-hidden="true"
                  />
                </button>
              </span>
              <span
                v-if="volcanoKeyError"
                class="settings-key-error"
                :title="tooltipText(volcanoKeyError)"
                >{{ volcanoKeyError }}</span
              >
              <span
                v-if="volcanoTest.status === 'testing'"
                class="ai-latency"
                >测试中…</span
              >
              <span
                v-else-if="volcanoTest.status === 'error'"
                class="ai-latency is-slow"
                :title="tooltipText(volcanoTest.error)"
                >测试失败</span
              >
              <span
                v-else-if="volcanoSeedreamWarning"
                class="ai-latency is-warning"
                title="在火山方舟控制台开通 Doubao Seedream 5.5 后重试。"
                >未开通 Seedream 5.5</span
              >
              <span
                v-else-if="volcanoTest.status === 'ok'"
                class="ai-latency"
                :class="volcanoLatencyClass"
                >{{ volcanoTest.latencyMs }} ms</span
              >
              <button
                type="button"
                class="settings-button"
                @click="cancelVolcanoKey"
              >
                取消
              </button>
              <button
                type="button"
                class="settings-button primary"
                :disabled="!volcanoKey.trim() || verifyingVolcanoKey"
                @click="saveVolcanoKey"
              >
                添加
              </button>
            </div>
            <div
              v-if="
                !editingVolcanoKey &&
                volcanoModelsOpen &&
                volcanoModelsVisible
              "
              class="settings-model-list"
            >
              <SelectField
                v-if="supportedVolcanoModels.length"
                :model-value="
                  volcanoModelPreview || supportedVolcanoModels[0]?.id
                "
                aria-label="火山方舟可用模型"
                title="仅查看，不会切换当前模型"
                min-width="240px"
                @update:model-value="
                  value => (volcanoModelPreview = value)
                "
              >
                <option
                  v-for="model in supportedVolcanoModels"
                  :key="model.id"
                  :value="model.id"
                >
                  {{ model.label }}
                </option>
              </SelectField>
              <p v-else class="settings-error">
                {{ volcanoModelsError || '暂无可用模型。' }}
              </p>
            </div>
            <div class="settings-row settings-default-model-row">
              <span class="settings-label-icon">
                <span class="settings-label">默认推理模型</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="chatModelDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    chatModelDescription
                  }}</span>
                </span>
              </span>
              <SelectField
                :model-value="settings.agentDefaultChatModel"
                aria-label="默认推理模型"
                @update:model-value="
                  value =>
                    update({
                      agentDefaultChatModel: value as AgentModelId | '',
                    })
                "
              >
                <option value="">未设置</option>
                <optgroup
                  v-for="group in textModelGroups"
                  :key="group.provider"
                  :label="group.label"
                >
                  <option
                    v-for="model in group.models"
                    :key="model.id"
                    :value="model.id"
                    :disabled="model.provider === 'volcano' && volcanoModels.length > 0 && !volcanoModelListed(model, volcanoModels)"
                    :title="model.provider === 'volcano' && volcanoModels.length > 0 && !volcanoModelListed(model, volcanoModels) ? '当前 API Key 无法使用该模型' : undefined"
                  >
                    {{ model.label }}
                  </option>
                </optgroup>
              </SelectField>
            </div>
            <div class="settings-row settings-default-model-row">
              <span class="settings-label-icon">
                <span class="settings-label">默认图像模型</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="imageModelDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    imageModelDescription
                  }}</span>
                </span>
              </span>
              <SelectField
                :model-value="settings.aiImageModel"
                aria-label="默认图像模型"
                @update:model-value="
                  value => update({ aiImageModel: value as AgentModelId | '' })
                "
              >
                <option value="">未设置</option>
                <optgroup
                  v-for="group in imageModelGroups"
                  :key="group.provider"
                  :label="group.label"
                >
                  <option
                    v-for="model in group.models"
                    :key="model.id"
                    :value="model.id"
                  >
                    {{ model.label }}
                  </option>
                </optgroup>
              </SelectField>
            </div>
            <div class="settings-row settings-default-model-row">
              <span class="settings-label-icon">
                <span class="settings-label">默认视频模型</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="videoModelDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    videoModelDescription
                  }}</span>
                </span>
              </span>
              <SelectField
                :model-value="settings.agentDefaultVideoModel"
                aria-label="默认视频模型"
                @update:model-value="
                  value =>
                    update({
                      agentDefaultVideoModel: value as AgentModelId | '',
                    })
                "
              >
                <option value="">未设置</option>
                <optgroup
                  v-for="group in videoModelGroups"
                  :key="group.provider"
                  :label="group.label"
                >
                  <option
                    v-for="model in group.models"
                    :key="model.id"
                    :value="model.id"
                  >
                    {{ model.label }}
                  </option>
                </optgroup>
              </SelectField>
            </div>
            <div class="settings-row settings-default-model-row">
              <span class="settings-label-icon">
                <span class="settings-label">默认音频模型</span>
                <span
                  class="settings-info"
                  tabindex="0"
                  :aria-label="audioModelDescription"
                >
                  <Info :size="14" :stroke-width="2" aria-hidden="true" />
                  <span class="settings-tooltip" role="tooltip">{{
                    audioModelDescription
                  }}</span>
                </span>
              </span>
              <SelectField
                :model-value="settings.agentDefaultAudioModel"
                aria-label="默认音频模型"
                @update:model-value="
                  value =>
                    update({
                      agentDefaultAudioModel: value as AgentModelId | '',
                    })
                "
              >
                <option value="">未设置</option>
                <optgroup
                  v-for="group in audioModelGroups"
                  :key="group.provider"
                  :label="group.label"
                >
                  <option
                    v-for="model in group.models"
                    :key="model.id"
                    :value="model.id"
                  >
                    {{ model.label }}
                  </option>
                </optgroup>
              </SelectField>
            </div>
            <div class="settings-row">
              <span class="settings-label">附件保存目录</span>
              <span class="settings-inline settings-path-inline">
                <MiddleEllipsis class="settings-path" :value="settings.agentAttachmentDir" />
                <button
                  type="button"
                  class="settings-button"
                  @click="
                    emit('command', { type: 'settings-choose-agent-dir' })
                  "
                >
                  选择
                </button>
                <button
                  type="button"
                  class="settings-button primary"
                  @click="
                    emit('command', { type: 'settings-open-agent-dir' })
                  "
                >
                  打开
                </button>
              </span>
            </div>
            <div class="settings-row">
              <span id="setting-ai-quota" class="settings-label"
                >显示额度监控</span
              >
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-ai-quota"
                :aria-checked="settings.aiQuotaEnabled"
                @click="toggle('aiQuotaEnabled')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span id="setting-ai-quota-alerts" class="settings-label"
                >额度提醒</span
              >
              <button
                type="button"
                class="settings-switch"
                role="switch"
                aria-labelledby="setting-ai-quota-alerts"
                :aria-checked="settings.aiQuotaAlerts"
                :aria-disabled="!settings.aiQuotaEnabled"
                @click="toggle('aiQuotaAlerts')"
              >
                <span class="settings-switch-thumb" />
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label"
                >OpenAI 帐户<span class="settings-account-state"
                  >（{{ openAiAccountStatus }}）</span
                ></span
              >
              <span class="settings-inline">
                <button
                  type="button"
                  class="settings-button"
                  @click="emit('command', { type: 'ai-quota-choose-openai' })"
                >
                  选择登录
                </button>
                <button
                  type="button"
                  class="settings-button"
                  @click="
                    emit('command', {
                      type: 'ai-quota-config',
                      patch: { openaiPath: '' },
                    })
                  "
                >
                  自动检测
                </button>
              </span>
            </div>
            <div class="settings-row">
              <span class="settings-label">额度刷新间隔</span>
              <SegmentedControl
                :model-value="settings.aiQuotaRefreshMinutes"
                :options="aiQuotaRefreshOptions"
                aria-label="额度刷新间隔"
                @update="
                  value => update({ aiQuotaRefreshMinutes: value as number })
                "
              />
            </div>
            <div class="settings-row">
              <span class="settings-label">额度状态</span>
              <span class="settings-inline">
                <span
                  class="settings-quota-state"
                  :class="`is-${quotaStatus.tone}`"
                  :title="quotaStatus.title"
                  >{{ quotaStatus.label }}</span
                >
                <button
                  type="button"
                  class="settings-button"
                  @click="emit('command', { type: 'ai-quota-refresh' })"
                >
                  刷新
                </button>
              </span>
            </div>
          </template>

          <template v-else>
            <div class="settings-row">
              <span class="settings-label">版本</span>
              <span class="settings-value"
                >v{{ state?.runtime.version ?? '—' }}</span
              >
            </div>
            <div class="settings-row">
              <span class="settings-label">更新</span>
              <span class="settings-inline">
                <span
                  class="settings-value"
                  :title="updater?.error"
                  >{{ updateText }}</span
                >
                <button
                  v-if="updateAction"
                  type="button"
                  class="settings-button"
                  @click="runUpdateAction"
                >
                  {{ updateActionLabel }}
                </button>
              </span>
            </div>
            <div class="settings-row">
              <span class="settings-label">第三方许可</span>
              <button
                type="button"
                class="settings-button primary"
                @click="emit('command', { type: 'settings-open-licenses' })"
              >
                打开
              </button>
            </div>
          </template>

          <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
        </div>
      </div>
    </section>
    <PetCreateWizard :state="state" @command="emit('command', $event)" />
    <UpdateDialog
      v-if="updateDialogOpen && updater"
      :state="updater"
      @cancel="emit('command', { type: 'update-cancel' })"
      @install="emit('command', { type: 'update-install' })"
      @close="updateDialogOpen = false"
    />
  </main>
</template>

<style scoped>
.settings-shell {
  height: 100vh;
  padding: 7px;
  background: transparent;
  color: var(--color-ink);
  user-select: none;
}
.settings-surface {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: var(--mqmz-panel-padding) var(--mqmz-panel-padding) var(--space-6);
  background: var(--color-canvas);
  border-radius: var(--radius-sheet);
  box-shadow: var(--mqmz-panel-shadow);
}
.settings-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}
.settings-nav {
  flex: none;
  width: 148px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding-right: 12px;
  border-right: 1px solid var(--color-line);
}
.settings-nav button {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 38px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  text-align: left;
  transition:
    background-color var(--motion-fast) var(--ease-out),
    color var(--motion-fast) var(--ease-out);
}
.settings-nav button:hover {
  background: var(--color-fill-secondary);
  color: var(--color-ink);
}
.settings-nav button.active {
  background: var(--color-brand-soft);
  color: var(--color-brand-on-soft);
  font-weight: 600;
}
.settings-nav button:focus-visible,
.settings-switch:focus-visible {
  outline: 2px solid var(--color-brand-ink);
  outline-offset: 2px;
}
.settings-content {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding-right: 4px;
}
.engine-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.settings-button.engine-check {
  min-height: 26px;
  padding: 0 10px;
}
.engine-section-head .settings-group-title {
  margin: 0;
}
.settings-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 24px;
}
.settings-group-head .settings-group-title {
  margin: 0;
}
.voice-models-head {
  margin-bottom: 10px;
}
.settings-section-divider {
  padding-top: 16px;
  border-top: 1px solid var(--color-line);
}
.engine-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.engine-card {
  padding: 14px 16px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  transition: border-color var(--motion-fast) var(--ease-standard);
}
.engine-card.installed {
  border-color: color-mix(
    in srgb,
    var(--color-success) 36%,
    var(--color-line)
  );
}
.engine-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.engine-card-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  font-size: var(--font-size-body);
  font-weight: 600;
}
.engine-version {
  color: var(--color-muted);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.engine-role {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  font-weight: 500;
}
.engine-card-desc {
  margin: 8px 0 0;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  line-height: 1.55;
}
.engine-card-line {
  margin: 4px 0 0;
  color: var(--color-muted);
  font-size: 10px;
  line-height: 1.5;
}
.engine-card-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.engine-progress {
  flex: 1;
  height: 6px;
  min-width: 80px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--color-fill-secondary);
}
.speech-download {
  margin-top: 12px;
}
.speech-download-percentage {
  margin-bottom: 4px;
  color: var(--color-muted);
  font-size: var(--font-size-caption);
  line-height: 1.4;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.engine-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--color-brand-ink);
  transition: width var(--motion-fast) var(--ease-standard);
}
.engine-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--color-fill-secondary);
  color: var(--color-muted);
  font-size: var(--font-size-label);
  line-height: 1.5;
}
.engine-status::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
}
.engine-status.installed {
  background: color-mix(in srgb, var(--color-success) 12%, transparent);
  color: var(--color-success);
}
.engine-status.downloading {
  background: var(--color-brand-soft);
  color: var(--color-brand-on-soft);
}
.engine-status.error {
  background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  color: var(--color-danger);
}
.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 56px;
  border-bottom: 1px solid var(--color-line);
}
.settings-row-last {
  border-bottom: 0;
}
.settings-content > .settings-row:last-child {
  border-bottom: 0;
}
.wheel-settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding: 8px 0 18px;
}
.wheel-setting {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
}
.wheel-setting-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 40px;
}
.wheel-setting-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pet-head {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-bottom: var(--space-4);
}
.pet-create-button > svg {
  transform: translateX(calc(-1 * var(--space-1)));
}
.pet-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.pet-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.pet-select {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-ink);
  text-align: left;
  cursor: pointer;
}
.pet-card.is-active .pet-cover {
  border-color: var(--color-brand-on-soft);
}
.pet-cover {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-fill-secondary);
  transition:
    border-color var(--motion-fast) var(--ease-standard),
    background-color var(--motion-fast) var(--ease-standard);
}
.pet-cover img {
  width: 82%;
  height: 82%;
  object-fit: contain;
}
.pet-select:hover .pet-cover {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
}
.pet-select:focus-visible .pet-cover {
  outline: var(--mqmz-focus-ring);
  outline-offset: 2px;
}
.pet-select:focus-visible {
  outline: none;
}
.pet-edit,
.pet-delete {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 24px;
  height: 24px;
  padding: 4px;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-brand-ink);
  outline: none;
  cursor: pointer;
  transition:
    color var(--motion-fast) var(--ease-standard),
    background-color var(--motion-fast) var(--ease-standard);
}
.pet-edit.has-delete { right: 32px; }
.pet-edit:hover,
.pet-edit:active,
.pet-delete:hover,
.pet-delete:active {
  background: var(--color-brand-soft);
  color: var(--color-brand-pressed);
}
:global(body[data-input='keyboard'] .pet-edit:focus),
:global(body[data-input='keyboard'] .pet-delete:focus) {
  outline: var(--mqmz-focus-ring);
  outline-offset: 1px;
}
.pet-edit:active,
.pet-delete:active {
  outline: none;
}
.pet-card-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.pet-card-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-size-label);
  font-weight: 600;
}
.pet-card-days {
  flex: none;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .pet-cover {
    transition: none;
  }
  .pet-edit {
    transition: none;
  }
}
.settings-label-icon {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.settings-info {
  position: relative;
  display: inline-flex;
  align-items: center;
  color: var(--color-ink);
  cursor: help;
}
.settings-info:focus-visible {
  outline: var(--mqmz-focus-ring);
  outline-offset: 2px;
  border-radius: var(--radius-pill);
}
.settings-tooltip {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  width: max-content;
  max-width: min(260px, 70vw);
  padding: 8px 10px;
  border-radius: var(--radius-control);
  background: var(--color-ink);
  color: var(--color-surface);
  font-size: var(--font-size-caption);
  font-weight: 400;
  line-height: 1.5;
  pointer-events: none;
  opacity: 0;
  transform: translateY(2px);
  transition:
    opacity var(--motion-fast) var(--ease-standard),
    transform var(--motion-fast) var(--ease-standard);
}
.settings-tooltip-above {
  top: auto;
  bottom: calc(100% + 6px);
}
.settings-info:hover .settings-tooltip,
.settings-info:focus-visible .settings-tooltip {
  opacity: 1;
  transform: translateY(0);
}
@media (prefers-reduced-motion: reduce) {
  .settings-tooltip {
    transition: none;
  }
}
.settings-label {
  font-size: var(--font-size-body);
}
.settings-account-state {
  color: var(--color-muted);
  font-size: var(--font-size-label);
}
.ai-latency {
  color: var(--color-muted);
  font-size: var(--font-size-label);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ai-latency.is-fast {
  color: var(--color-success);
}
.ai-latency.is-medium {
  color: var(--color-warning);
}
.ai-latency.is-slow {
  color: var(--color-danger);
}
.ai-latency.is-warning {
  color: var(--color-warning);
}
.settings-quota-state {
  max-width: 220px;
  overflow: hidden;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-quota-state.is-error {
  color: var(--color-danger);
}
.settings-value {
  color: var(--color-muted);
  font-size: var(--font-size-label);
}
.settings-path {
  max-width: 65%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-inline {
  display: flex;
  align-items: center;
  gap: 12px;
}
.settings-path-inline {
  flex: 1;
  justify-content: flex-end;
  min-width: 0;
}
.settings-path {
  flex: 1;
  min-width: 0;
  max-width: 360px;
  overflow: hidden;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
}
.settings-path-inline .settings-button {
  flex: none;
}
.settings-switch {
  position: relative;
  flex: none;
  width: 42px;
  height: 25px;
  min-height: 25px;
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-fill-secondary);
  transition:
    background-color var(--motion-fast) var(--ease-out),
    border-color var(--motion-fast) var(--ease-out);
}
.settings-switch[aria-checked='true'] {
  border-color: transparent;
  background: var(--color-brand-ink);
}
.settings-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 19px;
  height: 19px;
  border-radius: 999px;
  background: var(--color-surface);
  box-shadow: var(--shadow-control);
  transition: transform var(--motion-fast) var(--ease-out);
}
.settings-switch[aria-checked='true'] .settings-switch-thumb {
  transform: translateX(17px);
}
.settings-switch[aria-disabled='true'] {
  opacity: 0.45;
  cursor: default;
}
.settings-inline-input {
  flex: 1;
  min-width: 0;
  height: 34px;
  margin-right: 42px;
  padding: 0 10px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  font-size: var(--font-size-label);
  outline: none;
}
.settings-inline-input:focus {
  outline: none;
  border-color: var(--color-focus);
  box-shadow: inset 0 0 0 1px var(--color-focus);
}
.settings-field {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 6px;
  border-bottom: 1px solid var(--color-line);
}
.settings-row-connected {
  border-bottom: 0;
}
.settings-field-connected {
  border-bottom: 0;
}
.settings-model-list {
  display: flex;
  justify-content: flex-end;
  padding: 4px 0 12px;
  border-bottom: 1px solid var(--color-line);
}
.settings-model-list .settings-error {
  margin: 0;
}
.settings-model-error {
  flex: 1;
  min-width: 0;
  text-align: left;
}
.settings-field-end {
  justify-content: flex-end;
  padding-left: 0;
  padding-right: 0;
}
.settings-key-links {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 16px;
  margin-right: auto;
}
.settings-key-links .settings-key-link {
  margin-right: 0;
}
.settings-key-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-right: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-brand-ink);
  font: inherit;
  font-size: var(--font-size-label);
  font-weight: 600;
}
.settings-key-link:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.settings-key-link:focus-visible {
  outline: var(--mqmz-focus-ring);
  outline-offset: 1px;
}
.settings-key-link > svg {
  flex: none;
}
.settings-key-error {
  min-width: 0;
  overflow: hidden;
  color: var(--color-danger);
  font-size: var(--font-size-label);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-row-editing {
  gap: 8px;
}
.settings-provider-label {
  flex: 0 0 112px;
  width: 112px;
}
.settings-default-model-row :deep(.select-field) {
  /* Match the three provider actions: 10 characters, padding, borders and gaps. */
  width: 222px;
  min-width: 0;
}
.settings-key-fields {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}
.settings-key-input {
  width: 100%;
  margin-right: 0;
}
.settings-key-fields :deep(.select-field) {
  width: 100%;
  min-width: 0;
}
.settings-field input {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  font-size: var(--font-size-label);
}
.voice-shortcut-label { min-width: 0; white-space: nowrap; }
.voice-shortcut-label .settings-label, .voice-shortcut-label .settings-info { flex: none; }
.voice-shortcut-available { color: var(--color-success); font-size: var(--font-size-caption); white-space: nowrap; }
.voice-shortcut-error { color: var(--color-danger); font-size: var(--font-size-caption); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.voice-shortcut-actions { flex: none; }
.settings-inline-input.voice-shortcut-input { width: 170px; flex: none; margin-right: 0; }
.settings-field input:focus {
  outline: none;
  border-color: var(--color-focus);
  box-shadow: inset 0 0 0 1px var(--color-focus);
}
.settings-group-title {
  margin: 0 0 10px;
  color: var(--color-ink);
  font-size: var(--font-size-body);
  font-weight: 400;
}
.settings-group-title.spaced {
  margin-top: 24px;
}
.settings-rows {
  margin-top: 18px;
  border-top: 1px solid var(--color-line);
}
.bar-styles {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.bar-style {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--color-muted);
  text-align: center;
}
.bar-style.active {
  border-color: var(--color-brand-on-soft);
  background: var(--color-brand-soft);
  color: var(--color-brand-ink);
}
.bar-style-name {
  text-align: center;
  font-size: var(--font-size-label);
}
@media (prefers-reduced-motion: reduce) {
  .bar-style {
    transition: none;
  }
}
.settings-error {
  margin: 12px 0 0;
  color: var(--color-danger);
  font-size: var(--font-size-label);
  line-height: 1.5;
}
@media (prefers-reduced-motion: reduce) {
  .settings-nav button,
  .settings-switch,
  .settings-switch-thumb {
    transition: none;
  }
}
</style>
