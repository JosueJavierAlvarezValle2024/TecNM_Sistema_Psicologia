<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { UiBadge } from '../../../shared/components'
import { formatDateTime } from '../../student-assessments'
import type { ScreeningStudentItem } from '../types/screening'
import { shortName } from '../utils/screening'
import GroupBadge from './GroupBadge.vue'
import InstrumentLevelBadges from './InstrumentLevelBadges.vue'

// Un alumno con su respuesta MÁS RECIENTE. Las alertas nunca se omiten: si solo están en respuestas
// anteriores, se marcan como "Alerta crítica en el historial".
defineProps<{ student: ScreeningStudentItem }>()
</script>

<template>
  <li class="student-row">
    <div class="student-row-head">
      <RouterLink class="student-name" :to="{ name: 'screening-student', params: { studentId: student.studentId } }">
        {{ student.name }}
      </RouterLink>
      <GroupBadge :code="student.group.code" :label="student.group.label" :incomplete="student.group.incomplete" />
      <UiBadge v-if="student.latestCritical" tone="danger">Alerta crítica</UiBadge>
      <UiBadge v-else-if="student.historyCritical" tone="warning">Alerta crítica en el historial</UiBadge>
      <!-- Fase 5 (aditivo): expediente completo del alumno. -->
      <RouterLink
        class="record-link"
        :to="{ name: 'student-record', params: { studentId: student.studentId } }"
        :aria-label="`Ver expediente de ${student.name}`"
      >Ver expediente</RouterLink>
    </div>
    <p class="student-meta">
      {{ student.studentNumber }} · {{ student.programName }}<template v-if="student.semester"> · semestre {{ student.semester }}</template>
    </p>
    <p class="student-meta">
      Última respuesta: {{ formatDateTime(student.lastSubmittedAt) }} ·
      {{ student.submissionsCount === 1 ? '1 respuesta' : `${student.submissionsCount} respuestas` }}
    </p>
    <p v-if="student.group.incomplete" class="student-meta">
      Tamizaje incompleto: faltan {{ student.group.missing.map(shortName).join(', ') }}.
    </p>
    <InstrumentLevelBadges :instruments="student.instruments" />
  </li>
</template>

<style scoped>
.student-row { display: grid; gap: 8px; padding: 16px 0; border-bottom: 1px solid var(--color-border-light); }
.student-row:first-child { padding-top: 0; }
.student-row:last-child { border-bottom: 0; padding-bottom: 0; }
.student-row-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.student-name { color: var(--color-primary); font-weight: 600; font-size: 1rem; overflow-wrap: anywhere; }
/* --color-border-focus: azul marino en claro (11.4:1) y azul claro en oscuro (6.5:1); --color-primary en oscuro da ~2.5:1. */
.record-link { margin-left: auto; color: var(--color-border-focus); font-weight: 600; font-size: 0.875rem; min-height: 44px; display: inline-flex; align-items: center; }
.student-meta { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
</style>
