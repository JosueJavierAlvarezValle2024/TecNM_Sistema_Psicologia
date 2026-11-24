<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { UiAlert, UiBasePage, UiButton, UiChip, UiLayout, UiText, UiToast } from '../../../shared/components'
import { getAppointments } from '../api/appointmentsApi'
import AppointmentFormDialog from '../components/AppointmentFormDialog.vue'
import AppointmentList from '../components/AppointmentList.vue'
import StatusChangeDialog from '../components/StatusChangeDialog.vue'
import type { AppointmentResponse, ClosingStatus } from '../types/appointment'
import {
  addDays, dayKeyOf, formatDayHeader, formatLongDate, formatWeekRange, startOfWeek, todayKey,
} from '../utils/clinicTime'

type AgendaMode = 'day' | 'week'

const router = useRouter()
const mode = ref<AgendaMode>('day')
const anchor = ref(todayKey())
const appointments = ref<AppointmentResponse[]>([])
const isLoading = ref(false)
const isNotFound = ref(false)
const hasFailed = ref(false)
const errorMessage = ref('')

const isFormOpen = ref(false)
const isStatusOpen = ref(false)
const statusTarget = ref<AppointmentResponse | null>(null)
const statusValue = ref<ClosingStatus | null>(null)
const toast = ref<{ show: (text: string) => void } | null>(null)

const range = computed(() => {
  if (mode.value === 'day') return { from: anchor.value, to: anchor.value }
  const monday = startOfWeek(anchor.value)
  return { from: monday, to: addDays(monday, 6) }
})
// Solo la primera letra en mayúscula ("Domingo, 22 de noviembre"; "23 al 29 de noviembre de 2026" ya empieza con número).
// No se usa text-transform: capitalize porque pondría mayúscula a cada palabra ("23 Al 29 De Noviembre De 2026").
const capitalizeFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
const periodLabel = computed(() => capitalizeFirst(
  mode.value === 'day' ? formatLongDate(anchor.value) : formatWeekRange(range.value.from)))

// Semana: lunes a viernes; sábado y domingo solo aparecen si tienen citas.
const weekDays = computed(() => {
  const byDay = new Map<string, AppointmentResponse[]>()
  for (const item of appointments.value) {
    const key = dayKeyOf(item.scheduledAt)
    byDay.set(key, [...(byDay.get(key) ?? []), item])
  }
  const today = todayKey()
  return Array.from({ length: 7 }, (_, index) => addDays(range.value.from, index))
    .filter((key, index) => index < 5 || byDay.has(key))
    .map((key) => ({ key, items: byDay.get(key) ?? [], isToday: key === today }))
})

function countLabel(count: number): string {
  return count === 0 ? 'Sin citas' : count === 1 ? '1 cita' : `${count} citas`
}

async function load(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  isNotFound.value = false
  errorMessage.value = ''
  try {
    appointments.value = await getAppointments(range.value.from, range.value.to)
    hasFailed.value = false
  } catch (error) {
    appointments.value = []
    const status = isAxiosError(error) ? error.response?.status : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) isNotFound.value = true
    else if (status !== 401) {
      hasFailed.value = true
      errorMessage.value = 'No fue posible consultar tus citas. Verifica tu conexión e intenta nuevamente.'
    }
  } finally {
    isLoading.value = false
  }
}

function setMode(next: AgendaMode): void {
  if (isLoading.value || mode.value === next) return
  mode.value = next
  void load()
}

function shift(direction: 1 | -1): void {
  if (isLoading.value) return
  anchor.value = addDays(anchor.value, direction * (mode.value === 'day' ? 1 : 7))
  void load()
}

function goToday(): void {
  if (isLoading.value) return
  anchor.value = todayKey()
  void load()
}

function openStatus(appointment: AppointmentResponse, status: ClosingStatus): void {
  statusTarget.value = appointment
  statusValue.value = status
  isStatusOpen.value = true
}

