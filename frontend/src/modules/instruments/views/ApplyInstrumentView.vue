<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UiAlert, UiBasePage, UiButton, UiCard, UiField, UiLayout } from '../../../shared/components'
import { applyAssessment } from '../../student-assessments'
import type { ApplyAssessmentRequest } from '../../student-assessments'
import { getInstrument, getStudentAppointmentsOn } from '../api/instrumentsApi'
import AssistSubstanceBlock from '../components/AssistSubstanceBlock.vue'
import ItemQuestion from '../components/ItemQuestion.vue'
import StudentPicker from '../components/StudentPicker.vue'
import type { InstrumentDetail, InstrumentItem, StudentAppointment, StudentOption } from '../types/instrument'
import { clinicToday, formatTimeRange, newRequestId } from '../utils/clinic'

const route = useRoute()
const router = useRouter()

const detail = ref<InstrumentDetail | null>(null)
const isLoading = ref(false)
const isNotFound = ref(false)
const noProfile = ref(false)
const errorMessage = ref('')

const student = ref<StudentOption | null>(null)
const todayAppointments = ref<StudentAppointment[]>([])
const appointmentId = ref('')
const answers = reactive<Record<number, number | undefined>>({})
const substanceAnswers = reactive<Record<string, Record<number, number | undefined>>>({})
const functional = ref<number | null>(null)
const traumaticEvent = ref('')
const notes = ref('')
const isSubmitting = ref(false)
const formMessage = ref('')
// Un solo identificador por formulario: si se reintenta (doble clic, error de red), el servidor
// devuelve la misma aplicación y no guarda otra.
const requestId = newRequestId()

// Pregunta funcional de GAD-7 (plan 3.1). Opcional y no suma al puntaje; no es parte del catálogo de ítems.
const functionalItem: InstrumentItem = {
  itemNumber: 8,
  questionText: '¿Qué tan difícil ha sido realizar tus actividades?',
  subscale: null,
  isCritical: false,
  options: [
    { value: 0, label: 'Nada' }, { value: 1, label: 'Algo' }, { value: 2, label: 'Muy' }, { value: 3, label: 'Extremadamente' },
  ],
}

const isAssist = computed(() => detail.value?.instrumentType === 'Matrix')
const isCries = computed(() => detail.value?.code === 'CRIES8')
const isGad7 = computed(() => detail.value?.code === 'GAD7')

// Progreso: en ASSIST-A solo cuentan las preguntas que corresponden según P1 de cada sustancia.
const progress = computed(() => {
  const items = detail.value?.items ?? []
  if (!isAssist.value) {
    return { answered: items.filter((item) => answers[item.itemNumber] !== undefined).length, total: items.length }
  }
  let answered = 0
  let total = 0
  for (const substance of detail.value?.substances ?? []) {
    const given = substanceAnswers[substance.name] ?? {}
    const required = given[1] === 1 ? items : items.filter((item) => item.itemNumber === 1)
    total += required.length
    answered += required.filter((item) => given[item.itemNumber] !== undefined).length
  }
  return { answered, total }
})

const missingText = computed(() => {
  const parts: string[] = []
  const missing = progress.value.total - progress.value.answered
  if (missing === 1) parts.push('Falta 1 pregunta.')
  else if (missing > 1) parts.push(`Faltan ${missing} preguntas.`)
  if (isCries.value && !traumaticEvent.value.trim()) parts.push('Describe el evento traumático.')
  return parts.join(' ')
})
const canSubmit = computed(() => student.value !== null && !missingText.value)

const appointmentOptions = computed(() => [
  { value: '', label: 'Sin cita' },
  ...todayAppointments.value.map((item) => ({
    value: item.id, label: `${formatTimeRange(item.scheduledAt, item.durationMin)} · ${item.reason}`,
  })),
])

