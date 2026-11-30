<script setup lang="ts">
import { computed, ref } from 'vue'
import { PenLine } from '@lucide/vue'
import type { Command, Snapshot } from '../shared/protocol'
import {
  previewRename,
  type RenameConfig,
  type RenameFormat,
  type RenameMode,
  type RenamePosition,
} from '../shared/rename'
import PanelHeader from './PanelHeader.vue'
import SelectField from './SelectField.vue'

const props = defineProps<{ state?: Snapshot; error?: string }>()
const emit = defineEmits<{ command: [command: Command] }>()

const mode = ref<RenameMode>('replace')
const find = ref('')
const replace = ref('')
const addText = ref('')
const addPosition = ref<RenamePosition>('after')
const format = ref<RenameFormat>('index')
const formatText = ref('文件')
const formatPosition = ref<RenamePosition>('after')
const start = ref(1)

const files = computed(() => props.state?.rename.files ?? [])
const busy = computed(() => Boolean(props.state?.rename.busy))
const outcome = computed(() => props.state?.rename.outcome)
const canUndo = computed(() => Boolean(props.state?.rename.canUndo))
const modeIndex = computed(() =>
  ["replace", "add", "format"].indexOf(mode.value),
)
const config = computed<RenameConfig>(() => ({
  mode: mode.value,
  find: find.value,
  replace: replace.value,
  text: mode.value === 'add' ? addText.value : formatText.value,
  position: mode.value === 'add' ? addPosition.value : formatPosition.value,
  format: format.value,
  start: Number(start.value) || 0,
}))
const preview = computed(() =>
  previewRename(
    files.value.map((file) => ({ name: file.name, kind: file.kind })),
    config.value,
  ),
)
const changed = computed(() =>
  preview.value.some((name, index) => name !== files.value[index]?.name),
)
const visible = computed(() => files.value.slice(0, 6))

function close(): void {
  emit('command', { type: 'rename-close' })
}
function apply(): void {
  if (!changed.value || busy.value) return
  emit('command', { type: 'rename-apply', config: config.value })
}
function undo(): void {
  if (!canUndo.value || busy.value) return
  emit('command', { type: 'rename-undo' })
}
</script>

<template>
  <main class="rename-shell" @keydown.esc="close">
    <section class="rename-surface" aria-label="批量重命名">
      <PanelHeader
        title="批量重命名"
        :platform="state?.runtime.platform"
        @minimize="emit('command', { type: 'panel-control', action: 'minimize' })"
        @close="emit('command', { type: 'panel-control', action: 'close' })"
      >
        <template #icon>
          <PenLine
            :size="17"
            :stroke-width="2"
            aria-hidden="true"
            focusable="false"
          />
        </template>
      </PanelHeader>

      <p class="rename-count">给 {{ files.length }} 个项目重新命名</p>

      <div class="rename-modes" role="group" aria-label="重命名方式">
        <span
          class="rename-mode-thumb"
          aria-hidden="true"
          :style="{ transform: `translateX(${modeIndex * 100}%)` }"
        />
        <button
          type="button"
          :class="{ active: mode === 'replace' }"
          :aria-pressed="mode === 'replace'"
          @click="mode = 'replace'"
        >
          替换文本
        </button>
        <button
          type="button"
          :class="{ active: mode === 'add' }"
          :aria-pressed="mode === 'add'"
          @click="mode = 'add'"
        >
          添加文本
        </button>
        <button
          type="button"
          :class="{ active: mode === 'format' }"
          :aria-pressed="mode === 'format'"
          @click="mode = 'format'"
        >
          格式
        </button>
      </div>

      <div v-if="mode === 'replace'" class="rename-fields">
        <label>
          <span>查找</span>
          <input v-model="find" type="text" placeholder="要替换的文字" />
        </label>
        <label>
          <span>替换成</span>
          <input v-model="replace" type="text" placeholder="留空则删除" />
        </label>
      </div>

      <div v-else-if="mode === 'add'" class="rename-fields">
        <label class="rename-wide">
          <span>添加文本</span>
          <input v-model="addText" type="text" placeholder="要添加的文字" />
        </label>
        <label>
          <span>位置</span>
          <SelectField v-model="addPosition" size="md" wide>
            <option value="before">名称之前</option>
            <option value="after">名称之后</option>
          </SelectField>
        </label>
      </div>

      <div v-else class="rename-fields rename-format">
        <label>
          <span>名称格式</span>
          <SelectField v-model="format" size="md" wide>
            <option value="index">名称和索引</option>
            <option value="counter">名称和计数</option>
            <option value="date">名称和日期</option>
          </SelectField>
        </label>
        <label>
          <span>位置</span>
          <SelectField v-model="formatPosition" size="md" wide>
            <option value="before">名称之前</option>
            <option value="after">名称之后</option>
          </SelectField>
        </label>
        <label>
          <span>自定义格式</span>
          <input v-model="formatText" type="text" placeholder="文件名" />
        </label>
        <label>
          <span>开始数字</span>
          <input
            v-model.number="start"
            type="number"
            min="0"
            max="999999"
            :disabled="format === 'date'"
          />
        </label>
      </div>

      <div class="rename-preview panel-scroll" aria-live="polite">
        <div
          v-for="(file, index) in visible"
          :key="file.id"
          class="rename-row"
          :class="{ unchanged: preview[index] === file.name }"
        >
          <span class="rename-old" :title="file.name">{{ file.name }}</span>
          <span class="rename-arrow">→</span>
          <span class="rename-new" :title="preview[index]">{{
            preview[index]
          }}</span>
        </div>
        <p v-if="files.length > visible.length" class="rename-more">
          还有 {{ files.length - visible.length }} 个文件
        </p>
      </div>

      <p v-if="error" class="rename-error" role="alert">{{ error }}</p>

      <p
        v-if="outcome"
        class="rename-outcome"
        :class="{ undone: outcome.undone }"
        role="status"
      >
        {{
          outcome.undone
            ? "已撤销重命名"
            : `已重命名 ${outcome.count} 个项目`
        }}
      </p>

      <footer class="rename-actions">
        <button
          v-if="canUndo"
          type="button"
          class="settings-button danger rename-undo"
          :disabled="busy"
          @click="undo"
        >
          撤销重命名
        </button>
        <button type="button" class="settings-button" @click="close">
          {{ outcome ? "关闭" : "取消" }}
        </button>
        <button
          type="button"
          class="settings-button primary"
          :disabled="busy || !changed"
          @click="apply"
        >
          {{ busy ? "正在重命名…" : "重命名" }}
        </button>
      </footer>
    </section>
  </main>
