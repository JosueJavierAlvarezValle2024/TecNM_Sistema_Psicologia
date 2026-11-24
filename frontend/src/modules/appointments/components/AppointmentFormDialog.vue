<script setup lang="ts">
import { isAxiosError } from 'axios'
import { onBeforeUnmount, ref, watch } from 'vue'
import { UiAlert, UiButton, UiField, UiLayout } from '../../../shared/components'
import { createAppointment, searchStudents } from '../api/appointmentsApi'
import type { AppointmentResponse, StudentSearchResult } from '../types/appointment'
import { todayKey } from '../utils/clinicTime'
import AppointmentDialog from './AppointmentDialog.vue'

const model = defineModel<boolean>({ default: false })
// Devuelve la cita creada para que la agenda pueda mostrar el día en que quedó.
const emit = defineEmits<{ created: [appointment: AppointmentResponse] }>()

const durationOptions = [
  { value: '30', label: '30 minutos' },
  { value: '45', label: '45 minutos' },
  { value: '60', label: '60 minutos' },
  { value: '90', label: '90 minutos' },
]

const query = ref('')
const results = ref<StudentSearchResult[]>([])
const selected = ref<StudentSearchResult | null>(null)
const isSearching = ref(false)
const hasSearched = ref(false)
const searchError = ref('')
const date = ref('')
const time = ref('')
const duration = ref('60')
const reason = ref('')
const studentError = ref('')
const dateError = ref('')
const timeError = ref('')
const reasonError = ref('')
const formMessage = ref('')
const isSubmitting = ref(false)
const minDate = ref(todayKey())
const searchField = ref<{ focus: () => void } | null>(null)

let searchTimer: ReturnType<typeof setTimeout> | undefined
let searchSeq = 0

function reset(): void {
  clearTimeout(searchTimer)
  searchSeq += 1
  query.value = ''
  results.value = []
  selected.value = null
  isSearching.value = false
  hasSearched.value = false
  searchError.value = ''
  minDate.value = todayKey()
  date.value = minDate.value
  time.value = ''
  duration.value = '60'
  reason.value = ''
  studentError.value = dateError.value = timeError.value = reasonError.value = formMessage.value = ''
}

watch(model, (open) => {
  if (open) reset()
  else clearTimeout(searchTimer)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

function onQueryInput(value: string): void {
  query.value = value
  studentError.value = ''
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

// Cada búsqueda lleva un número; si llega una respuesta vieja se descarta.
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
    if (!(isAxiosError(error) && error.response?.status === 401))
      searchError.value = 'No fue posible buscar alumnos. Intenta nuevamente.'
  } finally {
    if (seq === searchSeq) isSearching.value = false
  }
}

function choose(student: StudentSearchResult): void {
  selected.value = student
  results.value = []
  query.value = ''
  hasSearched.value = false
  studentError.value = ''
}

function clearStudent(): void {
  selected.value = null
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
    // Cierra solo la lista, no el diálogo.
    event.stopPropagation()
    event.preventDefault()
    results.value = []
    searchField.value?.focus()
  }
}

function focusFirstOption(event: Event): void {
  const container = (event.target as HTMLElement).closest('.student-picker')
  container?.querySelector<HTMLButtonElement>('.student-option')?.focus()
}

function validate(): boolean {
  studentError.value = selected.value ? '' : 'Selecciona un alumno.'
  dateError.value = !date.value ? 'Indica la fecha.' : date.value < minDate.value ? 'La fecha no puede ser anterior a hoy.' : ''
  timeError.value = !time.value ? 'Indica la hora.' : Number(time.value.split(':')[1]) % 15 !== 0 ? 'Usa múltiplos de 15 minutos.' : ''
  reasonError.value = !reason.value.trim() ? 'Escribe el motivo de la cita.' : reason.value.length > 500 ? 'El motivo no puede exceder 500 caracteres.' : ''
  return !(studentError.value || dateError.value || timeError.value || reasonError.value)
}

async function submit(): Promise<void> {
  if (isSubmitting.value) return
  formMessage.value = ''
  if (!validate()) {
    formMessage.value = 'Completa los campos señalados.'
    return
  }
  isSubmitting.value = true
  try {
    const created = await createAppointment({
      studentId: selected.value!.personId,
      date: date.value,
      time: time.value,
      durationMin: Number(duration.value),
      reason: reason.value.trim(),
    })
    model.value = false
    emit('created', created)
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined
    const apiMessage = isAxiosError(error) ? (error.response?.data as { message?: string } | undefined)?.message : undefined
    // 401: el interceptor de http.ts redirige al login; aquí no se muestra nada.
    if (status === 409) formMessage.value = apiMessage ?? 'Ya tienes una cita en ese horario.'
    else if (status === 400) formMessage.value = apiMessage ?? 'Revisa los datos e intenta nuevamente.'
    else if (status === 404) formMessage.value = apiMessage ?? 'Tu cuenta no tiene una ficha de psicólogo vigente.'
    else if (status !== 401) formMessage.value = 'No fue posible agendar la cita. Intenta nuevamente.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <AppointmentDialog v-model="model" title="Agendar cita" class="appointment-dialog" :busy="isSubmitting">
    <form class="ui-form" novalidate :aria-busy="isSubmitting" @submit.prevent="submit">
      <div class="student-picker">
        <div v-if="selected" class="student-selected">
          <div>
            <strong>{{ selected.name }}</strong>
            <small>{{ selected.studentNumber }} · {{ selected.programName }}</small>
          </div>
          <UiButton variant="secondary" :disabled="isSubmitting" @click="clearStudent">Cambiar</UiButton>
        </div>
        <template v-else>
          <UiField
            id="student-search"
            ref="searchField"
            :model-value="query"
            label="Alumno"
            hint="Busca por matrícula o nombre (mínimo 2 caracteres)."
            :error="studentError || searchError"
            type="search"
            autocomplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-controls="student-results"
            :aria-expanded="results.length > 0"
            :disabled="isSubmitting"
            @update:model-value="onQueryInput"
            @keydown.down.prevent="focusFirstOption"
          />
          <p v-if="isSearching" class="student-status" role="status">Buscando alumnos…</p>
          <div
            v-if="results.length"
            id="student-results"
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
        <span v-if="selected && studentError" class="error">{{ studentError }}</span>
      </div>

      <UiLayout kind="fields">
        <UiField v-model="date" label="Fecha" type="date" :min="minDate" :error="dateError" :disabled="isSubmitting" required />
        <UiField v-model="time" label="Hora" type="time" step="900" :error="timeError" :disabled="isSubmitting" required />
        <UiField v-model="duration" as="select" label="Duración" :options="durationOptions" :disabled="isSubmitting" />
      </UiLayout>
      <UiField
        v-model="reason"
        as="textarea"
        label="Motivo"
        rows="3"
        maxlength="500"
        :error="reasonError"
        :disabled="isSubmitting"
        required
      />
      <UiAlert v-if="formMessage" tone="danger" :title="formMessage" />
    </form>
    <template #actions>
      <UiButton variant="secondary" :disabled="isSubmitting" @click="model = false">Cancelar</UiButton>
      <UiButton :loading="isSubmitting" :disabled="isSubmitting" @click="submit">
        {{ isSubmitting ? 'Agendando…' : 'Agendar cita' }}
      </UiButton>
    </template>
  </AppointmentDialog>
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
