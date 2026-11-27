import type { InstrumentType, ResponseOption } from '../../student-assessments'

export interface InstrumentSummary {
  code: string
  name: string
  description: string | null
  population: string | null
  evalPeriod: string | null
  instrumentType: InstrumentType
  totalItems: number
  maxScore: number | null
}

export interface InstrumentItem {
  itemNumber: number
  questionText: string
  subscale: string | null
  isCritical: boolean
  options: ResponseOption[]
}

export interface InstrumentDetail extends InstrumentSummary {
  items: InstrumentItem[]
  substances: { name: string; sortOrder: number }[]
}

// Alumno agendable devuelto por GET /api/appointments/students (mismo buscador que la agenda).
export interface StudentOption {
  personId: string
  studentNumber: string
  name: string
  programName: string
}

// Cita de hoy del alumno, para vincularla de forma opcional a la aplicación.
export interface StudentAppointment {
  id: string
  scheduledAt: string
  durationMin: number
  reason: string
  status: string
}
