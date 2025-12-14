<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue'

type MonacoModule = typeof import('monaco-editor')
type EditorOptions = import('monaco-editor').editor.IStandaloneEditorConstructionOptions

const props = defineProps({
  modelValue: {
    type: String,
    default: '',
  },
  language: {
    type: String,
    default: 'typescript',
  },
  theme: {
    type: String,
    default: 'vs-dark',
  },
  wordWrap: {
    type: String as PropType<'off' | 'on' | 'wordWrapColumn' | 'bounded'>,
    default: 'off',
  },
  minimap: {
    type: Boolean,
    default: false,
  },
  lineNumbers: {
    type: Boolean,
    default: true,
  },
  readOnly: {
    type: Boolean,
    default: false,
  },
  autoFocus: {
    type: Boolean,
    default: false,
  },
  options: {
    type: Object as PropType<EditorOptions>,
    default: () => ({}),
  },
})

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
  (event: 'change', value: string): void
  (event: 'focus'): void
  (event: 'blur'): void
  (
    event: 'ready',
    payload: { editor: MonacoModule['editor']['IStandaloneCodeEditor']; monaco: MonacoModule },
  ): void
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const editorRef = shallowRef<MonacoModule['editor']['IStandaloneCodeEditor'] | null>(null)
const monacoRef = shallowRef<MonacoModule | null>(null)
const disposables: Array<import('monaco-editor').IDisposable> = []
let resizeObserver: ResizeObserver | null = null
let isApplyingExternalValue = false

const ensureMonaco = async () => {
  if (monacoRef.value) return monacoRef.value
  const monaco = await import('monaco-editor')
  monacoRef.value = monaco
  return monaco
}

const attachResizeObserver = () => {
  if (!containerRef.value || !editorRef.value) return
  resizeObserver = new ResizeObserver(() => {
    editorRef.value?.layout()
  })
  resizeObserver.observe(containerRef.value)
}

const disposeEditor = () => {
  disposables.splice(0, disposables.length).forEach((disposable) => disposable.dispose())
  editorRef.value?.dispose()
  editorRef.value = null
  if (resizeObserver && containerRef.value) {
    resizeObserver.unobserve(containerRef.value)
  }
  resizeObserver?.disconnect()
  resizeObserver = null
}

const updateOptions = () => {
  if (!editorRef.value) return
  editorRef.value.updateOptions({
    wordWrap: props.wordWrap,
    lineNumbers: props.lineNumbers ? 'on' : 'off',
    minimap: { enabled: props.minimap },
    readOnly: props.readOnly,
    ...props.options,
  })
}

const initEditor = async () => {
  if (!containerRef.value || editorRef.value) return
  const monaco = await ensureMonaco()
  editorRef.value = monaco.editor.create(containerRef.value, {
    value: props.modelValue,
    language: props.language,
    theme: props.theme,
    automaticLayout: false,
    wordWrap: props.wordWrap,
    lineNumbers: props.lineNumbers ? 'on' : 'off',
    minimap: { enabled: props.minimap },
    readOnly: props.readOnly,
    ...props.options,
  })

  disposables.push(
    editorRef.value.onDidChangeModelContent(() => {
      if (isApplyingExternalValue) return
      const value = editorRef.value?.getValue() ?? ''
      emit('update:modelValue', value)
      emit('change', value)
    }),
    editorRef.value.onDidFocusEditorWidget(() => emit('focus')),
    editorRef.value.onDidBlurEditorWidget(() => emit('blur')),
  )

  attachResizeObserver()

  if (props.autoFocus) {
    requestAnimationFrame(() => editorRef.value?.focus())
  }

  emit('ready', { editor: editorRef.value, monaco })
}

onMounted(() => {
  initEditor()
})

onBeforeUnmount(() => {
  disposeEditor()
})

watch(
  () => props.modelValue,
  (value) => {
    const editor = editorRef.value
    if (!editor) return
    if (value === editor.getValue()) return
    isApplyingExternalValue = true
    editor.setValue(value ?? '')
    nextTick(() => {
      isApplyingExternalValue = false
    })
  },
)

watch(
  () => props.language,
  (language) => {
    const monaco = monacoRef.value
    const model = editorRef.value?.getModel()
    if (monaco && model && language) {
      monaco.editor.setModelLanguage(model, language)
    }
  },
)

watch(
  () => props.theme,
  (theme) => {
    const monaco = monacoRef.value
    if (monaco && theme) {
      monaco.editor.setTheme(theme)
    }
  },
)

watch(
  [
    () => props.options,
    () => props.wordWrap,
    () => props.lineNumbers,
    () => props.minimap,
    () => props.readOnly,
  ],
  () => updateOptions(),
  { deep: true },
)

defineExpose({
  focus: () => editorRef.value?.focus(),
  layout: () => editorRef.value?.layout(),
  getEditor: () => editorRef.value ?? null,
})
</script>

<template>
  <div class="h-full w-full overflow-hidden">
    <div ref="containerRef" class="h-full w-full"></div>
  </div>
</template>

<style scoped>
:global(.monaco-editor) {
  font-family:
    var(--font-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, 'Courier New', monospace;
  font-size: 0.95rem;
}
</style>
