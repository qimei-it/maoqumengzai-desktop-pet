<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{ value: string; title?: string }>()
const element = ref<HTMLElement>()
const visible = ref(props.value)
let observer: ResizeObserver | undefined

function update(): void {
  const target = element.value
  if (!target) return
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return
  const style = getComputedStyle(target)
  context.font = style.font
  const width = target.clientWidth
  if (!width || context.measureText(props.value).width <= width) {
    visible.value = props.value
    return
  }
  const chars = Array.from(props.value)
  let left = 0
  let right = chars.length
  while (left < right) {
    const count = Math.ceil((left + right) / 2)
    const start = Math.ceil(count / 2)
    const end = Math.floor(count / 2)
    const candidate = chars.slice(0, start).join('') + '…' + (end ? chars.slice(-end).join('') : '')
    if (context.measureText(candidate).width <= width) left = count
    else right = count - 1
  }
  const start = Math.ceil(left / 2)
  const end = Math.floor(left / 2)
  visible.value = chars.slice(0, start).join('') + '…' + (end ? chars.slice(-end).join('') : '')
}

onMounted(() => {
  observer = new ResizeObserver(update)
  if (element.value) observer.observe(element.value)
  update()
})
watch(() => props.value, async () => {
  await nextTick()
  update()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <span ref="element" :title="title ?? value" :aria-label="title ?? value">{{ visible }}</span>
</template>
