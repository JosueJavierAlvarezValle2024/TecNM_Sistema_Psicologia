// La clínica está en Monclova: el "hoy" y las horas se calculan en esta zona, igual que en la agenda,
// sin depender de la zona del navegador. (Copia mínima; el módulo de citas no expone estas funciones.)
const CLINIC_TIME_ZONE = 'America/Monterrey'

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
})
const timeFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: CLINIC_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export const clinicToday = (): string => dayFormatter.format(new Date())

export function formatTimeRange(startIso: string, durationMin: number): string {
  const start = new Date(startIso)
  const end = new Date(start.getTime() + durationMin * 60_000)
  return `${timeFormatter.format(start)} – ${timeFormatter.format(end)}`
}

// crypto.randomUUID solo existe en contextos seguros (https o localhost); se deja un respaldo por si acaso.
export function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
