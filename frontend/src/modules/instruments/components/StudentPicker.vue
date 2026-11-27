<script setup lang="ts">
import { isAxiosError } from 'axios'
import { onBeforeUnmount, ref } from 'vue'
import { UiButton, UiField } from '../../../shared/components'
import { searchStudents } from '../api/instrumentsApi'
import type { StudentOption } from '../types/instrument'

// Buscador de alumno por matrícula o nombre (solo alumnos vigentes). Mismo comportamiento que el de la agenda:
// mínimo 2 caracteres, espera ~300 ms al escribir y descarta respuestas viejas.
defineProps<{ disabled?: boolean }>()
const selected = defineModel<StudentOption | null>({ default: null })

const query = ref('')
const results = ref<StudentOption[]>([])
const isSearching = ref(false)
const hasSearched = ref(false)
const searchError = ref('')
const searchField = ref<{ focus: () => void } | null>(null)

let searchTimer: ReturnType<typeof setTimeout> | undefined
let searchSeq = 0
onBeforeUnmount(() => clearTimeout(searchTimer))

function onQueryInput(value: string): void {
  query.value = value
  searchError.value = ''
  clearTimeout(searchTimer)
  if (value.trim().length < 2) {
    searchSeq += 1
    results.value = []
    hasSearched.value = false
    isSearching.value = false
    return
  }
  searchTimer = setTimeout(runSearch, 300)
}

async function runSearch(): Promise<void> {
  const seq = ++searchSeq
  isSearching.value = true
  try {
    const found = await searchStudents(query.value.trim())
    if (seq !== searchSeq) return
    results.value = found
    hasSearched.value = true
  } catch (error) {
    if (seq !== searchSeq) return
    results.value = []
    // 401: el interceptor de http.ts redirige al login; aquí no se muestra nada.
    if (!(isAxiosError(error) && error.response?.status === 401))
      searchError.value = 'No fue posible buscar alumnos. Intenta nuevamente.'
  } finally {
    if (seq === searchSeq) isSearching.value = false
  }
}

function choose(student: StudentOption): void {
  selected.value = student
  results.value = []
  query.value = ''
  hasSearched.value = false
}

function onResultsKeydown(event: KeyboardEvent): void {
  const options = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
  const index = options.indexOf(document.activeElement as HTMLButtonElement)
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    options[Math.min(index + 1, options.length - 1)]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (index <= 0) searchField.value?.focus()
    else options[index - 1]?.focus()
  } else if (event.key === 'Escape' && results.value.length) {
    event.preventDefault()
    results.value = []
    searchField.value?.focus()
  }
}

function focusFirstOption(event: Event): void {
  const container = (event.target as HTMLElement).closest('.student-picker')
  container?.querySelector<HTMLButtonElement>('.student-option')?.focus()
}
</script>

<template>
  <div class="student-picker">
    <div v-if="selected" class="student-selected">
      <div>
        <strong>{{ selected.name }}</strong>
        <small>{{ selected.studentNumber }} · {{ selected.programName }}</small>
      </div>
      <UiButton variant="secondary" :disabled="disabled" @click="selected = null">Cambiar</UiButton>
    </div>
    <template v-else>
      <UiField
        id="instrument-student-search"
        ref="searchField"
        :model-value="query"
        label="Alumno"
        hint="Busca por matrícula o nombre (mínimo 2 caracteres)."
        :error="searchError"
        type="search"
        autocomplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-controls="instrument-student-results"
        :aria-expanded="results.length > 0"
        :disabled="disabled"
        @update:model-value="onQueryInput"
        @keydown.down.prevent="focusFirstOption"
      />
      <p v-if="isSearching" class="student-status" role="status">Buscando alumnos…</p>
      <div
        v-if="results.length"
        id="instrument-student-results"
        class="student-results"
        role="listbox"
        aria-label="Resultados de alumnos"
        @keydown="onResultsKeydown"
      >
        <button
          v-for="item in results"
          :key="item.personId"
          type="button"
          role="option"
          aria-selected="false"
          class="student-option"
          @click="choose(item)"
        >
          <strong>{{ item.name }}</strong>
          <small>{{ item.studentNumber }} · {{ item.programName }}</small>
        </button>
      </div>
      <p v-else-if="hasSearched && !isSearching" class="student-status" role="status">
        No se encontraron alumnos vigentes con ese dato.
      </p>
    </template>
  </div>
</template>

<style scoped>
.student-picker { display: grid; gap: 8px; }
.student-selected {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;
  padding: 12px 16px; border: 1px solid var(--color-border); border-radius: 8px;
  background: var(--color-primary-subtle); color: var(--color-text-primary);
}
.student-selected small, .student-option small { display: block; color: var(--color-text-secondary); }
.student-status { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; }
.student-results {
  display: grid; max-height: 220px; overflow-y: auto;
  border: 1px solid var(--color-border-medium); border-radius: 8px; background: var(--color-surface-white);
}
.student-option {
  min-height: 44px; padding: 8px 16px; text-align: left; cursor: pointer;
  border: 0; border-bottom: 1px solid var(--color-border-light);
  background: var(--color-surface-white); color: var(--color-text-primary); font: inherit;
}
.student-option:last-child { border-bottom: 0; }
.student-option:hover, .student-option:focus-visible { background: var(--color-primary-subtle); }
.student-option:focus-visible { outline: 2px solid var(--color-border-focus); outline-offset: -2px; }
</style>
