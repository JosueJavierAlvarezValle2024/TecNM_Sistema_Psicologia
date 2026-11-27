<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { CriticalAlert } from '../../student-assessments'
import type { CriticalAlertItem } from '../types/screening'
import { shortName } from '../utils/screening'

// "Revisar de inmediato": va arriba de todo, en rojo, y no se puede cerrar ni ocultar.
// Incluye las filas rechazadas por cualquier motivo (la respuesta crítica nunca queda oculta).
defineProps<{ alerts: CriticalAlertItem[] }>()
</script>

<template>
  <section v-if="alerts.length" class="critical-review" aria-labelledby="critical-review-title">
    <h2 id="critical-review-title">Revisar de inmediato ({{ alerts.length }})</h2>
    <CriticalAlert
      v-for="alert in alerts"
      :key="`${alert.row}-${alert.instrumentCode}`"
      :title="`${alert.studentName ?? 'Alumno sin nombre'}${alert.studentNumber ? ` · ${alert.studentNumber}` : ''} · fila ${alert.row}`"
    >
      <p><span class="alert-instrument">{{ shortName(alert.instrumentCode) }}</span> · respuesta: «{{ alert.answer }}»</p>
      <p v-if="!alert.inErrorRow">{{ alert.details }}</p>
      <p v-else>
        Esta respuesta no se puede importar: {{ alert.rejectionReason }} Atiende la alerta y corrige la fila en el formulario o en el archivo.
      </p>
      <p v-if="alert.assessmentId">
        <RouterLink :to="{ name: 'assessment-result', params: { id: alert.assessmentId } }">Ver resultado del tamizaje</RouterLink>
      </p>
    </CriticalAlert>
  </section>
</template>

<style scoped>
.critical-review { display: grid; gap: 12px; }
.critical-review h2 { margin: 0; color: var(--color-danger-text); }
.critical-review :deep(.message) { margin-bottom: 0; }
.critical-review a { color: inherit; font-weight: 600; text-decoration: underline; }
.alert-instrument { font-weight: 700; }
</style>
