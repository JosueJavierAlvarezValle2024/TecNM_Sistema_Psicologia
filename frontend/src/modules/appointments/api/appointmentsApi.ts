import { http } from '../../../shared/api/http'
import type {
  AppointmentResponse,
  CreateAppointmentRequest,
  StudentSearchResult,
  UpdateAppointmentStatusRequest,
} from '../types/appointment'

export async function getToday(): Promise<AppointmentResponse[]> {
  const { data } = await http.get<AppointmentResponse[]>('/appointments/today')
  return data
}

// from y to son fechas de la clínica (aaaa-mm-dd), ambas inclusive.
export async function getAppointments(from: string, to: string): Promise<AppointmentResponse[]> {
  const { data } = await http.get<AppointmentResponse[]>('/appointments', { params: { from, to } })
  return data
}

export async function searchStudents(q: string): Promise<StudentSearchResult[]> {
  const { data } = await http.get<StudentSearchResult[]>('/appointments/students', { params: { q } })
  return data
}

export async function createAppointment(request: CreateAppointmentRequest): Promise<AppointmentResponse> {
  const { data } = await http.post<AppointmentResponse>('/appointments', request)
  return data
}

export async function updateStatus(id: string, request: UpdateAppointmentStatusRequest): Promise<AppointmentResponse> {
  const { data } = await http.patch<AppointmentResponse>(`/appointments/${id}/status`, request)
  return data
}
