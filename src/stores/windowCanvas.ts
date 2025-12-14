import { defineStore } from 'pinia'
import { ref } from 'vue'

type WindowPosition = {
  x: number
  y: number
}

type WindowSize = {
  width: number
  height: number
}

type WindowConfig = {
  id: number
  title: string
  code: string
  language?: string
  initialPosition?: WindowPosition
  initialSize?: WindowSize
  zIndex: number
}

const synthConfig = `import { boostGradient } from '@/synthwave'

export const skyline = boostGradient({
  palette: ['#ff40d1', '#00ddff', '#ffe066'],
  blur: 42,
  grain: 0.28,
  tempo: 110
})`

const pipelineSnippet = `const floatingWindow = createNeonLayer({
  friction: 0.08,
  spring: 0.22,
  bounds: 'container'
})

floatingWindow.mount('#synth-arena')
floatingWindow.animate()`

const initialWindows: WindowConfig[] = [
  {
    id: 1,
    title: 'synthwave.config.ts',
    code: synthConfig,
    initialPosition: { x: -248, y: -152 },
    zIndex: 1,
  },
  {
    id: 2,
    title: 'pipeline.ts',
    code: pipelineSnippet,
    language: 'js',
    initialPosition: { x: 10, y: 10 },
    initialSize: { width: 380, height: 240 },
    zIndex: 2,
  },
]

export const useWindowCanvasStore = defineStore('windowCanvas', () => {
  const windows = ref<WindowConfig[]>(initialWindows.map((window) => ({ ...window })))
  const zCounter = ref(initialWindows.length)
  const selectedFile = ref('app')

  const updateWindowCode = (id: number, code: string) => {
    windows.value = windows.value.map((window) => (window.id === id ? { ...window, code } : window))
  }

  const focusWindow = (id: number) => {
    zCounter.value += 1
    const nextZ = zCounter.value
    windows.value = windows.value.map((window) =>
      window.id === id ? { ...window, zIndex: nextZ } : window,
    )
  }

  const setSelectedFile = (fileId: string) => {
    selectedFile.value = fileId
  }

  return {
    windows,
    selectedFile,
    focusWindow,
    updateWindowCode,
    setSelectedFile,
  }
})
