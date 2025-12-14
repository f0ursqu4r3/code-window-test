<script setup lang="ts">
import { storeToRefs } from 'pinia'
import FileBrowser from './components/FileBrowser.vue'
import WindowCanvas from './components/WindowCanvas.vue'
import { useWindowCanvasStore } from './stores/windowCanvas'

const windowStore = useWindowCanvasStore()
const { windows, selectedFile } = storeToRefs(windowStore)
const { focusWindow, updateWindowCode } = windowStore

const handleFocusWindow = (id: number | string) => {
  focusWindow(Number(id))
}

const handleWindowCodeUpdate = (payload: { id: number | string; code: string }) => {
  updateWindowCode(Number(payload.id), payload.code)
}
</script>

<template>
  <main class="min-h-screen w-full bg-[rgb(var(--color-background))] p-2 text-white flex flex-col">
    <div class="mx-auto flex w-full flex-1 flex-col gap-2">
      <header class="flex flex-col items-center gap-2 text-center">
        <p class="text-xs uppercase tracking-[0.35em] text-cyan-200/75">Ansible</p>
      </header>

      <section class="flex flex-1 gap-2 min-h-[70vh]">
        <div
          class="flex w-full max-w-xs flex-col rounded-2xl border border-white/10 bg-white/5 p-2"
        >
          <h2 class="mb-2 text-sm uppercase tracking-[0.3em] text-white/60">Files</h2>
          <div class="flex-1 overflow-hidden">
            <FileBrowser v-model="selectedFile" class="h-full" />
          </div>
        </div>

        <div class="flex-1 rounded-2xl border border-white/10 bg-white/5 p-2">
          <WindowCanvas
            id="synth-arena"
            class="h-full w-full rounded-xl border border-white/15 bg-[rgba(12,6,40,0.55)]"
            :windows="windows"
            @focus-window="handleFocusWindow"
            @update-window-code="handleWindowCodeUpdate"
          />
        </div>
      </section>
    </div>
  </main>
</template>
