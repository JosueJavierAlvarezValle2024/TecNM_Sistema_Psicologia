export type AppointmentStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'NoShow'
export type ClosingStatus = Exclude<AppointmentStatus, 'Scheduled'>

export interface AppointmentStudent {
  personId: string
  studentNumber: string
  name: string
  programName: string
}

export interface AppointmentResponse {
  id: string
  scheduledAt: string
  durationMin: number
  reason: string
  status: AppointmentStatus
  notes: string | null
  createdAt: string
  student: AppointmentStudent
}

export interface StudentSearchResult {
  personId: string
  studentNumber: string
  name: string
  programName: string
}

export interface CreateAppointmentRequest {
  studentId: string
  date: string
  time: string
  durationMin: number
  reason: string
}

export interface UpdateAppointmentStatusRequest {
  status: ClosingStatus
  notes?: string
}
