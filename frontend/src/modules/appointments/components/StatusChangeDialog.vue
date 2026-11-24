<script setup lang="ts">
import { isAxiosError } from 'axios'
import { ref, watch } from 'vue'
import { UiAlert, UiButton, UiField } from '../../../shared/components'
import { updateStatus } from '../api/appointmentsApi'
import type { AppointmentResponse, ClosingStatus } from '../types/appointment'
import AppointmentDialog from './AppointmentDialog.vue'

const model = defineModel<boolean>({ default: false })
const props = defineProps<{ appointment: AppointmentResponse | null; status: ClosingStatus | null }>()
const emit = defineEmits<{ done: []; refresh: [] }>()

const copy: Record<ClosingStatus, { title: string; confirm: string }> = {
  Completed: { title: 'Marcar como completada', confirm: 'Marcar como completada' },
  NoShow: { title: 'Marcar como no asistió', confirm: 'Marcar como no asistió' },
  Cancelled: { title: 'Cancelar cita', confirm: 'Cancelar cita' },
}

const notes = ref('')
const message = ref('')
const isSubmitting = ref(false)

watch(model, (open) => {
  if (open) {
    notes.value = ''
    message.value = ''
  }
})

async function confirm(): Promise<void> {
  if (isSubmitting.value || !props.appointment || !props.status) return
  isSubmitting.value = true
  message.value = ''
  try {
    await updateStatus(props.appointment.id, { status: props.status, notes: notes.value.trim() || undefined })
    model.value = false
    emit('done')
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined
    const apiMessage = isAxiosError(error) ? (error.response?.data as { message?: string } | undefined)?.message : undefined
    // 401: el interceptor de http.ts redirige al login; aquí no se muestra nada.
    if (status === 404 || status === 409) {
      message.value = apiMessage ?? 'La cita ya no está disponible para ese cambio.'
      emit('refresh')
    } else if (status === 400) {
      message.value = apiMessage ?? 'Revisa los datos e intenta nuevamente.'
    } else if (status !== 401) {
      message.value = 'No fue posible actualizar la cita. Intenta nuevamente.'
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <AppointmentDialog v-model="model" :title="status ? copy[status].title : 'Actualizar cita'" :busy="isSubmitting">
    <div class="ui-form">
      <p v-if="appointment">{{ appointment.student.name }}</p>
      <UiField
        v-model="notes"
        as="textarea"
        label="Notas (opcional)"
        rows="3"
        maxlength="1000"
        :disabled="isSubmitting"
      />
      <UiAlert v-if="message" tone="danger" :title="message" />
    </div>
    <template #actions>
      <UiButton variant="secondary" :disabled="isSubmitting" @click="model = false">Volver</UiButton>
      <UiButton
        :variant="status === 'Cancelled' ? 'danger' : 'primary'"
        :loading="isSubmitting"
        :disabled="isSubmitting"
        @click="confirm"
      >{{ isSubmitting ? 'Guardando…' : status ? copy[status].confirm : 'Confirmar' }}</UiButton>
    </template>
  </AppointmentDialog>
</template>
