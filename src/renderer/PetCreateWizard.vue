<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  AlertCircle,
  Info,
  LoaderCircle,
  Plus,
  RefreshCw,
  X,
} from '@lucide/vue'
import type { Command, Snapshot } from '../shared/protocol'
import { defaultPetStyleId, type PetPoseId, type PetStyleId } from '../shared/pet-style'
import {
  petSpeciesGroups,
  type PetSpecies,
} from '../shared/pet-species'
import {
  maxPetNameChars,
  petNameConflict,
  petNameConflictError,
  petNameLength,
} from '../shared/pet-name'
import { maxPetPromptChars, petPromptLength } from '../shared/pet-prompt'
import { petCreateErrorMessage } from '../shared/pet-create-error'
import { isPetPhotoFilename, maxPetPhotos } from '../shared/pet-photo'
import { defaultPetAddress, maxPetAddressChars, petAddressLength, petAddressOptions } from '../shared/pet-address'
import SelectField from './SelectField.vue'

const props = defineProps<{ state?: Snapshot }>()
const emit = defineEmits<{ command: [Command] }>()

const name = ref('')
const addressChoice = ref<string>(defaultPetAddress)
const customAddress = ref('')
const address = computed(() => addressChoice.value === '__custom__' ? customAddress.value.trim() : addressChoice.value)
const addressLength = computed(() => petAddressLength(address.value))
const addressInvalid = computed(() => !address.value || addressLength.value > maxPetAddressChars)
const species = ref<PetSpecies | ''>('')
const style = ref<PetStyleId>(defaultPetStyleId)
const prompt = ref('')
const dialog = ref<HTMLElement | null>(null)
const photoImporting = ref(false)
const photoDropActive = ref(false)
const photoError = ref('')
const create = computed(() => props.state?.petCreate)
const open = computed(() => create.value?.open === true)
const step = computed(() => create.value?.step ?? 'edit')
const busy = computed(() => create.value?.busy === true)
const photos = computed(() => create.value?.photos ?? [])
const poses = computed(() => create.value?.poses ?? [])
const volcanoReady = computed(() => create.value?.volcanoReady === true)
const existingNames = computed(() => create.value?.existingNames ?? [])
const nameConflict = computed(() =>
  petNameConflict(name.value, existingNames.value),
)
const nameLength = computed(() => petNameLength(name.value))
const nameOverLimit = computed(() => nameLength.value > maxPetNameChars)
const promptLength = computed(() => petPromptLength(prompt.value))
const promptOverLimit = computed(
  () => promptLength.value > maxPetPromptChars,
)
const rawFooterError = computed(() => {
  if (photoError.value) return photoError.value
  if (step.value === 'edit') {
    if (nameConflict.value) return petNameConflictError
    if (nameOverLimit.value) return '桌宠名称超过上限，请按要求调整'
    if (addressInvalid.value) return '称呼不能为空且不能超过 16 个字符'
    if (promptOverLimit.value) return '提示词超过上限，请酌情删除部分内容'
    if (!volcanoReady.value) return '请先添加火山方舟 API Key。'
    return create.value?.error ?? ''
  }
  return create.value?.error ?? ''
})
const footerError = computed(() => petCreateErrorMessage(rawFooterError.value))
const canStart = computed(
  () =>
    Boolean(name.value.trim()) &&
    Boolean(species.value) &&
    !nameConflict.value &&
    !nameOverLimit.value &&
    !addressInvalid.value &&
    !promptOverLimit.value &&
    photos.value.length > 0 &&
    volcanoReady.value &&
    !photoImporting.value &&
    !busy.value,
)
const doneCount = computed(
  () => poses.value.filter((pose) => pose.status === 'done').length,
)
const allDone = computed(
  () =>
    poses.value.length > 0 &&
    poses.value.every((pose) => pose.status === 'done'),
)
const canContinue = computed(
  () =>
    step.value === 'generating' &&
    !busy.value &&
    poses.value.some((pose) => pose.status !== 'done'),
)

