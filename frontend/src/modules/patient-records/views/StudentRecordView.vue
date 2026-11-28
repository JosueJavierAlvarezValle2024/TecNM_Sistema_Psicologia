<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UiAlert, UiBasePage, UiButton, UiCard, UiLayout } from '../../../shared/components'
import { GroupCard } from '../../screenings'
import { CriticalAlert, ScreeningNotice } from '../../student-assessments'
import { getPatientRecord } from '../api/recordsApi'
import RecordTimeline from '../components/RecordTimeline.vue'
import type { PatientRecord } from '../types/record'

// Expediente del alumno (Fase 5): datos, grupo de atención con el "por qué" e historial cronológico.
// Todo viene calculado por el servidor; aquí no se decide ningún grupo ni nivel.
const route = useRoute()
const router = useRouter()
const record = ref<PatientRecord | null>(null)
const isLoading = ref(false)
const notFoundMessage = ref('')
const errorMessage = ref('')
const isExporting = ref(false)

const criticalCount = computed(() => record.value?.classification.reasons.filter((reason) => reason.kind === 'CriticalAlert').length ?? 0)
const fields = computed<[string, string][]>(() => {
  if (!record.value) return []
  const s = record.value.student
  return [
    ['Matrícula', s.studentNumber], ['Nombre', s.name], ['Carrera', s.programName],
    ['Correo institucional', s.institutionalEmail], ['Semestre (último tamizaje)', s.latestSemester ? String(s.latestSemester) : 'No registrado'],
  ]
})

// Si se llegó desde la lista, "Volver" regresa con sus filtros y página; si no, a la lista sin filtros.
function goBack(): void {
  const previous = (window.history.state as { back?: string } | null)?.back
  if (previous?.startsWith('/screenings') && !previous.startsWith('/screenings/students')) router.back()
  else void router.push({ name: 'screenings' })
}

async function load(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  notFoundMessage.value = ''
  errorMessage.value = ''
  try {
    record.value = await getPatientRecord(String(route.params.studentId))
  } catch (error) {
    record.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    const message = isAxiosError(error) ? (error.response?.data as { message?: string } | undefined)?.message : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) notFoundMessage.value = message === 'La cuenta no tiene una ficha de psicólogo vigente.'
      ? 'Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.'
      : 'No se encontró el alumno o no tienes información visible de él.'
    else if (status !== 401) errorMessage.value = 'No fue posible consultar el expediente. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoading.value = false
  }
}

// PDF con los mismos datos de la pantalla. jsPDF se descarga solo al exportar (import diferido).
async function exportPdf(): Promise<void> {
  if (isExporting.value || !record.value) return
  isExporting.value = true
  errorMessage.value = ''
  try {
    const { exportRecordPdf } = await import('../utils/exportRecordPdf')
    exportRecordPdf(record.value)
  } catch {
    errorMessage.value = 'No fue posible generar el PDF. Intenta nuevamente.'
  } finally {
    isExporting.value = false
  }
}

onMounted(load)
</script>

<template>
  <UiBasePage
    fluid
    :title="record ? record.student.name : 'Expediente del alumno'"
    :description="record ? `Expediente · ${record.student.studentNumber} · ${record.student.programName}` : 'Datos, grupo de atención e historial del alumno.'"
  >
    <template #actions>
      <UiLayout kind="row" class="header-actions">
        <UiButton variant="secondary" @click="goBack">Volver a Tamizajes</UiButton>
        <UiButton v-if="record" :loading="isExporting" :disabled="isExporting || isLoading" @click="exportPdf">Exportar PDF</UiButton>
      </UiLayout>
    </template>

    <UiLayout kind="stack" :aria-busy="isLoading">
      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Consultando expediente…" />
        <UiAlert v-else-if="notFoundMessage" tone="warning" :title="notFoundMessage" />
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>
      <UiButton v-if="errorMessage && !record" variant="secondary" :loading="isLoading" :disabled="isLoading" @click="load">Reintentar</UiButton>

      <template v-if="record && !isLoading">
        <!-- Alertas críticas: arriba, en rojo y sin poder cerrarse. El detalle de cada una está en "Grupo de atención". -->
        <CriticalAlert v-if="record.hasCriticalAlert" :title="`Alerta crítica registrada (${criticalCount})`">
          <p>Revisa el detalle y la fecha de cada alerta en "Grupo de atención".</p>
        </CriticalAlert>
        <p class="record-note">
          Este expediente incluye también las alertas críticas detectadas en las aplicaciones que hiciste en consulta.
        </p>

        <UiCard title="Datos del alumno">
          <dl class="identity-list">
            <div v-for="[label, value] in fields" :key="label">
              <dt>{{ label }}</dt>
              <dd>{{ value }}</dd>
            </div>
          </dl>
        </UiCard>

        <GroupCard :classification="record.classification" />

        <UiCard title="Historial">
          <p class="record-note">Tamizajes, aplicaciones en consulta y tus citas con el alumno, de lo más reciente a lo más antiguo.</p>
          <RecordTimeline v-if="record.timeline.length" :items="record.timeline" />
          <p v-else class="record-note">Sin registros.</p>
        </UiCard>

        <ScreeningNotice />
        <p class="record-note">Este expediente reúne tamizajes y citas; no es un diagnóstico.</p>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.header-actions { justify-content: flex-end; }
.record-note { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
.identity-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 0; }
.identity-list > div { min-width: 0; padding: 12px 16px; border-top: 1px solid var(--color-border-light); }
.identity-list dt { color: var(--color-gray-600); font-size: 0.875rem; }
.identity-list dd { margin: 4px 0 0; color: var(--color-text-primary); overflow-wrap: anywhere; }
@media (max-width: 640px) {
  .identity-list { grid-template-columns: 1fr; }
}
</style>
