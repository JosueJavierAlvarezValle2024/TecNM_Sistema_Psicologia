<script setup lang="ts">
import { computed } from 'vue'
import { UiBadge, UiButton, UiCard } from '../../../shared/components'
import type { AppointmentResponse, ClosingStatus } from '../types/appointment'
import { statusLabels, statusTones } from '../utils/appointmentStatus'
import { formatTimeRange, hasStarted } from '../utils/clinicTime'

const props = defineProps<{ appointment: AppointmentResponse; readonly?: boolean }>()
const emit = defineEmits<{ 'change-status': [appointment: AppointmentResponse, status: ClosingStatus] }>()

const timeRange = computed(() => formatTimeRange(props.appointment.scheduledAt, props.appointment.durationMin))
const canClose = computed(() => hasStarted(props.appointment.scheduledAt))
const showActions = computed(() => !props.readonly && props.appointment.status === 'Scheduled')
</script>

<template>
  <UiCard class="appointment-card">
    <div class="appointment-head">
      <p class="appointment-time">{{ timeRange }}</p>
      <UiBadge :tone="statusTones[appointment.status]">{{ statusLabels[appointment.status] }}</UiBadge>
    </div>
    <p class="appointment-student">{{ appointment.student.name }}</p>
    <p class="appointment-meta">{{ appointment.student.studentNumber }} · {{ appointment.student.programName }}</p>
    <p class="appointment-reason">{{ appointment.reason }}</p>
    <p v-if="appointment.notes" class="appointment-meta">Notas: {{ appointment.notes }}</p>
    <div v-if="showActions" class="appointment-actions">
      <UiButton
        variant="secondary"
        :disabled="!canClose"
        :title="canClose ? undefined : 'Disponible cuando inicie la cita'"
        @click="emit('change-status', appointment, 'Completed')"
      >Completada</UiButton>
      <UiButton
        variant="secondary"
        :disabled="!canClose"
        :title="canClose ? undefined : 'Disponible cuando inicie la cita'"
        @click="emit('change-status', appointment, 'NoShow')"
      >No asistió</UiButton>
      <UiButton variant="danger" @click="emit('change-status', appointment, 'Cancelled')">Cancelar</UiButton>
    </div>
  </UiCard>
</template>

<style scoped>
.appointment-card { padding: 16px; }
.appointment-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
.appointment-card p { margin: 0; }
.appointment-time { color: var(--color-text-primary); font-weight: 700; }
.appointment-student { color: var(--color-text-primary); font-weight: 600; }
.appointment-meta { color: var(--color-text-muted); font-size: 0.8125rem; }
.appointment-card .appointment-reason { margin-top: 8px; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
.appointment-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
</style>
