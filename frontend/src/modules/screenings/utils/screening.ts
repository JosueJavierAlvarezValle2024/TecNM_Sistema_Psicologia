import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import type { ScreeningFilters, ScreeningSort } from '../types/screening'

// Nombre corto de cada instrumento para las etiquetas de la lista (el código viene de la API).
export const instrumentShortNames: Record<string, string> = {
  GAD7: 'GAD-7', PHQ9A: 'PHQ-9A', CRIES8: 'CRIES-8', ASQA: 'ASQ-A', ASSISTA: 'ASSIST-A',
}
export const shortName = (code: string): string => instrumentShortNames[code] ?? code

// Etiquetas de nivel de riesgo de cada instrumento, tal como las guarda el servidor (plan, sección 6).
// Solo sirven para el filtro "Nivel de riesgo": el frontend no calcula niveles.
export const levelsByInstrument: Record<string, string[]> = {
  GAD7: ['Mínima', 'Leve', 'Moderada', 'Grave'],
  PHQ9A: ['Sin depresión o mínima', 'Depresión leve', 'Depresión moderada', 'Depresión moderadamente grave', 'Depresión grave'],
  CRIES8: ['Sin indicios clínicos de TEPT', 'Alto riesgo de Estrés Postraumático'],
  ASQA: ['Negativo', 'Positivo', 'RiesgoInmediato'],
  ASSISTA: ['Sin uso reportado', 'Bajo', 'Moderado', 'Alto'],
}

const SORTS: ScreeningSort[] = ['recent', 'critical', 'name']
const DATE = /^\d{4}-\d{2}-\d{2}$/

export const emptyFilters = (): ScreeningFilters => ({
  q: '', critical: false, lastImport: false, instrument: '', level: '', from: '', to: '', sort: 'recent', page: 1,
})

const text = (value: LocationQuery[string]): string => (Array.isArray(value) ? value[0] ?? '' : value ?? '').toString()

// URL → filtros (con valores inválidos se usa el valor por defecto).
export function filtersFromQuery(query: LocationQuery): ScreeningFilters {
  const instrument = text(query.instrument).toUpperCase()
  const validInstrument = instrument in levelsByInstrument ? instrument : ''
  const level = text(query.level)
  const sort = text(query.sort) as ScreeningSort
  const page = Number.parseInt(text(query.page), 10)
  return {
    q: text(query.q).slice(0, 64),
    critical: text(query.critical) === 'true',
    lastImport: text(query.lastImport) === 'true',
    instrument: validInstrument,
    level: validInstrument && levelsByInstrument[validInstrument].includes(level) ? level : '',
    from: DATE.test(text(query.from)) ? text(query.from) : '',
    to: DATE.test(text(query.to)) ? text(query.to) : '',
    sort: SORTS.includes(sort) ? sort : 'recent',
    page: Number.isFinite(page) && page > 1 ? page : 1,
  }
}

// Filtros → URL (solo lo que difiere del valor por defecto, para que la URL quede corta).
export function filtersToQuery(filters: ScreeningFilters): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (filters.q.trim()) query.q = filters.q.trim()
  if (filters.critical) query.critical = 'true'
  if (filters.lastImport) query.lastImport = 'true'
  if (filters.instrument) query.instrument = filters.instrument
  if (filters.instrument && filters.level) query.level = filters.level
  if (filters.from) query.from = filters.from
  if (filters.to) query.to = filters.to
  if (filters.sort !== 'recent') query.sort = filters.sort
  if (filters.page > 1) query.page = String(filters.page)
  return query
}

export const hasActiveFilters = (filters: ScreeningFilters): boolean =>
  Boolean(filters.q.trim() || filters.critical || filters.lastImport || filters.instrument || filters.from || filters.to)

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
