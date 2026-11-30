<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ChevronDown } from '@lucide/vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    modelValue?: string | number
    size?: 'sm' | 'md'
    wide?: boolean
    minWidth?: string
    editableOption?: string
    editableValue?: string
    editableLabel?: string
    editablePlaceholder?: string
    editableInvalid?: boolean
  }>(),
  {
    size: 'sm',
    wide: false,
    editableLabel: '自定义',
    editablePlaceholder: '输入',
  },
)
const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:editableValue': [value: string]
  editableKeydown: [event: KeyboardEvent]
}>()

const editableInput = ref<HTMLInputElement | null>(null)
const isEditable = computed(
  () =>
    props.editableOption !== undefined &&
    String(props.modelValue) === props.editableOption,
)

watch(isEditable, (editable, wasEditable) => {
  if (editable && !wasEditable) {
    void nextTick(() => editableInput.value?.focus())
  }
})

function onChange(event: Event): void {
  emit('update:modelValue', (event.target as HTMLSelectElement).value)
}

function onInput(event: Event): void {
  emit('update:editableValue', (event.target as HTMLInputElement).value)
}
</script>

<template>
  <span
    class="select-field"
    :class="[
      `select-field-${props.size}`,
      { 'select-field-wide': props.wide, 'is-editable': isEditable },
    ]"
    :style="
      props.minWidth ? { '--select-min-width': props.minWidth } : undefined
    "
  >
    <select
      v-bind="$attrs"
      :value="props.modelValue !== undefined ? props.modelValue : $attrs.value"
      @change="onChange"
    >
      <slot />
    </select>
    <input
      v-if="isEditable"
      ref="editableInput"
      class="select-field-input"
      :value="props.editableValue"
      :aria-label="props.editableLabel"
      :aria-invalid="props.editableInvalid"
      :placeholder="props.editablePlaceholder"
      type="text"
      autocomplete="off"
      spellcheck="false"
      @input="onInput"
      @keydown="emit('editableKeydown', $event)"
    />
    <ChevronDown
      class="select-field-icon"
      :size="14"
      :stroke-width="2"
      aria-hidden="true"
    />
  </span>
</template>

<style scoped>
.select-field {
  --select-height: 30px;
  position: relative;
  display: inline-flex;
  align-items: center;
  flex: none;
  min-width: var(--select-min-width, 0);
}
.select-field select {
  flex: 1 1 auto;
  width: auto;
  min-width: 0;
  height: var(--select-height);
  padding: 0 26px 0 8px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  font-size: var(--font-size-label);
  appearance: none;
  -webkit-appearance: none;
}
.select-field-wide {
  flex: 1 1 auto;
  width: 100%;
}
.select-field-wide select {
  width: 100%;
}
.select-field-md {
  --select-height: var(--tap-min);
}
.select-field-md select {
  padding-left: 10px;
  font-size: var(--font-size-body);
}
.select-field-icon {
  position: absolute;
  top: 50%;
  right: 8px;
  pointer-events: none;
  color: var(--color-muted);
  transform: translateY(-50%);
}
.select-field select:focus {
  outline: none;
  border-color: var(--color-focus);
  box-shadow: inset 0 0 0 1px var(--color-focus);
}
.select-field.is-editable {
  height: var(--select-height);
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-surface);
}
.select-field.is-editable select {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 1;
  width: 30px;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: 0;
  opacity: 0;
  cursor: pointer;
}
.select-field-input {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0 30px 0 8px;
  border: 0;
  border-radius: 0;
  outline: none;
  background: transparent;
  color: var(--color-ink);
  font: inherit;
  font-size: var(--font-size-label);
}
.select-field-md .select-field-input {
  padding-left: 10px;
  font-size: var(--font-size-body);
}
.select-field-input::placeholder {
  color: var(--color-muted);
}
.select-field.is-editable:focus-within {
  border-color: var(--color-focus);
  box-shadow: inset 0 0 0 1px var(--color-focus);
}
.select-field.is-editable select:focus {
  border-color: transparent;
  box-shadow: none;
}
</style>