async function load(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  isNotFound.value = false
  noProfile.value = false
  errorMessage.value = ''
  try {
    const loaded = await getInstrument(String(route.params.code))
    for (const substance of loaded.substances) substanceAnswers[substance.name] = {}
    detail.value = loaded
  } catch (error) {
    detail.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    const apiMessage = isAxiosError(error) ? (error.response?.data as { message?: string } | undefined)?.message : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404 && apiMessage?.includes('ficha')) noProfile.value = true
    else if (status === 404) isNotFound.value = true
    else if (status !== 401)
      errorMessage.value = 'No fue posible cargar el instrumento. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoading.value = false
  }
}

// Al elegir alumno se buscan sus citas de hoy (opcionales). Si falla, la aplicación sigue siendo posible sin cita.
let appointmentsSeq = 0
watch(student, async (selected) => {
  const seq = ++appointmentsSeq
  appointmentId.value = ''
  todayAppointments.value = []
  if (!selected) return
  try {
    const found = await getStudentAppointmentsOn(clinicToday(), selected.personId)
    if (seq === appointmentsSeq) todayAppointments.value = found.filter((item) => item.status !== 'Cancelled')
  } catch {
    /* sin cita relacionada */
  }
})

function setAnswer(itemNumber: number, value: number | null): void {
  if (value !== null) answers[itemNumber] = value
}

function setSubstanceAnswer(substance: string, itemNumber: number, value: number): void {
  const given = (substanceAnswers[substance] ??= {})
  given[itemNumber] = value
  // Si P1 pasa a "No", se borran P2 a P7: el servidor las rechazaría.
  if (itemNumber === 1 && value === 0) {
    for (const key of Object.keys(given).map(Number)) if (key !== 1) delete given[key]
  }
}

function defined(values: Record<number, number | undefined>, prefix = ''): Record<string, number> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined).map(([key, value]) => [`${prefix}${key}`, value as number]))
}

function buildRequest(): ApplyAssessmentRequest {
  const request: ApplyAssessmentRequest = {
    requestId, instrumentCode: detail.value!.code, studentId: student.value!.personId,
  }
  if (appointmentId.value) request.appointmentId = appointmentId.value
  if (isAssist.value) {
    request.substanceAnswers = Object.fromEntries(
      detail.value!.substances.map((substance) => [substance.name, defined(substanceAnswers[substance.name] ?? {}, 'P')]))
  } else {
    request.answers = defined(answers)
  }
  if (isGad7.value && functional.value !== null) request.functionalDifficulty = functional.value
  if (isCries.value) request.traumaticEvent = traumaticEvent.value.trim()
  if (notes.value.trim()) request.notes = notes.value.trim()
  return request
}

