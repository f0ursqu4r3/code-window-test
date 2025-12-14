<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type PropType } from 'vue'
import { ArrowRight, Crosshair } from 'lucide-vue-next'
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

const canvasHost = ref<HTMLElement | null>(null)

const pan = ref({ x: 0, y: 0 })
const panTarget = ref({ x: 0, y: 0 })
const panStart = ref({ x: 0, y: 0 })
const panOrigin = ref({ x: 0, y: 0 })
const isPanning = ref(false)
const panLerpFactor = 0.18

const applyPan = (next: { x: number; y: number }, immediate = false) => {
  panTarget.value = { ...next }
  if (immediate) {
    pan.value = { ...next }
  }
}

const tickPan = () => {
  if (isPanning.value) return
  const dx = panTarget.value.x - pan.value.x
  const dy = panTarget.value.y - pan.value.y
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
    pan.value = { ...panTarget.value }
    return
  }
  pan.value = {
    x: pan.value.x + dx * panLerpFactor,
    y: pan.value.y + dy * panLerpFactor,
  }
}
const minZoom = 0.1
const maxZoom = 1.0
const zoomStep = 0.1
const zoom = ref(1)
const zoomPercent = computed(() => Math.round(zoom.value * 100))
const canvasHalf = computed(() => props.canvasSize / 2)
const winCenterPoints = computed(() =>
  props.windows.map((win) => ({
    x: (win.initialPosition?.x ?? canvasHalf.value) + (win.initialSize?.width ?? 0) / 2,
    y: (win.initialPosition?.y ?? canvasHalf.value) + (win.initialSize?.height ?? 0) / 2,
  })),
)