</template>

<style scoped>
.rename-shell {
  height: 100vh;
  padding: 7px;
  background: transparent;
  color: var(--color-ink);
  user-select: none;
}
.rename-surface {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: var(--mqmz-panel-padding) var(--mqmz-panel-padding) var(--space-6);
  background: var(--color-canvas);
  border-radius: var(--radius-sheet);
  box-shadow: var(--mqmz-panel-shadow);
}
.rename-count {
  margin: 0 0 12px;
  color: var(--color-muted);
  font-size: var(--font-size-label);
}
.rename-modes {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0;
  padding: 3px;
  border-radius: var(--radius-control);
  background: var(--color-fill-secondary);
}
.rename-mode-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: calc(var(--radius-control) - 3px);
  background: var(--color-surface);
  box-shadow: var(--shadow-control);
  transition: transform var(--motion-slow) var(--ease-out);
}
.rename-modes button {
  position: relative;
  z-index: 1;
  min-height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: calc(var(--radius-control) - 3px);
  background: transparent;
  color: var(--color-muted);
  font-size: var(--font-size-label);
  font-weight: 600;
  transition: color var(--motion-fast) var(--ease-out);
}
.rename-modes button.active {
  background: transparent;
  color: var(--color-brand-ink);
  box-shadow: none;
}
.rename-modes button:focus-visible {
  outline: 2px solid var(--color-brand-ink);
  outline-offset: -2px;
}
.rename-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 12px;
  margin-top: 14px;
}
.rename-fields label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 150px;
  min-width: 0;
  color: var(--color-muted);
  font-size: var(--font-size-label);
}
.rename-fields label.rename-wide {
  flex-basis: 100%;
}
.rename-fields input {
  height: var(--tap-min);
  padding: 0 10px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  font-size: var(--font-size-body);
}
.rename-fields input:focus {
  outline: none;
  border-color: var(--color-focus);
  box-shadow: inset 0 0 0 1px var(--color-focus);
}
.rename-fields input:disabled {
  color: var(--color-muted);
  opacity: 0.55;
}
.rename-preview {
  flex: 1;
  min-height: 0;
  margin-top: 14px;
  padding: 4px 0;
  border-top: 1px solid var(--color-line);
  overflow: auto;
}
.rename-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 30px;
  font-size: var(--font-size-label);
}
.rename-row.unchanged {
  opacity: 0.55;
}
.rename-old,
.rename-new {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rename-old {
  color: var(--color-muted);
}
.rename-new {
  color: var(--color-brand-ink);
  font-weight: var(--font-weight-bold);
}
.rename-arrow {
  color: var(--color-muted);
}
.rename-more {
  margin: 4px 0 0;
  color: var(--color-muted);
  font-size: var(--font-size-caption);
}
.rename-actions {
  flex: none;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
  padding-top: 0;
  border-top: 0;
}
.rename-actions .settings-button {
  height: 34px;
  min-height: 34px;
  font-size: var(--font-size-body);
}
.rename-undo {
  margin-right: auto;
}
.rename-outcome {
  flex: none;
  margin: 8px 0 0;
  color: var(--color-brand-ink);
  font-size: var(--font-size-label);
}
.rename-outcome.undone {
  color: var(--color-muted);
}
.rename-error {
  margin: 8px 0 0;
  color: var(--color-danger);
  font-size: var(--font-size-label);
  line-height: 1.5;
}
@media (prefers-reduced-motion: reduce) {
  .rename-mode-thumb {
    transition: none;
  }
}
</style>