async function submit(): Promise<void> {
  if (isSubmitting.value || !canSubmit.value) return
  isSubmitting.value = true
  formMessage.value = ''
  try {
    const saved = await applyAssessment(buildRequest())
    await router.push({ name: 'assessment-result', params: { id: saved.id } })
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined
    const apiMessage = isAxiosError(error) ? (error.response?.data as { message?: string } | undefined)?.message : undefined
    // 401: el interceptor de http.ts redirige al login; aquí no se muestra nada.
    if (status === 400) formMessage.value = apiMessage ?? 'Revisa las respuestas e intenta nuevamente.'
    else if (status === 404) formMessage.value = apiMessage ?? 'Tu cuenta no tiene una ficha de psicólogo vigente.'
    else if (status !== 401) formMessage.value = 'No fue posible guardar la aplicación. Intenta nuevamente.'
  } finally {
    isSubmitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <UiBasePage
    fluid
    :title="detail ? detail.name : 'Aplicar instrumento'"
    :description="detail
      ? [detail.population && `Población: ${detail.population}`, detail.evalPeriod && `Periodo: ${detail.evalPeriod}`].filter(Boolean).join(' · ') || 'Responde las preguntas para calcular el resultado.'
      : 'Elige un alumno y responde el instrumento.'"
  >
    <template #actions>
      <UiButton variant="secondary" :disabled="isSubmitting" @click="router.push({ name: 'instruments' })">
        Volver a instrumentos
      </UiButton>
    </template>

    <UiLayout kind="stack" :aria-busy="isLoading || isSubmitting">
      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Cargando instrumento…" />
        <UiAlert v-else-if="noProfile" tone="warning" title="Ficha no vigente">
          Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.
        </UiAlert>
        <UiAlert v-else-if="isNotFound" tone="warning" title="El instrumento no existe." />
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>
      <UiButton v-if="errorMessage" variant="secondary" :loading="isLoading" :disabled="isLoading" @click="load">
        Reintentar
      </UiButton>

      <template v-if="detail">
        <UiCard title="Alumno">
          <UiLayout kind="stack">
            <StudentPicker v-model="student" :disabled="isSubmitting" />
            <UiField
              v-if="student && todayAppointments.length"
              v-model="appointmentId"
              as="select"
              label="Cita relacionada (opcional)"
              :options="appointmentOptions"
              :disabled="isSubmitting"
            />
          </UiLayout>
        </UiCard>

        <form v-if="student" class="apply-form" novalidate :aria-busy="isSubmitting" @submit.prevent="submit">
          <UiLayout kind="stack">
            <UiCard v-if="isCries" title="Evento traumático">
              <UiField
                v-model="traumaticEvent"
                as="textarea"
                label="Describe el evento traumático"
                rows="3"
                maxlength="1000"
                :disabled="isSubmitting"
                required
              />
            </UiCard>

            <template v-if="isAssist">
              <AssistSubstanceBlock
                v-for="substance in detail.substances"
                :key="substance.name"
                :substance="substance.name"
                :items="detail.items"
                :model-value="substanceAnswers[substance.name] ?? {}"
                :disabled="isSubmitting"
                @answer="(itemNumber, value) => setSubstanceAnswer(substance.name, itemNumber, value)"
              />
            </template>
            <UiCard v-else title="Preguntas">
              <UiLayout kind="stack">
                <ItemQuestion
                  v-for="item in detail.items"
                  :key="item.itemNumber"
                  :instrument-code="detail.code"
                  :item="item"
                  :label="`${item.itemNumber}.`"
                  :name="`item-${item.itemNumber}`"
                  :model-value="answers[item.itemNumber] ?? null"
                  :disabled="isSubmitting"
                  @update:model-value="(value) => setAnswer(item.itemNumber, value)"
                />
              </UiLayout>
            </UiCard>

            <UiCard v-if="isGad7" title="Pregunta funcional (opcional)">
              <UiLayout kind="stack">
                <p class="apply-note">No suma al puntaje.</p>
                <ItemQuestion
                  instrument-code="GAD7"
                  :item="functionalItem"
                  label=""
                  name="item-functional"
                  :model-value="functional"
                  :disabled="isSubmitting"
                  @update:model-value="(value) => (functional = value)"
                />
              </UiLayout>
            </UiCard>

            <UiField v-model="notes" as="textarea" label="Notas (opcional)" rows="3" maxlength="2000" :disabled="isSubmitting" />

            <p class="apply-progress" aria-live="polite">
              Respondidas {{ progress.answered }} de {{ progress.total }}.
              <span v-if="missingText">{{ missingText }}</span>
            </p>
            <UiAlert v-if="formMessage" tone="danger" :title="formMessage" />
            <UiLayout kind="row">
              <UiButton type="submit" :loading="isSubmitting" :disabled="isSubmitting || !canSubmit">
                {{ isSubmitting ? 'Guardando…' : 'Guardar y calcular resultado' }}
              </UiButton>
            </UiLayout>
          </UiLayout>
        </form>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.apply-progress { margin: 0; color: var(--color-text-secondary); }
.apply-note { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; }
</style>
