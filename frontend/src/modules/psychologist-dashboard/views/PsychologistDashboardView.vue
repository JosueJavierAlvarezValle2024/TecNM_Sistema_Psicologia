<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { UiAlert, UiBadge, UiBasePage, UiButton, UiCard, UiLayout } from '../../../shared/components'
import { AppointmentList, getToday } from '../../appointments'
import type { AppointmentResponse } from '../../appointments'
import { getScreeningSummary } from '../../screenings'
import type { ScreeningSummary } from '../../screenings'
import { getMyProfile } from '../api/psychologistsApi'
import DashboardSummary from '../components/DashboardSummary.vue'
import type { PsychologistResponse } from '../types/psychologist'

type Field = [string, string | null | undefined]
type Section = { id: string; title: string; fields: Field[] }

const router = useRouter()
const profile = ref<PsychologistResponse | null>(null)
const isLoading = ref(false)
const isNotFound = ref(false)
const errorMessage = ref('')
const todayAppointments = ref<AppointmentResponse[]>([])
const isLoadingToday = ref(false)
const todayError = ref('')
const summary = ref<ScreeningSummary | null>(null)
const isLoadingSummary = ref(false)
const summaryError = ref('')
const isBusy = computed(() => isLoading.value || isLoadingToday.value || isLoadingSummary.value)
const todayPending = computed(() => todayAppointments.value.filter((item) => item.status === 'Scheduled').length)

const NOT_REGISTERED = 'No registrado'
const display = (value: Field[1]): string => (value ? value : NOT_REGISTERED)

function civilDate(value: string | null): string | null {
  if (!value) return null
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

const sections = computed<Section[]>(() => {
  if (!profile.value) return []
  const p = profile.value
  return [
    { id: 'professional', title: 'Ficha profesional', fields: [
      ['Cédula profesional', p.licenseNumber], ['Especialidad', p.specialty],
      ['Correo institucional', p.institutionalEmail],
    ] },
    { id: 'institutional', title: 'Datos institucionales', fields: [
      ['Número de empleado', p.employee.employeeNumber], ['Puesto', p.employee.jobTitle],
      ['Departamento', p.employee.department.name], ['Fecha de ingreso', civilDate(p.employee.hireDate)],
    ] },
  ]
})

async function loadProfile(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  isNotFound.value = false
  errorMessage.value = ''
  try {
    profile.value = await getMyProfile()
  } catch (error) {
    profile.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) isNotFound.value = true
    else if (status !== 401)
      errorMessage.value = 'No fue posible consultar tu ficha. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoading.value = false
  }
}

// Las citas de hoy se consultan aparte de la ficha: si una falla, la otra se muestra igual.
// 401, 403 y 404 ya los atiende la consulta de la ficha (login, redirección y aviso).
async function loadToday(): Promise<void> {
  if (isLoadingToday.value) return
  isLoadingToday.value = true
  todayError.value = ''
  try {
    todayAppointments.value = await getToday()
  } catch (error) {
    todayAppointments.value = []
    const status = isAxiosError(error) ? error.response?.status : undefined
    if (status !== 401 && status !== 403 && status !== 404)
      todayError.value = 'No fue posible consultar tus citas de hoy. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoadingToday.value = false
  }
}

// Contadores de tamizaje (Fase 5): consulta aparte; si falla, el resto del panel se muestra igual.
async function loadSummary(): Promise<void> {
  if (isLoadingSummary.value) return
  isLoadingSummary.value = true
  summaryError.value = ''
  try {
    summary.value = await getScreeningSummary()
  } catch (error) {
    summary.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    if (status !== 401 && status !== 403 && status !== 404)
      summaryError.value = 'No fue posible consultar el resumen de tamizajes. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoadingSummary.value = false
  }
}

async function refresh(): Promise<void> {
  await Promise.all([loadProfile(), loadToday(), loadSummary()])
}

onMounted(refresh)
</script>

<template>
  <UiBasePage
    fluid
    :title="profile ? profile.name : 'Panel del psicólogo'"
    :description="profile ? `Panel del psicólogo · ${profile.employee.department.name}` : 'Consulta tu ficha profesional.'"
  >
    <template #actions>
      <UiButton variant="secondary" :loading="isBusy" :disabled="isBusy" @click="refresh">
        {{ errorMessage || todayError || summaryError ? 'Reintentar' : 'Actualizar información' }}
      </UiButton>
    </template>
    <UiLayout kind="stack" :aria-busy="isLoading">
      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Consultando tu ficha profesional…" />
        <UiAlert v-else-if="isNotFound" tone="warning" title="Ficha no vigente">
          Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.
        </UiAlert>
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>
      <section v-if="!isNotFound" id="summary" class="summary-section" aria-labelledby="summary-title" :aria-busy="isLoadingSummary">
        <h2 id="summary-title" class="summary-title">Resumen</h2>
        <UiAlert v-if="isLoadingSummary && !summary" tone="info" title="Consultando el resumen…" />
        <UiAlert v-else-if="summaryError" tone="danger" :title="summaryError" />
        <DashboardSummary
          :summary="summary"
          :today-total="isLoadingToday || todayError ? null : todayAppointments.length"
          :today-pending="todayPending"
        />
      </section>
      <UiCard v-if="!isNotFound" id="today" title="Citas de hoy">
        <UiAlert v-if="isLoadingToday" tone="info" title="Consultando tus citas…" />
        <UiAlert v-else-if="todayError" tone="danger" :title="todayError" />
        <AppointmentList v-else :appointments="todayAppointments" readonly empty-text="No tienes citas para hoy." />
        <UiButton variant="secondary" @click="router.push({ name: 'agenda' })">Ver agenda</UiButton>
      </UiCard>
      <template v-if="profile && !isLoading">
        <UiLayout kind="row" aria-label="Estado de la ficha">
          <UiBadge tone="info">Psicólogo(a)</UiBadge>
          <UiBadge tone="success">Ficha vigente</UiBadge>
        </UiLayout>
        <UiCard v-for="section in sections" :id="section.id" :key="section.id" :title="section.title">
          <dl class="identity-list">
            <div v-for="[label, value] in section.fields" :key="label">
              <dt>{{ label }}</dt>
              <dd :class="{ 'is-empty': !value }">{{ display(value) }}</dd>
            </div>
          </dl>
        </UiCard>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.summary-section { display: grid; gap: 12px; }
.summary-title { margin: 0; color: var(--color-text-primary); font-size: 1.125rem; }
.identity-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 0; }
.identity-list > div { min-width: 0; padding: 12px 16px; border-top: 1px solid var(--color-border-light); }
.identity-list dt { color: var(--color-gray-600); font-size: 0.875rem; }
.identity-list dd { margin: 4px 0 0; color: var(--color-text-primary); overflow-wrap: anywhere; }
.identity-list dd.is-empty { color: var(--color-text-muted); }
@media (max-width: 640px) {
  .identity-list { grid-template-columns: 1fr; }
}
</style>
