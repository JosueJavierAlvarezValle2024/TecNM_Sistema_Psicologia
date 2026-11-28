import type { AppointmentResponse } from '../../appointments'
import type { ManualAssessmentItem, ScreeningSubmissionItem, StudentClassification } from '../../screenings'

// Igual a PatientRecordResponse del backend (specs/patient-records.spec.md).
export interface RecordStudent {
  studentId: string
  studentNumber: string
  name: string
  programName: string
  institutionalEmail: string
  latestSemester: number | null
}

export type TimelineKind = 'Screening' | 'ManualAssessment' | 'Appointment'

// Solo viene lleno el campo del tipo de entrada.
export interface RecordTimelineItem {
  kind: TimelineKind
  at: string
  screening: ScreeningSubmissionItem | null
  assessment: ManualAssessmentItem | null
  appointment: AppointmentResponse | null
}

export interface PatientRecord {
  student: RecordStudent
  classification: StudentClassification
  hasCriticalAlert: boolean
  timeline: RecordTimelineItem[]
  generatedAt: string
  generatedBy: string
}
