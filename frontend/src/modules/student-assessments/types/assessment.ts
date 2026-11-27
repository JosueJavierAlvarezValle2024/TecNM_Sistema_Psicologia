export type InstrumentType = 'Standard' | 'Subscale' | 'Matrix'
export type Tone = 'success' | 'info' | 'warning' | 'danger'

export interface ResponseOption {
  value: number
  label: string
}

// Lo que se manda a POST /api/assessments/apply. El cliente solo manda respuestas:
// nunca puntajes, niveles ni alertas (los calcula el servidor).
export interface ApplyAssessmentRequest {
  requestId: string
  instrumentCode: string
  studentId: string
  appointmentId?: string
  answers?: Record<string, number>
  substanceAnswers?: Record<string, Record<string, number>>
  functionalDifficulty?: number
  traumaticEvent?: string
  notes?: string
}

export interface AssessmentResponse {
  id: string
  appliedAt: string
  instrument: { code: string; name: string; instrumentType: InstrumentType; maxScore: number | null }
  student: { personId: string; studentNumber: string; name: string; programName: string }
  appointmentId: string | null
  totalScore: number | null
  riskLevel: string
  criticalFlag: boolean
  criticalDetails: string | null
  subscales: { name: string; score: number; maxScore: number }[]
  substances: { name: string; used: boolean; score: number; maxScore: number; level: string }[]
  answers: {
    itemNumber: number
    questionText: string
    value: number
    label: string
    isCritical: boolean
    substance: string | null
  }[]
  functionalDifficulty: ResponseOption | null
  traumaticEvent: string | null
  notes: string | null
  // Fase 3B: origen. Las importadas traen la marca temporal del formulario, el semestre y quién importó.
  source: 'Manual' | 'Import'
  submittedAt: string | null
  semester: number | null
  importedBy: string | null
}

export interface AssessmentSummary {
  id: string
  appliedAt: string
  instrumentCode: string
  instrumentName: string
  studentName: string
  studentNumber: string
  riskLevel: string
  criticalFlag: boolean
}