watch(open, async (value) => {
  if (!value) return
  photoError.value = ''
  photoDropActive.value = false
  name.value = create.value?.name ?? ''
  const savedAddress = create.value?.address ?? defaultPetAddress
  addressChoice.value = (petAddressOptions as readonly string[]).includes(savedAddress) ? savedAddress : '__custom__'
  customAddress.value = addressChoice.value === '__custom__' ? savedAddress : ''
  species.value = create.value?.species ?? ''
  style.value = create.value?.styleId ?? defaultPetStyleId
  prompt.value = create.value?.prompt ?? ''
  await nextTick()
  dialog.value?.focus()
})

/** Species changes the pose wording, so the main process relabels the grid. */
watch(species, (value) => {
  if (!open.value || !value) return
  if (value === create.value?.species) return
  emit('command', { type: 'pet-create-species', species: value })
})

function addPhotos(): void {
  photoError.value = ''
  emit('command', { type: 'pet-create-pick-photos' })
}
function photoDragOver(event: DragEvent): void {
  const canAdd = step.value === 'edit' && !busy.value && !photoImporting.value && photos.value.length < maxPetPhotos
  photoDropActive.value = canAdd && !!event.dataTransfer?.types.includes('Files')
  if (event.dataTransfer) event.dataTransfer.dropEffect = photoDropActive.value ? 'copy' : 'none'
}
function photoDragLeave(event: DragEvent): void {
  if (event.relatedTarget instanceof Node && dialog.value?.contains(event.relatedTarget)) return
  photoDropActive.value = false
}
async function dropPhotos(event: DragEvent): Promise<void> {
  photoDropActive.value = false
  if (step.value !== 'edit' || busy.value || photoImporting.value) return
  photoError.value = ''
  const remaining = maxPetPhotos - photos.value.length
  if (remaining <= 0) {
    photoError.value = '参考照片已满4张'
    return
  }
  const files = [...(event.dataTransfer?.files ?? [])]
    .filter(file => isPetPhotoFilename(file.name))
    .slice(0, remaining)
  if (!files.length) {
    photoError.value = '请拖入图片文件'
    return
  }
  if (!window.mqmz?.addPetPhotos) {
    photoError.value = '请重启应用后再试'
    return
  }
  photoImporting.value = true
  try {
    const result = await window.mqmz.addPetPhotos(files)
    if (!result.ok) photoError.value = result.error
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    photoError.value = /No handler registered.*mqmz:pet:photos/u.test(message)
      ? '请重启应用后再试'
      : '照片读取失败，请重新选图'
  } finally {
    photoImporting.value = false
  }
}
function removePhoto(id: string): void {
  photoError.value = ''
  emit('command', { type: 'pet-create-remove-photo', id })
}
function start(): void {
  if (!canStart.value || !species.value) return
  emit('command', {
    type: 'pet-create-start',
    name: name.value.trim(),
    address: address.value,
    species: species.value,
    styleId: style.value,
    prompt: prompt.value,
  })
}
function continueSet(): void {
  if (busy.value || !species.value || promptOverLimit.value) return
  if (nameOverLimit.value || addressInvalid.value) return
  emit('command', {
    type: 'pet-create-start',
    name: name.value.trim(),
    address: address.value,
    species: species.value,
    styleId: style.value,
    prompt: prompt.value,
  })
}
function retry(pose: PetPoseId): void {
  emit('command', { type: 'pet-create-retry', pose })
}
function confirmBase(): void {
  emit('command', { type: 'pet-create-confirm-base' })
}
function stop(): void {
  emit('command', { type: 'pet-create-cancel' })
}
function close(): void {
  emit('command', { type: 'pet-create-close' })
}
function save(): void {
  emit('command', { type: 'pet-create-save' })
}
</script>

