<script setup lang="ts">
import { UiCallout, UiLayout } from '../../../shared/components'
import type { AppointmentResponse, ClosingStatus } from '../types/appointment'
import AppointmentCard from './AppointmentCard.vue'

defineProps<{ appointments: AppointmentResponse[]; readonly?: boolean; emptyText?: string }>()
const emit = defineEmits<{ 'change-status': [appointment: AppointmentResponse, status: ClosingStatus] }>()
</script>

<template>
  <UiLayout v-if="appointments.length" kind="stack">
    <AppointmentCard
      v-for="item in appointments"
      :key="item.id"
      :appointment="item"
      :readonly="readonly"
      @change-status="(appointment, status) => emit('change-status', appointment, status)"
    />
  </UiLayout>
  <UiCallout v-else-if="emptyText">{{ emptyText }}</UiCallout>
</template>
