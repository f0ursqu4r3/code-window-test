<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'

type FileNode = {
  id: string
  name: string
  type: 'file' | 'folder'
  meta?: string
  icon?: string
  children?: FileNode[]
}

const props = defineProps({
  nodes: {
    type: Array as PropType<FileNode[]>,
    default: () => [
      {
        id: 'workspace',
        name: 'editor-test',
        type: 'folder',
        meta: 'workspace',
        children: [
          {
            id: 'src',
            name: 'src',
            type: 'folder',
            children: [
              {
                id: 'components',
                name: 'components',
                type: 'folder',
                children: [
                  {
                    id: 'floating-code',
                    name: 'FloatingCodeWindow.vue',
                    type: 'file',
                    meta: 'component',
                  },
                  { id: 'monaco', name: 'MonacoEditor.vue', type: 'file', meta: 'component' },
                  { id: 'file-browser', name: 'FileBrowser.vue', type: 'file', meta: 'component' },
                ],
              },
              {
                id: 'stores',
                name: 'stores',
                type: 'folder',
                children: [{ id: 'counter', name: 'counter.ts', type: 'file', meta: 'pinia' }],
              },
              { id: 'app', name: 'App.vue', type: 'file', meta: 'entry' },
              { id: 'main', name: 'main.ts', type: 'file', meta: 'bootstrap' },
            ],
          },
          {
            id: 'public',
            name: 'public',
            type: 'folder',
            children: [{ id: 'favicon', name: 'vite.svg', type: 'file' }],
          },
          { id: 'pkg', name: 'package.json', type: 'file', meta: 'config' },
          { id: 'tsconfig', name: 'tsconfig.json', type: 'file', meta: 'ts' },
          { id: 'vite', name: 'vite.config.ts', type: 'file', meta: 'build' },
        ],
      },
    ],
  },
  indent: {
    type: Number,
    default: 20,
  },
  modelValue: {
    type: String,
    default: '',
  },
  title: {
    type: String,
    default: 'File Browser',
  },
})

const emit = defineEmits<{
  (event: 'update:modelValue', nodeId: string): void
  (event: 'select', node: FileNode): void
  (event: 'toggle', payload: { node: FileNode; expanded: boolean }): void
}>()

const isFolder = (node: FileNode) => node.type === 'folder'

const seedExpanded = (nodes: FileNode[], depth = 0, acc = new Set<string>()) => {
  for (const node of nodes) {
    if (isFolder(node) && depth === 0) acc.add(node.id)
    if (node.children?.length) seedExpanded(node.children, depth + 1, acc)
  }
  return acc
}

const expanded = ref(seedExpanded(props.nodes))

watch(
  () => props.nodes,
  (nodes) => {
    expanded.value = seedExpanded(nodes)
  },
  { deep: true },
)

const activeId = computed({
  get: () => props.modelValue,
  set: (value: string) => emit('update:modelValue', value),
})

const isExpanded = (node: FileNode) => expanded.value.has(node.id)

const toggleNode = (node: FileNode) => {
  if (!isFolder(node)) return
  const next = new Set(expanded.value)
  if (next.has(node.id)) {
    next.delete(node.id)
    emit('toggle', { node, expanded: false })
  } else {
    next.add(node.id)
    emit('toggle', { node, expanded: true })
  }
  expanded.value = next
}

const selectNode = (node: FileNode) => {
  activeId.value = node.id
  emit('select', node)
}

const indentStyle = (depth: number) => ({
  paddingLeft: `${depth * props.indent + 16}px`,
})

const visibleNodes = computed(() => {
  const result: Array<{ node: FileNode; depth: number }> = []
  const traverse = (nodes: FileNode[], depth: number) => {
    for (const node of nodes) {
      result.push({ node, depth })
      if (isFolder(node) && node.children?.length && isExpanded(node)) {
        traverse(node.children, depth + 1)
      }
    }
  }
  traverse(props.nodes, 0)
  return result
})

const iconForNode = (node: FileNode) => {
  if (isFolder(node)) return 'folder'
  if (node.name.endsWith('.ts') || node.name.endsWith('.tsx')) return 'ts'
  if (node.name.endsWith('.vue')) return 'vue'
  if (node.name.endsWith('.json')) return 'json'
  return 'file'
}