<template>
  <Transition name="pet-wizard">
    <div
      v-if="open"
      class="pet-wizard-layer"
    >
      <section
        ref="dialog"
        class="pet-wizard"
        :class="{ 'is-edit': step === 'edit', 'is-states': step === 'generating' || step === 'preview', 'is-photo-drop': photoDropActive }"
        role="dialog"
        aria-modal="true"
        aria-label="新建桌宠"
        tabindex="-1"
        @keydown.esc="!busy && close()"
        @dragenter.prevent.stop="photoDragOver"
        @dragover.prevent.stop="photoDragOver"
        @dragleave.stop="photoDragLeave"
        @drop.prevent.stop="dropPhotos"
      >
        <header class="pet-wizard-head">
          <h2>
            {{
              step === 'edit'
                ? '新建桌宠'
                : step === 'base-preview'
                  ? '确认基础形象'
                : step === 'preview'
                  ? '预览桌宠'
                  : '生成桌宠'
            }}
          </h2>
        </header>

        <div v-if="step === 'edit'" class="pet-wizard-body is-edit">
          <div class="pet-wizard-field">
            <span class="pet-wizard-label">
              参考照片
              <span
                class="pet-wizard-info"
                tabindex="0"
                aria-label="选择或拖入最多 4 张同一桌宠的参考照片，建议 2–4 张；如穿衣服或戴配饰，请保持同一套。照片仅用于本次生成，保存或放弃后会删除。"
              >
                <Info :size="13" :stroke-width="2" aria-hidden="true" />
                <span class="pet-wizard-tooltip" role="tooltip">
                  选择或拖入最多 4 张同一桌宠的参考照片，建议 2–4
                  张；如穿衣服或戴配饰，请保持同一套。照片仅用于本次生成，保存或放弃后会删除。
                </span>
              </span>
            </span>
            <div class="pet-wizard-photos">
              <div
                v-for="photo in photos"
                :key="photo.id"
                class="pet-wizard-photo"
              >
                <img :src="photo.url" :alt="photo.name" draggable="false" />
                <button
                  type="button"
                  class="pet-wizard-remove"
                :disabled="photoImporting"
                  :aria-label="`移除${photo.name}`"
                  title="移除"
                  @click="removePhoto(photo.id)"
                >
                  <X :size="10" :stroke-width="2.2" aria-hidden="true" />
                </button>
              </div>
              <button
                v-if="photos.length < maxPetPhotos"
                type="button"
                class="pet-wizard-add"
                :disabled="photoImporting"
                aria-label="添加照片"
                title="添加照片"
                @click="addPhotos"
              >
                <Plus :size="20" :stroke-width="2" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="pet-wizard-fields">
            <label class="pet-wizard-field">
              <span class="pet-wizard-label-line">
                <span class="pet-wizard-label">名字</span>
                <span
                  class="pet-wizard-count"
                  :class="{ 'is-over': nameOverLimit }"
                  >{{ nameLength }} / {{ maxPetNameChars }}</span
                >
              </span>
              <input
                v-model="name"
                class="pet-wizard-input"
                type="text"
                placeholder="给桌宠起个名字"
                aria-label="桌宠名字"
                :aria-invalid="nameConflict || nameOverLimit"
                :aria-describedby="nameConflict ? 'pet-name-conflict' : undefined"
                @keydown.enter.prevent="start"
              />
            </label>

            <label class="pet-wizard-field">
              <span class="pet-wizard-label">种类</span>
              <SelectField
                v-model="species"
                size="md"
                wide
                aria-label="桌宠种类"
                title="创建后不可修改"
              >
                <option value="" disabled>选择种类</option>
                <optgroup
                  v-for="group in petSpeciesGroups"
                  :key="group.label"
                  :label="group.label"
                >
                  <option
                    v-for="item in group.options"
                    :key="item"
                    :value="item"
                  >
                    {{ item }}
                  </option>
                </optgroup>
              </SelectField>
            </label>

            <label class="pet-wizard-field">
              <span class="pet-wizard-label-line">
                <span class="pet-wizard-label">
                  TA 对你的称呼
                  <span
                    class="pet-wizard-info"
                    tabindex="0"
                    aria-label="桌宠在提醒、邮件提示和智能体互动中对你的称呼，默认是“主人”。"
                  >
                    <Info :size="13" :stroke-width="2" aria-hidden="true" />
                    <span class="pet-wizard-tooltip" role="tooltip">
                      桌宠在提醒、邮件提示和智能体互动中对你的称呼，默认是“主人”。
                    </span>
                  </span>
                </span>
                <span
                  v-if="addressChoice === '__custom__'"
                  class="pet-wizard-count"
                  :class="{ 'is-over': addressInvalid }"
                  >{{ addressLength }} / {{ maxPetAddressChars }}</span
                >
              </span>
              <SelectField
                v-model="addressChoice"
                v-model:editable-value="customAddress"
                size="md"
                wide
                aria-label="TA 对你的称呼"
                editable-option="__custom__"
                editable-label="自定义称呼"
                editable-placeholder="输入称呼"
                :editable-invalid="addressInvalid"
              >
                <option v-for="option in petAddressOptions" :key="option" :value="option">{{ option }}</option>
                <option value="__custom__">自定义</option>
              </SelectField>
            </label>
            <label class="pet-wizard-field">
              <span class="pet-wizard-label">风格</span>
              <SelectField v-model="style" size="md" wide aria-label="桌宠风格">
                <option :value="defaultPetStyleId">柔和水彩</option>
                <option value="mqmz-retro-pixel">复古像素</option>
              </SelectField>
            </label>
          </div>
          <label class="pet-wizard-field pet-wizard-prompt-field">
            <span class="pet-wizard-label-line">
              <span class="pet-wizard-label">
                提示词
                <span
                  class="pet-wizard-info"
                  tabindex="0"
                  aria-label="随这只桌宠保存，可描述形象、身份、称呼和陪伴方式，不改变助理规则、工具与安全边界。"
                >
                  <Info :size="13" :stroke-width="2" aria-hidden="true" />
                  <span class="pet-wizard-tooltip" role="tooltip">
                    随这只桌宠保存，可描述形象、身份、称呼和陪伴方式，不改变助理规则、工具与安全边界。
                  </span>
                </span>
              </span>
              <span
                class="pet-wizard-count"
                :class="{ 'is-over': promptOverLimit }"
                >{{ promptLength }} / {{ maxPetPromptChars }}</span
              >
            </span>
            <textarea
              v-model="prompt"
              class="pet-wizard-input pet-wizard-textarea"
              rows="4"
              placeholder="例如：性格温柔活泼，喜欢陪我聊天、分享日常；我疲惫时耐心倾听，偶尔用轻松幽默的话鼓励我。"
              aria-label="桌宠提示词"
              :aria-invalid="promptOverLimit"
            ></textarea>
          </label>
        </div>

        <div v-else-if="step === 'base-preview'" class="pet-wizard-body">
          <div class="pet-wizard-stage pet-wizard-base-preview">
            <img :src="poses.find(pose => pose.id === 'base')?.url" alt="基础形象" draggable="false" />
          </div>
        </div>

        <div v-else class="pet-wizard-body">
          <div class="pet-wizard-progress">
            <span>{{ doneCount }} / {{ poses.length }}</span>
          </div>
          <div class="pet-wizard-grid">
            <div
              v-for="pose in poses"
              :key="pose.id"
              class="pet-wizard-pose"
              :class="`is-${pose.status}`"
            >
              <div class="pet-wizard-stage">
                <img
                  v-if="pose.url"
                  :src="pose.url"
                  :alt="pose.label"
                  draggable="false"
                />
                <LoaderCircle
                  v-else-if="pose.status === 'generating'"
                  class="pet-wizard-spin"
                  :size="20"
                  :stroke-width="2"
                  aria-hidden="true"
                />
                <AlertCircle
                  v-else-if="pose.status === 'error'"
                  :size="20"
                  :stroke-width="2"
                  aria-hidden="true"
                />
                <span v-else class="pet-wizard-pending" aria-hidden="true" />
              </div>
              <div class="pet-wizard-pose-meta">
                <span class="pet-wizard-pose-label">{{ pose.label }}</span>
                <button
                  v-if="(pose.url || pose.status === 'error') && !busy"
                  type="button"
                  class="pet-wizard-refresh"
                  :aria-label="`重新生成${pose.label}`"
                  :title="`重新生成${pose.label}`"
                  @click="retry(pose.id)"
                >
                  <RefreshCw
                    :size="12"
                    :stroke-width="2"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        <footer class="pet-wizard-foot">
          <span
            v-if="footerError"
            :id="
              step === 'edit' && nameConflict
                ? 'pet-name-conflict'
                : undefined
            "
            class="pet-wizard-foot-error"
            role="alert"
            :title="footerError"
            >{{ footerError }}</span
          >
          <template v-if="step === 'edit'">
            <button type="button" class="settings-button" @click="close">
              取消
            </button>
            <button
              type="button"
              class="settings-button primary"
              :disabled="!canStart"
              @click="start"
            >
              开始生成
            </button>
          </template>
          <template v-else-if="step === 'base-preview'">
            <button type="button" class="settings-button" @click="stop">返回</button>
            <button type="button" class="settings-button" @click="retry('base')">重新生成</button>
            <button type="button" class="settings-button primary" @click="confirmBase">确认并继续</button>
          </template>
          <template v-else-if="step === 'preview' && allDone">
            <button type="button" class="settings-button" @click="close">
              放弃
            </button>
            <button
              type="button"
              class="settings-button primary"
              @click="save"
            >
              保存并切换
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="settings-button"
              :disabled="busy"
              @click="stop"
            >
              {{ busy ? '停止' : '返回' }}
            </button>
            <button
              type="button"
              class="settings-button primary"
              :disabled="busy || !canContinue"
              @click="continueSet"
            >
              继续生成
            </button>
          </template>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.pet-wizard-layer {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 7px;
  background: var(--color-overlay);
}
.pet-wizard {
  width: min(410px, 100%);
  max-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--color-canvas);
  border-radius: var(--radius-sheet);
  box-shadow: var(--mqmz-panel-shadow);
  outline: none;
}
.pet-wizard.is-edit {
  height: 588px;
}
.pet-wizard.is-states {
  height: 377px;
}
.pet-wizard-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  padding: 14px 20px 12px;
}
.pet-wizard-head h2 {
  margin: 0;
  font-size: var(--font-size-section);
  font-weight: 650;
  color: var(--color-ink);
}
.pet-wizard-body {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 10px;
  padding: 4px 20px 12px;
  overflow-y: auto;
}
.pet-wizard-body.is-edit {
  flex: 1;
}
.is-states .pet-wizard-body {
  flex: 1;
}
.pet-wizard-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
}
.pet-wizard-fields .pet-wizard-field {
  min-width: 0;
}
.pet-wizard-prompt-field {
  flex: 1;
  min-height: 0;
}
.pet-wizard-prompt-field .pet-wizard-textarea {
  flex: 1;
}
.pet-wizard-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pet-wizard-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--color-muted);
  font-size: var(--font-size-label);
}
.pet-wizard-label-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.pet-wizard-count {
  color: var(--color-muted);
  font-size: var(--font-size-caption);
  font-variant-numeric: tabular-nums;
}
.pet-wizard-count.is-over {
  color: var(--color-danger);
}
.pet-wizard-info {
  position: relative;
  display: inline-flex;
  align-items: center;
  color: var(--color-muted);
  cursor: help;
}
.pet-wizard-info:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
  border-radius: var(--radius-pill);
}
.pet-wizard-tooltip {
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
.pet-wizard-info:hover .pet-wizard-tooltip,
.pet-wizard-info:focus-visible .pet-wizard-tooltip {
  opacity: 1;
  transform: translateY(0);
}
.pet-wizard-photos {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}
.pet-wizard-photo,
.pet-wizard-add {
  position: relative;
  width: 82px;
  height: 82px;
  border-radius: var(--radius-control);
  overflow: hidden;
}
.pet-wizard-photo {
  background: var(--color-fill-secondary);
}
.pet-wizard-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.pet-wizard-add {
  display: grid;
  place-items: center;
  border: 1px dashed var(--color-line);
  background: var(--color-surface-muted);
  color: var(--color-muted);
  cursor: pointer;
}
.pet-wizard-add:hover {
  border-color: var(--color-brand);
  color: var(--color-brand);
}
.pet-wizard-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  min-width: 20px;
  min-height: 20px;
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-pill);
  background: var(--color-dialog-glass);
  color: var(--color-muted);
  cursor: pointer;
  transition:
    background-color var(--motion-fast) var(--ease-standard),
    border-color var(--motion-fast) var(--ease-standard),
    color var(--motion-fast) var(--ease-standard);
}
.pet-wizard-remove::before {
  content: '';
  position: absolute;
  inset: -4px;
}
.pet-wizard-remove:hover,
.pet-wizard-remove:focus-visible {
  border-color: transparent;
  background: var(--color-danger);
  color: var(--color-on-brand);
}
.pet-wizard-remove:focus-visible {
  outline: var(--mqmz-focus-ring);
  outline-offset: 1px;
}
.pet-wizard-input {
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
}
.pet-wizard-field :deep(.select-field) {
  --select-height: 38px;
}
.pet-wizard-field :deep(.select-field select) {
  height: 38px;
}
.pet-wizard-textarea {
  height: auto;
  min-height: 92px;
  padding: 10px 12px;
  line-height: 1.5;
  resize: none;
}
.pet-wizard-input:focus {
  outline: none;
  border-color: var(--color-focus);
  box-shadow: inset 0 0 0 1px var(--color-focus);
}
.pet-wizard-progress {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--color-muted);
  font-size: var(--font-size-label);
}
.pet-wizard-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.pet-wizard-pose {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.pet-wizard-stage {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-control);
  background: var(--color-surface-muted);
  overflow: hidden;
}
.pet-wizard-stage img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.pet-wizard-base-preview {
  width: 100%;
  aspect-ratio: 1;
}
.pet-wizard-pending {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-pill);
  background: var(--color-action-cover);
}
.pet-wizard-spin {
  color: var(--color-brand);
  animation: pet-wizard-spin 0.9s linear infinite;
}
.pet-wizard-refresh {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 1em;
  height: 1em;
  min-height: 0;
  font-size: var(--font-size-label);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-ink);
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 0.15s ease;
}
.pet-wizard-refresh::before {
  content: '';
  position: absolute;
  inset: -6px;
}
.pet-wizard-refresh:hover,
.pet-wizard-refresh:focus-visible {
  background: transparent;
  opacity: 1;
}
.pet-wizard-pose-meta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  font-size: var(--font-size-label);
  line-height: var(--line-height-label);
}
.pet-wizard-pose-label {
  color: var(--color-ink);
  font-size: var(--font-size-label);
  text-align: center;
}
.pet-wizard-foot {
  display: flex;
  flex: none;
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin: 0;
  padding: 12px 20px 18px;
  border-top: 0;
}
.pet-wizard-foot-error {
  flex: 1;
  min-width: 0;
  margin-right: auto;
  overflow: hidden;
  color: var(--color-danger);
  font-size: var(--font-size-label);
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pet-wizard-foot > button {
  flex: none;
}
.pet-wizard-enter-active,
.pet-wizard-leave-active {
  transition:
    opacity 0.18s cubic-bezier(0.2, 0.9, 0.3, 1),
    transform 0.22s cubic-bezier(0.2, 1.15, 0.35, 1);
}
.pet-wizard-enter-from,
.pet-wizard-leave-to {
  opacity: 0;
  transform: translateY(6px) scale(0.985);
}
@keyframes pet-wizard-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .pet-wizard-enter-active,
  .pet-wizard-leave-active,
  .pet-wizard-tooltip,
  .pet-wizard-remove {
    transition: none;
  }
  .pet-wizard-spin {
    animation: none;
  }
}
</style>
