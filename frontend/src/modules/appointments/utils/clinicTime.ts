// La clínica está en Monclova. Todas las fechas y horas se calculan y se muestran en esta zona,
// sin depender de la zona horaria del navegador.
export const CLINIC_TIME_ZONE = 'America/Monterrey'

const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
})
const timeFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: CLINIC_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
// Las claves de día (aaaa-mm-dd) se formatean como UTC al mediodía para que no cambien de día.
const longDateFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long',
})
const dayHeaderFormatter = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric' })
const dayNumberFormatter = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric' })
const monthFormatter = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long' })
const yearFormatter = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', year: 'numeric' })

function fromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day, 12))
}

export function dayKeyOf(value: Date | string): string {
  return dayKeyFormatter.format(typeof value === 'string' ? new Date(value) : value)
}

export function todayKey(): string {
  return dayKeyOf(new Date())
}

export function addDays(key: string, days: number): string {
  const date = fromKey(key)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// Semana de lunes a domingo.
export function startOfWeek(key: string): string {
  const weekday = fromKey(key).getUTCDay()
  return addDays(key, -((weekday + 6) % 7))
}

export function formatTime(value: Date | string): string {
  return timeFormatter.format(typeof value === 'string' ? new Date(value) : value)
}

export function formatTimeRange(startIso: string, durationMin: number): string {
  const start = new Date(startIso)
  const end = new Date(start.getTime() + durationMin * 60_000)
  return `${formatTime(start)} – ${formatTime(end)}`
}

export function formatLongDate(key: string): string {
  return longDateFormatter.format(fromKey(key))
}

export function formatDayHeader(key: string): string {
  return dayHeaderFormatter.format(fromKey(key))
}

export function formatWeekRange(startKey: string): string {
  const start = fromKey(startKey)
  const end = fromKey(addDays(startKey, 6))
  const sameMonth = monthFormatter.format(start) === monthFormatter.format(end)
  const endText = `${dayNumberFormatter.format(end)} de ${monthFormatter.format(end)} de ${yearFormatter.format(end)}`
  return sameMonth
    ? `${dayNumberFormatter.format(start)} al ${endText}`
    : `${dayNumberFormatter.format(start)} de ${monthFormatter.format(start)} al ${endText}`
}

export function hasStarted(startIso: string): boolean {
  return new Date(startIso).getTime() <= Date.now()
}