const iconClass = (node: FileNode) => {
  const base = 'flex h-6 w-6 items-center justify-center rounded-md text-xs'
  if (isFolder(node)) return `${base} bg-white/10 text-amber-200`
  if (node.name.endsWith('.vue')) return `${base} bg-emerald-400/20 text-emerald-200`
  if (node.name.endsWith('.ts')) return `${base} bg-cyan-400/20 text-cyan-200`
  if (node.name.endsWith('.json')) return `${base} bg-fuchsia-400/20 text-fuchsia-200`
  return `${base} bg-white/10 text-white/80`
}

const iconLabel = (node: FileNode) => {
  const icon = iconForNode(node)
  if (icon === 'folder') return '▸'
  if (icon === 'ts') return 'TS'
  if (icon === 'vue') return 'VUE'
  if (icon === 'json') return '{}'
  return '•'
}

const isActive = (node: FileNode) => activeId.value === node.id

const handleKeydown = (event: KeyboardEvent, node: FileNode) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    selectNode(node)
  } else if (event.key === 'ArrowRight' && isFolder(node) && !isExpanded(node)) {
    event.preventDefault()
    toggleNode(node)
  } else if (event.key === 'ArrowLeft' && isFolder(node) && isExpanded(node)) {
    event.preventDefault()
    toggleNode(node)
  }
}
</script>

<template>
  <section
    class="file-browser flex h-full min-h-[320px] w-full flex-col rounded-2xl border border-white/10 bg-white/5 text-sm text-white/90 shadow-[0_35px_90px_rgba(4,0,24,0.45)]"
  >
    <header class="flex items-center justify-between border-b border-white/10 px-4 py-3">
      <div>
        <p class="text-[0.65rem] uppercase tracking-[0.35em] text-cyan-200/70">{{ title }}</p>
        <p class="font-display text-base text-white">Project tree</p>
      </div>
      <span
        class="rounded-full border border-white/10 px-3 py-0.5 text-[0.65rem] uppercase tracking-[0.2em] text-white/70"
      >
        {{ visibleNodes.length }} items
      </span>
    </header>

    <div class="relative flex-1 overflow-auto">
      <div
        class="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/3 via-transparent to-white/5"
      ></div>
      <ul role="tree" aria-label="Project files" class="relative z-10 flex flex-col">
        <li
          v-for="item in visibleNodes"
          :key="item.node.id"
          role="treeitem"
          :aria-expanded="isFolder(item.node) ? String(isExpanded(item.node)) : undefined"
          :style="indentStyle(item.depth)"
          class="pe-3"
        >
          <div
            class="group flex w-full items-center gap-2 rounded-xl px-2 py-1.5 transition"
            :class="
              isActive(item.node)
                ? 'bg-white/15 text-white shadow-[0_10px_25px_rgba(0,0,0,0.35)]'
                : 'text-white/75 hover:bg-white/5'
            "
            tabindex="0"
            @click="selectNode(item.node)"
            @dblclick="isFolder(item.node) && toggleNode(item.node)"
            @keydown="handleKeydown($event, item.node)"
          >
            <button
              v-if="isFolder(item.node)"
              type="button"
              class="flex h-6 w-6 items-center justify-center rounded-md text-xs text-white/60 transition hover:text-white"
              :aria-label="`${isExpanded(item.node) ? 'Collapse' : 'Expand'} ${item.node.name}`"
              @click.stop="toggleNode(item.node)"
            >
              <svg
                viewBox="0 0 16 16"
                class="h-3.5 w-3.5 transition-transform"
                :class="{ 'rotate-90': isExpanded(item.node) }"
              >
                <path
                  d="M4 3l6 5-6 5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <span v-else class="opacity-0" aria-hidden="true">&nbsp;</span>

            <span :class="iconClass(item.node)">{{ iconLabel(item.node) }}</span>
            <span class="flex-1 truncate text-left font-medium">{{ item.node.name }}</span>
            <span
              v-if="item.node.meta"
              class="rounded-full border border-white/15 px-2 py-0.5 text-[0.65rem] uppercase tracking-[0.2em] text-white/70"
            >
              {{ item.node.meta }}
            </span>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
