import type { AppointmentStatus } from '../types/appointment'

export const statusLabels: Record<AppointmentStatus, string> = {
  Scheduled: 'Programada',
  Completed: 'Completada',
  Cancelled: 'Cancelada',
  NoShow: 'No asistió',
}

// Tono del UiBadge por estado (los colores salen de los tokens del componente).
export const statusTones: Record<AppointmentStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  Scheduled: 'info',
  Completed: 'success',
  Cancelled: 'danger',
  NoShow: 'warning',
}