// Al agendar, la agenda salta al día de la cita nueva (en Semana, a la semana que lo contiene).
async function onCreated(appointment: AppointmentResponse): Promise<void> {
  anchor.value = dayKeyOf(appointment.scheduledAt)
  toast.value?.show(`Cita agendada para el ${formatLongDate(anchor.value)}.`)
  await load()
}

async function onStatusDone(): Promise<void> {
  toast.value?.show('Cita actualizada.')
  await load()
}

onMounted(load)
</script>

<template>
  <UiBasePage fluid title="Agenda" description="Consulta y administra tus citas con alumnos.">
    <template v-if="!isNotFound" #actions>
      <UiButton @click="isFormOpen = true">Agendar cita</UiButton>
    </template>

    <UiLayout kind="stack" :aria-busy="isLoading">
      <UiLayout v-if="!isNotFound" kind="row" aria-label="Periodo de la agenda" class="agenda-toolbar">
        <UiChip :pressed="mode === 'day'" :disabled="isLoading" @click="setMode('day')">Día</UiChip>
        <UiChip :pressed="mode === 'week'" :disabled="isLoading" @click="setMode('week')">Semana</UiChip>
        <UiButton variant="secondary" :disabled="isLoading" @click="shift(-1)">Anterior</UiButton>
        <UiButton variant="secondary" :disabled="isLoading" @click="goToday">Hoy</UiButton>
        <UiButton variant="secondary" :disabled="isLoading" @click="shift(1)">Siguiente</UiButton>
        <UiText as="strong" class="agenda-period" aria-live="polite">{{ periodLabel }}</UiText>
      </UiLayout>

      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Consultando tus citas…" />
        <UiAlert v-else-if="isNotFound" tone="warning" title="Ficha no vigente">
          Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.
        </UiAlert>
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>
      <UiButton v-if="hasFailed" variant="secondary" :loading="isLoading" :disabled="isLoading" @click="load">
        Reintentar
      </UiButton>

      <template v-if="!isLoading && !isNotFound && !hasFailed">
        <AppointmentList
          v-if="mode === 'day'"
          :appointments="appointments"
          empty-text="No tienes citas en este periodo."
          @change-status="openStatus"
        />
        <div v-else class="agenda-week" :style="{ '--days': weekDays.length }">
          <section
            v-for="day in weekDays"
            :key="day.key"
            class="agenda-day"
            :class="{ 'is-today': day.isToday }"
            :aria-current="day.isToday ? 'date' : undefined"
          >
            <header class="agenda-day-head">
              <h3>{{ formatDayHeader(day.key) }}</h3>
              <span>{{ countLabel(day.items.length) }}</span>
            </header>
            <AppointmentList :appointments="day.items" @change-status="openStatus" />
          </section>
        </div>
      </template>
    </UiLayout>

    <AppointmentFormDialog v-model="isFormOpen" @created="onCreated" />
    <StatusChangeDialog
      v-model="isStatusOpen"
      :appointment="statusTarget"
      :status="statusValue"
      @done="onStatusDone"
      @refresh="load"
    />
    <UiToast ref="toast" />
  </UiBasePage>
</template>

<style scoped>
.agenda-toolbar { align-items: center; }
.agenda-period { color: var(--color-text-primary); }
.agenda-week { display: grid; grid-template-columns: repeat(var(--days), minmax(0, 1fr)); gap: 16px; align-items: start; }
.agenda-day { display: grid; gap: 12px; align-content: start; min-width: 0; border-top: 1px solid var(--color-border); padding-top: 12px; }
.agenda-day.is-today { border-top: 4px solid var(--color-accent); }
.agenda-day-head { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.agenda-day-head h3 { margin: 0; color: var(--color-text-primary); text-transform: capitalize; }
.agenda-day-head span { color: var(--color-text-muted); font-size: 0.8125rem; }
@media (max-width: 1100px) {
  .agenda-week { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .agenda-week { grid-template-columns: 1fr; }
}
</style>
