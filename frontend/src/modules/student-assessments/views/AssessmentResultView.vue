<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UiAlert, UiBadge, UiBasePage, UiButton, UiCard, UiDisclosure, UiLayout } from '../../../shared/components'
import { getAssessment } from '../api/assessmentsApi'
import CriticalAlert from '../components/CriticalAlert.vue'
import ScoreBar from '../components/ScoreBar.vue'
import ScreeningNotice from '../components/ScreeningNotice.vue'
import type { AssessmentResponse } from '../types/assessment'
import { criticalCopy, formatDateTime, riskLabel, riskTone } from '../utils/riskTone'

const route = useRoute()
const router = useRouter()
const assessment = ref<AssessmentResponse | null>(null)
const isLoading = ref(false)
const isNotFound = ref(false)
const errorMessage = ref('')

// Textos fijos del plan (secciones 3.1, 3.3 y 3.5). Son información, no cálculo.
const cutOffNotes: Record<string, string> = { GAD7: 'Punto de corte: ≥10', CRIES8: 'Punto de corte validado: 17' }
const assistCutOffs = 'Alcohol: Bajo 0–10 · Moderado 11–26 · Alto ≥27. Otras sustancias: Bajo 0–3 · Moderado 4–26 · Alto ≥27.'

const copy = computed(() => (assessment.value ? criticalCopy(assessment.value.instrument.code) : null))
const tone = computed(() => (assessment.value ? riskTone(assessment.value.riskLevel) : 'info'))
const isAssist = computed(() => assessment.value?.instrument.code === 'ASSISTA')
// Volver a los resultados según el origen: importada → historial del alumno en Tamizajes; en consulta → instrumentos.
const backTarget = computed(() => {
  if (!assessment.value) return null
  return assessment.value.source === 'Import'
    ? { label: 'Volver al historial de tamizaje', to: { name: 'screening-student', params: { studentId: assessment.value.student.personId } } }
    : { label: 'Volver a aplicaciones recientes', to: { name: 'instruments' } }
})
const itemLabel = (number: number): string => (isAssist.value ? `P${number}` : `${number}.`)

// Respuestas: en ASSIST-A van agrupadas por sustancia; en los demás, una sola lista.
const answerGroups = computed(() => {
  if (!assessment.value) return []
  const groups = new Map<string, AssessmentResponse['answers']>()
  for (const answer of assessment.value.answers) {
    const key = answer.substance ?? ''
    groups.set(key, [...(groups.get(key) ?? []), answer])
  }
  return [...groups.entries()].map(([title, answers]) => ({ title, answers }))
})

async function load(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  isNotFound.value = false
  errorMessage.value = ''
  try {
    assessment.value = await getAssessment(String(route.params.id))
  } catch (error) {
    assessment.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) isNotFound.value = true
    else if (status !== 401)
      errorMessage.value = 'No fue posible consultar el resultado. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoading.value = false
  }
}

onMounted(load)
</script>

