<script setup lang="ts">
import { computed, onBeforeUnmount, ref, type PropType } from 'vue'
import { Crosshair } from 'lucide-vue-next'
import FloatingCodeWindow from './FloatingCodeWindow.vue'

type WindowConfig = {
  id: number | string
  title: string
  code: string
  language?: string
  initialPosition?: { x: number; y: number }
  initialSize?: { width: number; height: number }
  zIndex: number
}

const props = defineProps({
  windows: {
    type: Array as PropType<WindowConfig[]>,
    default: () => [],
  },
  canvasSize: {
    type: Number,
    default: 4200,
  },
})

const emit = defineEmits<{
  (event: 'focus-window', id: WindowConfig['id']): void
  (event: 'update-window-code', payload: { id: WindowConfig['id']; code: string }): void
}>()

const pan = ref({ x: 0, y: 0 })
const panStart = ref({ x: 0, y: 0 })
const panOrigin = ref({ x: 0, y: 0 })
const isPanning = ref(false)
const isCentered = computed(() => pan.value.x === 0 && pan.value.y === 0)

const canvasStyle = computed(() => {
  const half = props.canvasSize / 2
  return {
    width: `${props.canvasSize}px`,
    height: `${props.canvasSize}px`,
    transform: `translate3d(calc(-50% + ${half + pan.value.x}px), calc(-50% + ${half + pan.value.y}px), 0)`,
  }
})

const shouldCapturePan = (event: PointerEvent) => {
  if (event.button !== 0) return false
  const target = event.target as HTMLElement | null
  if (!target) return false
  const isWindow = target.closest('[data-window-root]')
  const isHandle = target.closest('[data-resize-handle]')
  return !isWindow && !isHandle
}

const handlePanMove = (event: PointerEvent) => {
  if (!isPanning.value) return
  const deltaX = event.clientX - panStart.value.x
  const deltaY = event.clientY - panStart.value.y
  pan.value = {
    x: panOrigin.value.x + deltaX,
    y: panOrigin.value.y + deltaY,
  }
}

const stopPan = () => {
  if (!isPanning.value) return
  isPanning.value = false
  window.removeEventListener('pointermove', handlePanMove)
  window.removeEventListener('pointerup', stopPan)
}

const startPan = (event: PointerEvent) => {
  if (!shouldCapturePan(event)) return
  isPanning.value = true
  panStart.value = { x: event.clientX, y: event.clientY }
  panOrigin.value = { ...pan.value }
  window.addEventListener('pointermove', handlePanMove)
  window.addEventListener('pointerup', stopPan)
  event.preventDefault()
}

const centerWindows = () => {
  pan.value = { x: 0, y: 0 }
}

onBeforeUnmount(() => {
  stopPan()
})
</script>

<template>
  <section
    class="relative isolate overflow-hidden rounded-xl border border-white/15 bg-[rgba(12,6,40,0.55)] p-6 shadow-[0_45px_120px_rgba(4,0,24,0.6)]"
    @pointerdown.capture="startPan"
  >
    <div class="pointer-events-none absolute inset-0 bg-synth-grid opacity-60"></div>
    <div
      class="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-[#ff40d118] to-[#00ddff22]"
    ></div>
    <div class="absolute inset-0">
      <div class="absolute left-1/2 top-1/2 will-change-transform" :style="canvasStyle">
        <FloatingCodeWindow
          v-for="window in windows"
          :key="window.id"
          :title="window.title"
          :code="window.code"
          :language="window.language"
          :initial-position="window.initialPosition"
          :initial-size="window.initialSize"
          :z-index="window.zIndex"
          @focus="emit('focus-window', window.id)"
          @update:code="(newCode) => emit('update-window-code', { id: window.id, code: newCode })"
        />
      </div>
    </div>
    <button
      type="button"
      class="group pointer-events-auto absolute bottom-5 right-5 flex items-center gap-2 rounded-full border border-white/25 bg-[rgba(6,3,28,0.85)] px-4 py-2 text-[0.65rem] font-semibold uppercase tracking-[0.25em] text-white/80 shadow-[0_20px_55px_rgba(4,0,24,0.65)] transition hover:text-white hover:border-white/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-55"
      :disabled="isCentered"
      aria-label="Center all windows"
      @click.stop="centerWindows"
      @pointerdown.stop
    >
      <Crosshair
        class="h-3.5 w-3.5 text-cyan-200 transition group-hover:text-white"
        stroke-width="1.75"
      />
      <span class="font-display tracking-[0.35em] text-[0.6rem]">Center</span>
    </button>
  </section>
</template>
