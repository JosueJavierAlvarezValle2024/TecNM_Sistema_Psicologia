<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { UiBadge } from '../../../shared/components'
import { dayKeyOf, formatLongDate, formatTimeRange, statusLabels, statusTones } from '../../appointments'
import { shortName } from '../../screenings'
import { formatDateTime, riskLabel, riskTone } from '../../student-assessments'
import type { RecordTimelineItem, TimelineKind } from '../types/record'

// Historial del alumno en una sola línea de tiempo (P-1), en el orden que manda el servidor (lo más reciente primero, P-2).
defineProps<{ items: RecordTimelineItem[] }>()

const kindLabels: Record<TimelineKind, string> = {
  Screening: 'Tamizaje', ManualAssessment: 'Aplicado en consulta', Appointment: 'Cita',
}
const kindTones = { Screening: 'info', ManualAssessment: 'purple', Appointment: 'info' } as const
const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
const appointmentWhen = (iso: string, duration: number): string =>
  `${capitalize(formatLongDate(dayKeyOf(iso)))} · ${formatTimeRange(iso, duration)}`
const keyOf = (item: RecordTimelineItem): string =>
  `${item.kind}-${item.screening?.id ?? item.assessment?.assessmentId ?? item.appointment?.id}`
</script>

<template>
  <ol class="record-timeline">
    <li v-for="item in items" :key="keyOf(item)" class="entry" :data-kind="item.kind">
      <div class="entry-head">
        <UiBadge :tone="kindTones[item.kind]">{{ kindLabels[item.kind] }}</UiBadge>
        <span class="entry-date">
          <template v-if="item.appointment">{{ appointmentWhen(item.appointment.scheduledAt, item.appointment.durationMin) }}</template>
          <template v-else>{{ formatDateTime(item.at) }}</template>
        </span>
      </div>

      <template v-if="item.screening">
        <p class="entry-meta">
          <template v-if="item.screening.semester">Semestre {{ item.screening.semester }} · </template>Importado por {{ item.screening.importedBy }}
        </p>
        <ul class="instrument-list">
          <li v-for="instrument in item.screening.instruments" :key="instrument.assessmentId" class="instrument">
            <strong>{{ shortName(instrument.code) }}</strong>
            <UiBadge :tone="riskTone(instrument.riskLevel)">{{ riskLabel(instrument.riskLevel) }}</UiBadge>
            <UiBadge v-if="instrument.criticalFlag" tone="danger">Alerta crítica</UiBadge>
            <RouterLink class="entry-link" :to="{ name: 'assessment-result', params: { id: instrument.assessmentId } }">Ver resultado</RouterLink>
          </li>
        </ul>
      </template>

      <div v-else-if="item.assessment" class="instrument">
        <strong>{{ shortName(item.assessment.code) }}</strong>
        <UiBadge :tone="riskTone(item.assessment.riskLevel)">{{ riskLabel(item.assessment.riskLevel) }}</UiBadge>
        <span v-if="item.assessment.totalScore !== null" class="entry-meta">Puntaje {{ item.assessment.totalScore }}</span>
        <UiBadge v-if="item.assessment.criticalFlag" tone="danger">Alerta crítica</UiBadge>
        <RouterLink class="entry-link" :to="{ name: 'assessment-result', params: { id: item.assessment.assessmentId } }">Ver resultado</RouterLink>
      </div>

      <template v-else-if="item.appointment">
        <div class="instrument">
          <UiBadge :tone="statusTones[item.appointment.status]">{{ statusLabels[item.appointment.status] }}</UiBadge>
          <span>{{ item.appointment.reason }}</span>
        </div>
        <p v-if="item.appointment.notes" class="entry-meta">Notas: {{ item.appointment.notes }}</p>
      </template>
    </li>
  </ol>
</template>

<style scoped>
.record-timeline { display: grid; margin: 0; padding: 0; list-style: none; }
.entry { display: grid; gap: 8px; padding: 16px 0 16px 20px; border-left: 2px solid var(--color-border); position: relative; min-width: 0; }
.entry::before {
  content: ''; position: absolute; left: -7px; top: 22px; width: 12px; height: 12px; border-radius: 50%;
  background: var(--color-surface-white); border: 2px solid var(--color-primary);
}
.entry[data-kind="Appointment"]::before { border-color: var(--color-accent); }
.entry-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.entry-date { color: var(--color-text-primary); font-weight: 600; overflow-wrap: anywhere; }
.entry-meta { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
.instrument-list { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.instrument { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: var(--color-text-primary); min-width: 0; overflow-wrap: anywhere; }
.instrument strong { min-width: 5.5rem; }
.entry-link { margin-left: auto; color: var(--color-border-focus); font-weight: 600; }
</style>