<template>
  <UiBasePage
    fluid
    :title="assessment ? assessment.instrument.name : 'Resultado'"
    :description="assessment
      ? `${assessment.student.name} · ${assessment.student.studentNumber} · ${formatDateTime(assessment.appliedAt)}`
      : 'Resultado de la aplicación de un instrumento.'"
  >
    <template #actions>
      <UiLayout kind="row" class="header-actions">
        <UiButton v-if="backTarget" variant="secondary" @click="router.push(backTarget.to)">{{ backTarget.label }}</UiButton>
        <UiButton @click="router.push({ name: 'instruments' })">
          {{ assessment ? 'Aplicar otro instrumento' : 'Volver a instrumentos' }}
        </UiButton>
      </UiLayout>
    </template>

    <UiLayout kind="stack" :aria-busy="isLoading">
      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Cargando resultado…" />
        <UiAlert v-else-if="isNotFound" tone="warning" title="No encontramos este resultado." />
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>
      <UiButton v-if="errorMessage" variant="secondary" :loading="isLoading" :disabled="isLoading" @click="load">
        Reintentar
      </UiButton>

      <template v-if="assessment && copy">
        <!-- La alerta crítica va primero y no se puede cerrar ni omitir. -->
        <CriticalAlert v-if="assessment.criticalFlag" :title="copy.title">
          <p>{{ assessment.criticalDetails }}</p>
          <p>{{ copy.guidance }}</p>
        </CriticalAlert>
        <UiAlert
          v-if="assessment.instrument.code === 'ASQA' && assessment.riskLevel === 'Positivo'"
          tone="warning"
          title="ASQ-A positivo: evaluación clínica el mismo día."
        />
        <!-- Fase 3B: origen de una aplicación importada desde el formulario de tamizaje. -->
        <div v-if="assessment.source === 'Import'" class="origin">
          <ScreeningNotice />
          <p class="note">
            Origen: formulario de tamizaje respondido el {{ formatDateTime(assessment.submittedAt ?? assessment.appliedAt) }}<template v-if="assessment.semester"> · semestre {{ assessment.semester }}</template><template v-if="assessment.importedBy"> · importado por {{ assessment.importedBy }}</template>.
          </p>
        </div>

        <UiCard title="Resultado">
          <UiLayout kind="stack">
            <UiLayout kind="row">
              <UiBadge :tone="tone">{{ riskLabel(assessment.riskLevel) }}</UiBadge>
              <span v-if="cutOffNotes[assessment.instrument.code]" class="note">{{ cutOffNotes[assessment.instrument.code] }}</span>
            </UiLayout>
            <template v-if="assessment.totalScore !== null && assessment.instrument.maxScore !== null">
              <p class="score-number">{{ assessment.totalScore }} <span>de {{ assessment.instrument.maxScore }}</span></p>
              <ScoreBar label="Puntaje total" :value="assessment.totalScore" :max="assessment.instrument.maxScore" :tone="tone" />
            </template>
            <ScoreBar
              v-for="subscale in assessment.subscales"
              :key="subscale.name"
              :label="subscale.name"
              :value="subscale.score"
              :max="subscale.maxScore"
            />
            <p v-if="assessment.functionalDifficulty" class="detail">
              Dificultad funcional: <strong>{{ assessment.functionalDifficulty.label }}</strong>
              <span class="note">(no suma al puntaje)</span>
            </p>
            <p v-if="assessment.traumaticEvent" class="detail">
              Evento traumático: <strong>{{ assessment.traumaticEvent }}</strong>
            </p>
          </UiLayout>
        </UiCard>

        <UiCard v-if="assessment.substances.length" title="Por sustancia">
          <ul class="substances">
            <li v-for="substance in assessment.substances" :key="substance.name" class="substance">
              <div class="substance-head">
                <strong>{{ substance.name }}</strong>
                <UiBadge :tone="riskTone(substance.level)">{{ substance.level }}</UiBadge>
              </div>
              <ScoreBar
                v-if="substance.used"
                :label="`Puntaje de ${substance.name}`"
                :value="substance.score"
                :max="substance.maxScore"
                :tone="riskTone(substance.level)"
              />
            </li>
          </ul>
          <p class="note">{{ assistCutOffs }}</p>
        </UiCard>

        <UiDisclosure title="Respuestas">
          <div v-for="group in answerGroups" :key="group.title" class="answer-group">
            <h3 v-if="group.title">{{ group.title }}</h3>
            <ul class="answers">
              <li v-for="answer in group.answers" :key="`${group.title}-${answer.itemNumber}`">
                <span class="answer-number">{{ itemLabel(answer.itemNumber) }}</span>
                <span class="answer-text">
                  {{ answer.questionText }}
                  <UiBadge v-if="answer.isCritical" tone="danger">Ítem crítico</UiBadge>
                  <strong>{{ answer.label }} ({{ answer.value }})</strong>
                </span>
              </li>
            </ul>
          </div>
        </UiDisclosure>

        <UiCard v-if="assessment.notes" title="Notas">
          <p class="notes">{{ assessment.notes }}</p>
        </UiCard>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
/* Botones del encabezado (solo en esta vista): junto al título si caben; si no, bajan debajo del título
   en vez de aplastarlo o desbordar. En móvil el encabezado ya apila todo. */
:deep(.intro) { flex-wrap: wrap; row-gap: 16px; }
:deep(.intro > div:first-child) { flex: 1 1 20rem; min-width: 0; }
.header-actions { flex: 0 1 auto; justify-content: flex-end; }
.score-number { margin: 0; color: var(--color-text-primary); font-size: 2.25rem; font-weight: 700; line-height: 1.2; }
.score-number span { color: var(--color-text-secondary); font-size: 1rem; font-weight: 400; }
.note { color: var(--color-text-secondary); font-size: 0.875rem; }
.origin { display: grid; gap: 4px; }
.origin .note { margin: 0; }
.detail { margin: 0; color: var(--color-text-secondary); overflow-wrap: anywhere; }
.detail strong { color: var(--color-text-primary); }
.detail .note { margin-left: 4px; }
.substances { display: grid; gap: 16px; margin: 0 0 16px; padding: 0; list-style: none; }
.substance { display: grid; gap: 8px; padding-bottom: 16px; border-bottom: 1px solid var(--color-border-light); }
.substance:last-child { padding-bottom: 0; border-bottom: 0; }
.substance-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; color: var(--color-text-primary); }
.answer-group h3 { margin: 16px 0 8px; color: var(--color-text-primary); }
.answers { display: grid; gap: 8px; margin: 12px 0 0; padding: 0; list-style: none; }
.answers li { display: flex; gap: 12px; }
.answer-number { flex: none; min-width: 2.5ch; color: var(--color-primary); font-weight: 600; }
.answer-text { color: var(--color-text-secondary); overflow-wrap: anywhere; }
.answer-text strong { display: block; color: var(--color-text-primary); }
.notes { margin: 0; color: var(--color-text-secondary); white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
