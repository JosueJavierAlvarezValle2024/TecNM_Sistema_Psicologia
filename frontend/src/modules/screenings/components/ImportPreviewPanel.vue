<script setup lang="ts">
import { computed, reactive } from 'vue'
import { UiAlert, UiBadge, UiButton, UiCard, UiDisclosure, UiLayout } from '../../../shared/components'
import { ScreeningNotice, formatDateTime } from '../../student-assessments'
import type { ImportPreview, ImportRowResult } from '../types/screening'
import { shortName } from '../utils/screening'
import CriticalReviewList from './CriticalReviewList.vue'
import InstrumentLevelBadges from './InstrumentLevelBadges.vue'

// Vista previa (nada guardado) o resumen (ya guardado). Mismo contenido; las alertas críticas siempre arriba.
const props = defineProps<{ preview: ImportPreview; mode: 'preview' | 'summary' }>()

const STEP = 20
const shown = reactive({ New: STEP, Duplicate: STEP, Error: STEP })
const byStatus = (status: ImportRowResult['status']) => computed(() => props.preview.rows.filter((row) => row.status === status))
const newRows = byStatus('New')
const duplicateRows = byStatus('Duplicate')
const errorRows = byStatus('Error')

const validInstruments = (row: ImportRowResult) =>
  row.instruments.filter((item) => item.status === 'Valid').map((item) => ({ ...item, riskLevel: item.riskLevel ?? '' }))
const instrumentErrors = (row: ImportRowResult) => row.instruments.filter((item) => item.status === 'Error')
const notAnswered = (row: ImportRowResult) => row.instruments.filter((item) => item.status === 'NotAnswered').map((item) => shortName(item.code))
const who = (row: ImportRowResult) => [row.studentName ?? 'Sin nombre', row.studentNumber].filter(Boolean).join(' · ')
const when = (row: ImportRowResult) =>
  [row.submittedAt && `Respondió el ${formatDateTime(row.submittedAt)}`, row.semester && `semestre ${row.semester}`].filter(Boolean).join(' · ')
</script>

<template>
  <UiLayout kind="stack">
    <CriticalReviewList :alerts="preview.criticalAlerts" />

    <UiCard :title="mode === 'preview' ? 'Vista previa' : 'Resumen de la importación'">
      <UiLayout kind="stack">
        <ul class="counters" aria-live="polite">
          <li><UiBadge tone="success">{{ mode === 'preview' ? 'Nuevas' : 'Guardadas' }}: {{ preview.newRows }}</UiBadge></li>
          <li><UiBadge tone="info">Ya importadas: {{ preview.duplicateRows }}</UiBadge></li>
          <li><UiBadge tone="danger">Con error: {{ preview.errorRows }}</UiBadge></li>
          <li><UiBadge tone="info">Alumnos nuevos: {{ preview.newStudents }}</UiBadge></li>
          <li v-if="mode === 'summary'"><UiBadge tone="info">Instrumentos registrados: {{ preview.assessmentsCreated }}</UiBadge></li>
        </ul>
        <p class="meta">
          Archivo: {{ preview.fileName ?? 'sin nombre' }} · {{ preview.totalRows }} respuestas en total.
        </p>
        <ScreeningNotice />
        <UiAlert v-for="blocking in preview.blockingErrors" :key="blocking" tone="danger" :title="blocking" />
        <UiAlert v-for="warning in preview.fileWarnings" :key="warning" tone="warning" :title="warning" />
      </UiLayout>
    </UiCard>

    <UiCard v-if="newRows.length" :title="`${mode === 'preview' ? 'Respuestas nuevas' : 'Respuestas guardadas'} (${newRows.length})`">
      <ul class="rows">
        <li v-for="row in newRows.slice(0, shown.New)" :key="row.row" class="row">
          <div class="row-head">
            <strong>Fila {{ row.row }} · {{ who(row) }}</strong>
            <UiBadge v-if="row.studentIsNew" tone="info">{{ mode === 'preview' ? 'Alumno nuevo: se registrará' : 'Alumno nuevo registrado' }}</UiBadge>
          </div>
          <p v-if="when(row)" class="meta">{{ when(row) }}</p>
          <InstrumentLevelBadges :instruments="validInstruments(row)" />
          <p v-for="item in instrumentErrors(row)" :key="item.code" class="reason reason-warning">
            {{ shortName(item.code) }} no se importa: {{ item.error }}
          </p>
          <p v-if="notAnswered(row).length" class="meta">Sin responder: {{ notAnswered(row).join(', ') }}.</p>
        </li>
      </ul>
      <UiButton v-if="newRows.length > shown.New" variant="secondary" @click="shown.New += STEP">Mostrar más</UiButton>
    </UiCard>

    <UiCard v-if="duplicateRows.length" :title="`Ya importadas (${duplicateRows.length})`">
      <p class="meta">Estas respuestas ya estaban en el sistema (misma matrícula y marca temporal). No se modifican.</p>
      <UiDisclosure title="Ver respuestas ya importadas">
        <ul class="rows">
          <li v-for="row in duplicateRows.slice(0, shown.Duplicate)" :key="row.row" class="row">
            <strong>Fila {{ row.row }} · {{ who(row) }}</strong>
            <p class="meta">{{ when(row) }} · Motivo: ya importada antes.</p>
          </li>
        </ul>
        <UiButton v-if="duplicateRows.length > shown.Duplicate" variant="secondary" @click="shown.Duplicate += STEP">Mostrar más</UiButton>
      </UiDisclosure>
    </UiCard>

    <UiCard v-if="errorRows.length" :title="`Con error (${errorRows.length})`">
      <p class="meta">Estas respuestas no se {{ mode === 'preview' ? 'importarán' : 'importaron' }}. Corrige el dato y vuelve a importar el archivo completo.</p>
      <ul class="rows">
        <li v-for="row in errorRows.slice(0, shown.Error)" :key="row.row" class="row">
          <strong>Fila {{ row.row }} · {{ who(row) }}</strong>
          <p v-if="when(row)" class="meta">{{ when(row) }}</p>
          <p v-for="error in row.errors" :key="error" class="reason reason-danger">{{ error }}</p>
        </li>
      </ul>
      <UiButton v-if="errorRows.length > shown.Error" variant="secondary" @click="shown.Error += STEP">Mostrar más</UiButton>
    </UiCard>
  </UiLayout>
</template>

<style scoped>
.counters { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.counters :deep(.badge) { font-size: 0.875rem; }
.meta { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
.rows { display: grid; margin: 0 0 16px; padding: 0; list-style: none; }
.row { display: grid; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--color-border-light); }
.row:first-child { padding-top: 0; }
.row:last-child { border-bottom: 0; }
.row strong { color: var(--color-text-primary); overflow-wrap: anywhere; }
.row-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.reason { margin: 0; padding-left: 12px; font-size: 0.875rem; overflow-wrap: anywhere; }
.reason-warning { color: var(--color-warning-text); border-left: 3px solid var(--color-warning); }
.reason-danger { color: var(--color-danger-text); border-left: 3px solid var(--color-danger); }
</style>
