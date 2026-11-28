import { http } from '../../../shared/api/http'
import type {
  ImportPreview, PagedResult, ScreeningFilters, ScreeningStudentDetail, ScreeningStudentItem, ScreeningSummary,
} from '../types/screening'

export const PAGE_SIZE = 20

const fileForm = (file: File): FormData => {
  const form = new FormData()
  form.append('file', file)
  return form
}

// Plantilla CSV generada por el servidor desde el catálogo; se descarga como archivo.
export async function downloadTemplate(): Promise<void> {
  const { data } = await http.get<Blob>('/screening-imports/template', { responseType: 'blob' })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = 'tamizaje-plantilla.csv'
  link.click()
  URL.revokeObjectURL(url)
}

// Revisa el archivo sin guardar nada.
export async function previewImport(file: File): Promise<ImportPreview> {
  const { data } = await http.post<ImportPreview>('/screening-imports/preview', fileForm(file))
  return data
}

// Confirma: se vuelve a enviar el MISMO archivo y el servidor lo revalida antes de guardar.
export async function confirmImport(file: File): Promise<ImportPreview> {
  const { data } = await http.post<ImportPreview>('/screening-imports', fileForm(file))
  return data
}

export async function getScreeningStudents(filters: ScreeningFilters): Promise<PagedResult<ScreeningStudentItem>> {
  const params: Record<string, string | number | boolean> = { sort: filters.sort, page: filters.page, limit: PAGE_SIZE }
  if (filters.q.trim().length >= 2) params.q = filters.q.trim()
  if (filters.critical) params.critical = true
  if (filters.lastImport) params.lastImport = true
  if (filters.instrument) params.instrument = filters.instrument
  if (filters.instrument && filters.level) params.level = filters.level
  if (filters.from) params.from = filters.from
  if (filters.to) params.to = filters.to
  if (filters.groups.length) params.group = filters.groups.join(',')
  const { data } = await http.get<PagedResult<ScreeningStudentItem>>('/screenings/students', { params })
  return data
}

// Puntaje máximo de cada instrumento, del catálogo (para dibujar la barra "10 de 21"; no es un cálculo).
export async function getMaxScores(): Promise<Record<string, number | null>> {
  const { data } = await http.get<{ code: string; maxScore: number | null }[]>('/instruments')
  return Object.fromEntries(data.map((item) => [item.code, item.maxScore]))
}

export async function getScreeningStudent(studentId: string): Promise<ScreeningStudentDetail> {
  const { data } = await http.get<ScreeningStudentDetail>(`/screenings/students/${encodeURIComponent(studentId)}`)
  return data
}

// Contadores del panel del psicólogo (Fase 5).
export async function getScreeningSummary(): Promise<ScreeningSummary> {
  const { data } = await http.get<ScreeningSummary>('/screenings/summary')
  return data
}
