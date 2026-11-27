<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { UiAlert, UiBadge, UiBasePage, UiButton, UiCard, UiLayout } from '../../../shared/components'
import { CriticalAlert, ScoreBar, ScreeningNotice, formatDateTime, riskLabel, riskTone } from '../../student-assessments'
import { getMaxScores, getScreeningStudent } from '../api/screeningsApi'
import GroupCard from '../components/GroupCard.vue'
import type { ScreeningInstrumentItem, ScreeningStudentDetail } from '../types/screening'
import { shortName } from '../utils/screening'

const route = useRoute()
const router = useRouter()
const detail = ref<ScreeningStudentDetail | null>(null)
const maxScores = ref<Record<string, number | null>>({})
const isLoading = ref(false)
const isNotFound = ref(false)
const errorMessage = ref('')

// Todas las alertas críticas del historial (de la más reciente a la más antigua), para mostrarlas arriba.
const criticals = computed(() => (detail.value?.submissions ?? []).flatMap((submission) =>
  submission.instruments.filter((item) => item.criticalFlag).map((item) => ({ submission, item }))))

// Si se llegó desde la lista, "Volver" regresa con los mismos filtros y página; si no, a la lista sin filtros.
function goBack(): void {
  const previous = (window.history.state as { back?: string } | null)?.back
  if (previous?.startsWith('/screenings') && !previous.startsWith('/screenings/students')) router.back()
  else void router.push({ name: 'screenings' })
}

const hasBar = (item: ScreeningInstrumentItem): boolean => item.totalScore !== null && (maxScores.value[item.code] ?? null) !== null

async function load(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  isNotFound.value = false
  errorMessage.value = ''
  try {
    const [student, scores] = await Promise.all([getScreeningStudent(String(route.params.studentId)), getMaxScores()])
    detail.value = student
    maxScores.value = scores
  } catch (error) {
    detail.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) isNotFound.value = true
    else if (status !== 401) errorMessage.value = 'No fue posible consultar el historial. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoading.value = false
  }
}

onMounted(load)
</script>

<template>
  <UiBasePage
    fluid
    :title="detail ? detail.name : 'Historial de tamizaje'"
    :description="detail ? `${detail.studentNumber} · ${detail.programName} · ${detail.institutionalEmail}` : 'Respuestas del alumno al formulario de tamizaje.'"
  >
    <template #actions>
      <UiButton variant="secondary" @click="goBack">Volver a tamizajes</UiButton>
    </template>

    <UiLayout kind="stack" :aria-busy="isLoading">
      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Consultando historial…" />
        <UiAlert v-else-if="isNotFound" tone="warning" title="No encontramos tamizajes de este alumno." />
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>
      <UiButton v-if="errorMessage" variant="secondary" :loading="isLoading" :disabled="isLoading" @click="load">Reintentar</UiButton>

      <template v-if="detail && !isLoading">
        <!-- Alertas críticas del historial: arriba, en rojo y sin poder cerrarse. -->
        <CriticalAlert v-if="criticals.length" :title="`Alertas críticas en el historial (${criticals.length})`">
          <ul class="critical-list">
            <li v-for="{ submission, item } in criticals" :key="item.assessmentId">
              {{ shortName(item.code) }} · respuesta del {{ formatDateTime(submission.submittedAt) }} ·
              <RouterLink :to="{ name: 'assessment-result', params: { id: item.assessmentId } }">Ver resultado</RouterLink>
            </li>
          </ul>
        </CriticalAlert>
        <GroupCard :classification="detail.classification" />
        <ScreeningNotice />

        <section v-if="detail.submissions.length" class="timeline" aria-label="Respuestas al formulario de tamizaje">
          <UiCard
            v-for="(submission, index) in detail.submissions"
            :key="submission.id"
            :title="`Respuesta del ${formatDateTime(submission.submittedAt)}`"
          >
            <UiLayout kind="stack">
              <div class="submission-meta">
                <UiBadge v-if="index === 0" tone="info">Más reciente</UiBadge>
                <span>
                  <template v-if="submission.semester">Semestre {{ submission.semester }} · </template>Importada por {{ submission.importedBy }} el {{ formatDateTime(submission.importedAt) }}
                </span>
              </div>
              <ul class="instrument-list">
                <li v-for="item in submission.instruments" :key="item.assessmentId" class="instrument">
                  <div class="instrument-head">
                    <strong>{{ shortName(item.code) }}</strong>
                    <UiBadge :tone="riskTone(item.riskLevel)">{{ riskLabel(item.riskLevel) }}</UiBadge>
                    <UiBadge v-if="item.criticalFlag" tone="danger">Alerta crítica</UiBadge>
                    <RouterLink class="instrument-link" :to="{ name: 'assessment-result', params: { id: item.assessmentId } }">Ver detalle</RouterLink>
                  </div>
                  <ScoreBar
                    v-if="hasBar(item)"
                    label="Puntaje"
                    :value="item.totalScore!"
                    :max="maxScores[item.code]!"
                    :tone="riskTone(item.riskLevel)"
                  />
                </li>
              </ul>
            </UiLayout>
          </UiCard>
        </section>

        <UiCard v-if="detail.manualAssessments.length" title="Aplicado en consulta">
          <ul class="instrument-list">
            <li v-for="item in detail.manualAssessments" :key="item.assessmentId" class="instrument">
              <div class="instrument-head">
                <strong>{{ shortName(item.code) }}</strong>
                <UiBadge :tone="riskTone(item.riskLevel)">{{ riskLabel(item.riskLevel) }}</UiBadge>
                <UiBadge v-if="item.criticalFlag" tone="danger">Alerta crítica</UiBadge>
                <span class="instrument-date">{{ formatDateTime(item.appliedAt) }}</span>
                <RouterLink class="instrument-link" :to="{ name: 'assessment-result', params: { id: item.assessmentId } }">Ver detalle</RouterLink>
              </div>
            </li>
          </ul>
        </UiCard>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.timeline { display: grid; gap: 24px; }
.critical-list { margin: 4px 0 0; padding-left: 20px; }
.critical-list a { color: inherit; font-weight: 600; text-decoration: underline; }
.submission-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: var(--color-text-secondary); font-size: 0.875rem; }
.instrument-list { display: grid; margin: 0; padding: 0; list-style: none; }
.instrument { display: grid; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--color-border-light); }
.instrument:first-child { padding-top: 0; }
.instrument:last-child { border-bottom: 0; padding-bottom: 0; }
.instrument-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: var(--color-text-primary); }
.instrument-head strong { min-width: 5.5rem; }
.instrument-date { color: var(--color-text-secondary); font-size: 0.875rem; }
.instrument-link { margin-left: auto; color: var(--color-primary); font-weight: 600; }
</style>