const median = (values: number[]) => {
  if (!values.length) return canvasHalf.value
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

const panCenter = computed(() => {
  const points = winCenterPoints.value
  if (!points.length) return { x: canvasHalf.value, y: canvasHalf.value }
  return {
    x: median(points.map((point) => point.x)),
    y: median(points.map((point) => point.y)),
  }
})

const isCentered = computed(
  () => pan.value.x === panCenter.value.x && pan.value.y === panCenter.value.y,
)

type FloatingWindowHandle = {
  windowRef: HTMLElement | null
}

type IndicatorPlacement = {
  id: WindowConfig['id']
  side: 'top' | 'right' | 'bottom' | 'left'
  offset: number
  angle: number
  deltaX: number
  deltaY: number
}

const windowRegistry = new Map<WindowConfig['id'], FloatingWindowHandle>()
const indicators = ref<IndicatorPlacement[]>([])
const activeWindowId = computed<WindowConfig['id'] | null>(() => {
  if (!props.windows.length) return null
  return (
    props.windows.reduce<WindowConfig | null>((current, candidate) => {
      if (!current || candidate.zIndex > current.zIndex) return candidate
      return current
    }, null)?.id ?? null
  )
})

const registerWindowInstance = (id: WindowConfig['id'], instance: FloatingWindowHandle | null) => {
  if (!instance) {
    windowRegistry.delete(id)
  } else {
    windowRegistry.set(id, instance)
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const indicatorPositionStyle = (indicator: IndicatorPlacement) => {
  const offsetPercent = `${indicator.offset}%`
  if (indicator.side === 'top') {
    return { left: offsetPercent, top: '4px', transform: 'translateX(-50%)' }
  }
  if (indicator.side === 'bottom') {
    return { left: offsetPercent, bottom: '4px', transform: 'translateX(-50%)' }
  }
  if (indicator.side === 'right') {
    return { top: offsetPercent, right: '4px', transform: 'translateY(-50%)' }
  }
  return { top: offsetPercent, left: '4px', transform: 'translateY(-50%)' }
}

const updateIndicators = () => {
  const host = canvasHost.value
  if (!host) return
  const hostRect = host.getBoundingClientRect()
  const hostCenterX = hostRect.left + hostRect.width / 2
  const hostCenterY = hostRect.top + hostRect.height / 2
  const nextIndicators: IndicatorPlacement[] = []

  windowRegistry.forEach((instance, id) => {
    const element = instance?.windowRef
    if (!element) return
    const rect = element.getBoundingClientRect()
    const fullyOutside =
      rect.right < hostRect.left ||
      rect.left > hostRect.right ||
      rect.bottom < hostRect.top ||
      rect.top > hostRect.bottom
    if (!fullyOutside) return
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2

    const deltaX = centerX - hostCenterX
    const deltaY = centerY - hostCenterY
    let side: IndicatorPlacement['side']
    let offset: number

    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      side = deltaX > 0 ? 'right' : 'left'
      const raw = ((centerY - hostRect.top) / hostRect.height) * 100
      offset = clamp(raw, 8, 92)
    } else {
      side = deltaY > 0 ? 'bottom' : 'top'
      const raw = ((centerX - hostRect.left) / hostRect.width) * 100
      offset = clamp(raw, 8, 92)
    }

    nextIndicators.push({
      id,
      side,
      offset,
      angle: (Math.atan2(deltaY, deltaX) * 180) / Math.PI,
      deltaX,
      deltaY,
    })
  })

  indicators.value = nextIndicators
}

const centerActiveWindow = () => {
  const host = canvasHost.value
  if (!host) return false
  const activeId = activeWindowId.value
  if (activeId == null) return false
  const element = windowRegistry.get(activeId)?.windowRef
  if (!element) return false

  const hostRect = host.getBoundingClientRect()
  const windowRect = element.getBoundingClientRect()
  const hostCenterX = hostRect.left + hostRect.width / 2
  const hostCenterY = hostRect.top + hostRect.height / 2
  const windowCenterX = windowRect.left + windowRect.width / 2
  const windowCenterY = windowRect.top + windowRect.height / 2

  const isTall = windowRect.height > hostRect.height
  const desiredWindowY = isTall ? windowRect.top + 32 : windowCenterY
  const targetHostY = isTall ? hostRect.top + Math.min(hostRect.height * 0.25, 96) : hostCenterY

  const deltaX = windowCenterX - hostCenterX
  const deltaY = desiredWindowY - targetHostY

  applyPan(
    {
      x: pan.value.x - deltaX,
      y: pan.value.y - deltaY,
    },
    false,
  )
  return true
}

const getWorldPointFromAnchor = (anchor: { x: number; y: number }, currentZoom: number) => {
  const correction = canvasHalf.value * (1 - currentZoom)
  return {
    x: (anchor.x - pan.value.x - correction) / currentZoom,
    y: (anchor.y - pan.value.y - correction) / currentZoom,
  }
}

const setZoom = (nextZoom: number, anchor?: { x: number; y: number }) => {
  const clamped = clamp(nextZoom, minZoom, maxZoom)
  if (anchor && clamped !== zoom.value) {
    const worldPoint = getWorldPointFromAnchor(anchor, zoom.value)
    const newCorrection = canvasHalf.value * (1 - clamped)
    applyPan(
      {
        x: anchor.x - worldPoint.x * clamped - newCorrection,
        y: anchor.y - worldPoint.y * clamped - newCorrection,
      },
      true,
    )
  }
  zoom.value = clamped
  updateIndicators()
}

const stepZoom = (direction: 1 | -1) => {
  setZoom(zoom.value + direction * zoomStep, { x: 0, y: 0 })
}

const handleWheel = (event: WheelEvent) => {
  if (!event.ctrlKey && !event.metaKey) return
  if (!canvasHost.value) return
  event.preventDefault()
  const hostRect = canvasHost.value.getBoundingClientRect()
  const anchor = {
    x: event.clientX - (hostRect.left + hostRect.width / 2),
    y: event.clientY - (hostRect.top + hostRect.height / 2),
  }
  const delta = -event.deltaY * 0.0015
  const factor = 1 + delta
  setZoom(zoom.value * (factor <= 0 ? 0.01 : factor), anchor)
}

let indicatorFrame: number | null = null
let indicatorLoopActive = false
const indicatorLoop = () => {
  if (!indicatorLoopActive) return
  tickPan()
  updateIndicators()
  indicatorFrame = requestAnimationFrame(indicatorLoop)
}

onMounted(() => {
  indicatorLoopActive = true
  indicatorLoop()
})

const canvasTranslateStyle = computed(() => {
  const half = props.canvasSize / 2
  return {
    width: `${props.canvasSize}px`,
    height: `${props.canvasSize}px`,
    transform: `translate3d(calc(-50% + ${half + pan.value.x}px), calc(-50% + ${half + pan.value.y}px), 0)`,
  }
})

const canvasScaleStyle = computed(() => ({
  width: `${props.canvasSize}px`,
  height: `${props.canvasSize}px`,
  transform: `scale(${zoom.value})`,
  transformOrigin: '50% 50%',
}))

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
  applyPan(
    {
      x: panOrigin.value.x + deltaX,
      y: panOrigin.value.y + deltaY,
    },
    true,
  )
  updateIndicators()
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
  if (centerActiveWindow()) return
  applyPan({ x: panCenter.value.x, y: panCenter.value.y })
}

const panToIndicator = (indicator: IndicatorPlacement) => {
  applyPan({
    x: pan.value.x - indicator.deltaX,
    y: pan.value.y - indicator.deltaY,
  })
  emit('focus-window', indicator.id)
}

onBeforeUnmount(() => {
  stopPan()
  indicatorLoopActive = false
  if (indicatorFrame !== null) {
    cancelAnimationFrame(indicatorFrame)
    indicatorFrame = null
  }
})
</script>

<template>
  <section
    ref="canvasHost"
    class="relative isolate overflow-hidden rounded-xl border border-white/15 bg-[rgba(12,6,40,0.55)] p-6 shadow-[0_45px_120px_rgba(4,0,24,0.6)]"
    @pointerdown.capture="startPan"
    @wheel="handleWheel"
  >
    <div class="pointer-events-none absolute inset-0 bg-synth-grid opacity-60"></div>
    <div
      class="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent via-[#ff40d118] to-[#00ddff22]"
    ></div>
    <div class="absolute inset-0">
      <div class="absolute left-1/2 top-1/2 will-change-transform" :style="canvasTranslateStyle">
        <div class="relative" :style="canvasScaleStyle">
          <FloatingCodeWindow
            v-for="window in windows"
            :key="window.id"
            :title="window.title"
            :code="window.code"
            :language="window.language"
            :initial-position="window.initialPosition"
            :initial-size="window.initialSize"
            :z-index="window.zIndex"
            :canvas-zoom="zoom"
            :is-active="window.id === activeWindowId"
            :ref="
              (instance) =>
                registerWindowInstance(window.id, instance as FloatingWindowHandle | null)
            "
            @focus="emit('focus-window', window.id)"
            @update:code="(newCode) => emit('update-window-code', { id: window.id, code: newCode })"
          />
        </div>
      </div>
    </div>
    <div
      v-for="indicator in indicators"
      :key="indicator.id"
      class="pointer-events-none absolute"
      :style="indicatorPositionStyle(indicator)"
    >
      <button
        type="button"
        class="pointer-events-auto flex size-4 items-center justify-center rounded-full text-white/80"
        aria-label="Window is off-screen"
        @pointerdown.stop
        @click.stop.prevent="panToIndicator(indicator)"
      >
        <ArrowRight
          class="h-3.5 w-3.5 text-cyan-200"
          stroke-width="1.75"
          :style="{
            transform: `rotate(${indicator.angle}deg)`,
            shadow: '0 0 8px rgba(0, 255, 255, 0.6)',
          }"
        />
      </button>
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
    <div
      class="pointer-events-auto absolute bottom-5 left-5 flex items-center gap-3 rounded-full border border-white/25 bg-[rgba(6,3,28,0.85)] px-3 py-2 text-[0.65rem] font-semibold uppercase tracking-[0.25em] text-white/80 shadow-[0_20px_55px_rgba(4,0,24,0.65)]"
      @pointerdown.stop
    >
      <button
        type="button"
        class="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 text-white/80 transition hover:text-white"
        aria-label="Zoom out"
        @click.stop.prevent="stepZoom(-1)"
      >
        –
      </button>
      <span class="font-display text-[0.65rem] tracking-[0.35em]">{{ zoomPercent }}%</span>
      <button
        type="button"
        class="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 text-white/80 transition hover:text-white"
        aria-label="Zoom in"
        @click.stop.prevent="stepZoom(1)"
      >
        +
      </button>
    </div>
  </section>
</template>
