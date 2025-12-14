<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, type PropType } from 'vue'
import MonacoEditor from './MonacoEditor.vue'

type Position = {
  x: number
  y: number
}

type Size = {
  width: number
  height: number
}

type ResizeDirection =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'

const props = defineProps({
  title: {
    type: String,
    default: 'floating-code-window.ts',
  },
  language: {
    type: String,
    default: 'ts',
  },
  code: {
    type: String,
    default: () =>
      [
        'const scanlines = () => {',
        '  const seed = Math.random().toFixed(2)',
        '  return `scan(${seed})`',
        '}',
        '',
        'export const neonWindow = {',
        "  title: 'floating-code-window.ts',",
        "  theme: 'synthwave',",
        '  boost() {',
        '    return scanlines()',
        '  }',
        '}',
        '',
      ].join('\n'),
  },
  initialPosition: {
    type: Object as PropType<Position>,
    default: () => ({ x: 48, y: 48 }),
  },
  initialSize: {
    type: Object as PropType<Size>,
    default: () => ({ width: 440, height: 280 }),
  },
  minSize: {
    type: Object as PropType<Size>,
    default: () => ({ width: 320, height: 200 }),
  },
  zIndex: {
    type: Number,
    default: 1,
  },
  canvasZoom: {
    type: Number,
    default: 1,
  },
  isActive: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits<{
  (event: 'focus'): void
  (event: 'update:code', value: string): void
  (event: 'change', value: string): void
}>()

const windowRef = ref<HTMLElement | null>(null)
const position = ref<Position>({ ...props.initialPosition })
const size = ref<Size>({ ...props.initialSize })
const pointerMode = ref<'drag' | 'resize' | null>(null)
const pointerStart = ref({ x: 0, y: 0 })
const baseState = ref({
  x: position.value.x,
  y: position.value.y,
  width: size.value.width,
  height: size.value.height,
})
const resizeDirection = ref<ResizeDirection>('bottom-right')

const codeValue = ref(props.code)
let syncingFromProp = false

const bringToFront = () => emit('focus')

const languageAliases: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  sh: 'shell',
  bash: 'shell',
}

const editorLanguage = computed(() => {
  const key = props.language?.toLowerCase?.() ?? ''
  return languageAliases[key] ?? props.language ?? 'plaintext'
})

const windowStyle = computed(() => ({
  width: `${size.value.width}px`,
  height: `${size.value.height}px`,
  zIndex: props.zIndex,
  transform: `translate3d(${position.value.x}px, ${position.value.y}px, 0)`,
}))

const handleBaseClass =
  'pointer-events-auto absolute z-20 border border-white/35 bg-white/30 shadow-[0_0_12px_rgba(0,221,255,0.35)] backdrop-blur-sm transition hover:bg-white/70 hover:border-white/80'

const headerBaseClass =
  'flex cursor-move items-center justify-between gap-2 border-b border-white/10 bg-linear-to-r from-fuchsia-600/30 via-transparent to-cyan-400/25 px-2 py-1 text-xs uppercase tracking-[0.18em] transition-[opacity,filter] duration-300'

const headerClassList = computed(() => [
  headerBaseClass,
  props.isActive ? 'opacity-100' : 'opacity-45',
])

const resizeHandles: Array<{ direction: ResizeDirection; classes: string }> = [
  {
    direction: 'top-left',
    classes:
      'top-0 left-0 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full cursor-nwse-resize',
  },
  {
    direction: 'top',
    classes:
      'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 h-2 w-10 rounded-full cursor-ns-resize',
  },
  {
    direction: 'top-right',
    classes:
      'top-0 right-0 translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full cursor-nesw-resize',
  },
  {
    direction: 'right',
    classes:
      'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 h-10 w-2 rounded-full cursor-ew-resize',
  },
  {
    direction: 'bottom-right',
    classes:
      'bottom-0 right-0 translate-x-1/2 translate-y-1/2 h-3 w-3 rounded-full cursor-nwse-resize',
  },
  {
    direction: 'bottom',
    classes:
      'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 h-2 w-10 rounded-full cursor-ns-resize',
  },
  {
    direction: 'bottom-left',
    classes:
      'bottom-0 left-0 -translate-x-1/2 translate-y-1/2 h-3 w-3 rounded-full cursor-nesw-resize',
  },
  {
    direction: 'left',
    classes:
      'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-2 rounded-full cursor-ew-resize',
  },
]

const clampPosition = (candidate: Position): Position => ({ ...candidate })

const clampSize = (candidate: Size): Size => ({
  width: Math.max(candidate.width, props.minSize.width),
  height: Math.max(candidate.height, props.minSize.height),
})

const getPointerDelta = (event: PointerEvent) => ({
  x: (event.clientX - pointerStart.value.x) / props.canvasZoom,
  y: (event.clientY - pointerStart.value.y) / props.canvasZoom,
})

const handlePointerMove = (event: PointerEvent) => {
  if (!pointerMode.value) return
  const { x: deltaX, y: deltaY } = getPointerDelta(event)

  if (pointerMode.value === 'drag') {
    position.value = clampPosition({
      x: baseState.value.x + deltaX,
      y: baseState.value.y + deltaY,
    })
  } else if (pointerMode.value === 'resize') {
    let nextX = baseState.value.x
    let nextY = baseState.value.y
    let nextWidth = baseState.value.width
    let nextHeight = baseState.value.height
    const rightEdge = baseState.value.x + baseState.value.width
    const bottomEdge = baseState.value.y + baseState.value.height

    if (resizeDirection.value.includes('right')) {
      const candidateWidth = baseState.value.width + deltaX
      nextWidth = Math.max(candidateWidth, props.minSize.width)
    }

    if (resizeDirection.value.includes('left')) {
      const candidateLeft = baseState.value.x + deltaX
      const maxLeft = rightEdge - props.minSize.width
      const newLeft = Math.min(candidateLeft, maxLeft)
      nextX = newLeft
      nextWidth = rightEdge - newLeft
    }

    if (resizeDirection.value.includes('bottom')) {
      const candidateHeight = baseState.value.height + deltaY
      nextHeight = Math.max(candidateHeight, props.minSize.height)
    }

    if (resizeDirection.value.includes('top')) {
      const candidateTop = baseState.value.y + deltaY
      const maxTop = bottomEdge - props.minSize.height
      const newTop = Math.min(candidateTop, maxTop)
      nextY = newTop
      nextHeight = bottomEdge - newTop
    }

    const clampedSize = clampSize({ width: nextWidth, height: nextHeight })
    size.value = clampedSize
    position.value = clampPosition({ x: nextX, y: nextY })
  }
}

const stopPointerSession = () => {
  pointerMode.value = null
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', stopPointerSession)
}

const startPointerSession = (
  mode: 'drag' | 'resize',
  event: PointerEvent,
  direction?: ResizeDirection,
) => {
  bringToFront()
  pointerMode.value = mode
  if (direction) resizeDirection.value = direction
  pointerStart.value = { x: event.clientX, y: event.clientY }
  baseState.value = {
    x: position.value.x,
    y: position.value.y,
    width: size.value.width,
    height: size.value.height,
  }
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', stopPointerSession, { once: false })
  event.preventDefault()
}

const startDrag = (event: PointerEvent) => startPointerSession('drag', event)
const startResize = (direction: ResizeDirection, event: PointerEvent) =>
  startPointerSession('resize', event, direction)

onBeforeUnmount(() => {
  stopPointerSession()
})

watch(
  () => props.code,
  (value) => {
    if (value === codeValue.value) return
    syncingFromProp = true
    codeValue.value = value
    nextTick(() => {
      syncingFromProp = false
    })
  },
)

watch(codeValue, (value, oldValue) => {
  if (value === oldValue || syncingFromProp) return
  emit('update:code', value)
  emit('change', value)
})

defineExpose({
  windowRef,
  position,
  size,
})
</script>

<template>
  <div
    ref="windowRef"
    class="pointer-events-auto absolute flex flex-col overflow-hidden select-none rounded-(--radius-card,24px) border border-white/15 bg-white/5 text-sm text-white/90 shadow-[0_25px_45px_rgba(6,0,32,0.55)] backdrop-blur-md"
    :style="windowStyle"
    data-window-root
    @pointerdown.capture="bringToFront"
  >
    <header :class="headerClassList" @pointerdown="startDrag">
      <div class="flex items-center gap-2">
        <span
          class="h-2 w-2 rounded-full bg-pink-400 shadow-[0_0_12px_rgba(255,64,209,0.8)]"
        ></span>
        <span class="font-display text-[0.7rem]">{{ title }}</span>
      </div>
      <span class="font-mono text-[0.65rem] text-cyan-200/80">{{ language }}</span>
    </header>

    <div class="relative flex-1 overflow-hidden">
      <div
        class="pointer-events-none absolute inset-0 bg-linear-to-b from-white/5 via-transparent to-white/10"
      ></div>
      <MonacoEditor
        v-model="codeValue"
        :language="editorLanguage"
        class="relative z-10 h-full w-full"
        :options="{
          fontLigatures: true,
          smoothScrolling: true,
          scrollBeyondLastLine: false,
          padding: { top: 18, bottom: 18 },
        }"
        :minimap="false"
        word-wrap="on"
      />
    </div>

    <span
      v-for="handle in resizeHandles"
      :key="handle.direction"
      :class="[handleBaseClass, handle.classes]"
      role="presentation"
      data-resize-handle
      @pointerdown.stop.prevent="(event) => startResize(handle.direction, event)"
    ></span>
  </div>
</template>
