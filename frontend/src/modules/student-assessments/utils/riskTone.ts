import type { Tone } from '../types/assessment'

// Solo presentación: asigna un color a la etiqueta de nivel que ya calculó el servidor.
// El frontend no decide el nivel, solo cómo se pinta. Un nivel desconocido se pinta como "info".
const tones: Record<string, Tone> = {
  // GAD-7
  'Mínima': 'success',
  'Leve': 'info',
  'Moderada': 'warning',
  'Grave': 'danger',
  // PHQ-9A
  'Sin depresión o mínima': 'success',
  'Depresión leve': 'info',
  'Depresión moderada': 'warning',
  'Depresión moderadamente grave': 'danger',
  'Depresión grave': 'danger',
  // CRIES-8
  'Sin indicios clínicos de TEPT': 'success',
  'Alto riesgo de Estrés Postraumático': 'danger',
  // ASQ-A
  'Negativo': 'success',
  'Positivo': 'warning',
  'RiesgoInmediato': 'danger',
  // ASSIST-A
  'Sin uso reportado': 'success',
  'Bajo': 'success',
  'Moderado': 'warning',
  'Alto': 'danger',
}

const labels: Record<string, string> = { RiesgoInmediato: 'Riesgo inmediato' }

export const riskTone = (level: string): Tone => tones[level] ?? 'info'
export const riskLabel = (level: string): string => labels[level] ?? level

// Fecha y hora en la zona de la clínica (igual que la agenda), sin depender de la del navegador.
const dateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Monterrey', day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export const formatDateTime = (iso: string): string => dateTimeFormatter.format(new Date(iso))

// Textos de las alertas críticas (plan, secciones 3.2 y 3.4). Se usan en el formulario (aviso en vivo) y en el resultado.
export interface CriticalCopy { title: string; live: string; guidance: string }
const criticalCopies: Record<string, CriticalCopy> = {
  PHQ9A: {
    title: 'Alerta crítica: ideación suicida',
    live: 'Esta respuesta requiere evaluación inmediata, exploración de riesgo suicida y acciones de protección. La alerta quedará registrada al guardar.',
    guidance: 'Requiere evaluación inmediata, exploración de riesgo suicida y acciones de protección.',
  },
  ASQA: {
    title: 'Riesgo inmediato',
    live: 'No dejes solo al alumno. Se requiere notificación inmediata y referencia urgente. La alerta quedará registrada al guardar.',
    guidance: 'No dejar solo + notificación inmediata + referencia urgente.',
  },
}
const fallbackCopy: CriticalCopy = {
  title: 'Alerta crítica',
  live: 'Esta respuesta requiere atención inmediata. La alerta quedará registrada al guardar.',
  guidance: 'Requiere atención inmediata.',
}
export const criticalCopy = (instrumentCode: string): CriticalCopy => criticalCopies[instrumentCode] ?? fallbackCopy
