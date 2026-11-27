import { http } from '../../../shared/api/http'
import type { InstrumentDetail, InstrumentSummary, StudentAppointment, StudentOption } from '../types/instrument'

export async function getInstruments(): Promise<InstrumentSummary[]> {
  const { data } = await http.get<InstrumentSummary[]>('/instruments')
  return data
}

export async function getInstrument(code: string): Promise<InstrumentDetail> {
  const { data } = await http.get<InstrumentDetail>(`/instruments/${encodeURIComponent(code)}/items`)
  return data
}

// Mismo buscador que usa la agenda (solo alumnos vigentes). Se llama aquí directo para no depender del módulo de citas.
export async function searchStudents(q: string): Promise<StudentOption[]> {
  const { data } = await http.get<StudentOption[]>('/appointments/students', { params: { q } })
  return data
}

// Citas propias del alumno en un día (fecha de la clínica, aaaa-mm-dd).
export async function getStudentAppointmentsOn(day: string, studentId: string): Promise<StudentAppointment[]> {
  const { data } = await http.get<StudentAppointment[]>('/appointments', { params: { from: day, to: day, studentId } })
  return data
}
