// Espejo de los DTOs de la API de tamizajes (specs/screenings.spec.md). El frontend no calcula nada.

export interface ImportInstrumentResult {
  code: string
  status: 'Valid' | 'NotAnswered' | 'Error'
  totalScore: number | null
  riskLevel: string | null
  criticalFlag: boolean
  error: string | null
}

export interface ImportRowResult {
  row: number
  status: 'New' | 'Duplicate' | 'Error'
  studentNumber: string | null
  studentName: string | null
  studentIsNew: boolean
  submittedAt: string | null
  semester: number | null
  instruments: ImportInstrumentResult[]
  errors: string[]
}

// "Revisar de inmediato": toda fila con respuesta crítica, aunque se haya rechazado.
export interface CriticalAlertItem {
  row: number
  studentNumber: string | null
  studentName: string | null
  instrumentCode: string
  answer: string
  details: string
  inErrorRow: boolean
  rejectionReason: string | null
  assessmentId: string | null
}

// La vista previa y el resumen tienen la misma forma; el resumen trae importId e importedAt.
export interface ImportPreview {
  fileName: string | null
  fileSha256: string
  totalRows: number
  newRows: number
  duplicateRows: number
  errorRows: number
  newStudents: number
  fileWarnings: string[]
  // Columnas sin reconocer en PHQ-9A o ASQ-A (alertas críticas): impiden confirmar la importación.
  blockingErrors: string[]
  criticalAlerts: CriticalAlertItem[]
  rows: ImportRowResult[]
  importId: string | null
  importedAt: string | null
  assessmentsCreated: number
}

export interface PagedResult<T> {
  items: T[]
  page: number
  limit: number
  total: number
}

export interface ScreeningInstrumentItem {
  code: string
  riskLevel: string
  totalScore: number | null
  criticalFlag: boolean
  assessmentId: string
}

export interface ScreeningStudentItem {
  studentId: string
  studentNumber: string
  name: string
  programName: string
  semester: number | null
  lastSubmittedAt: string
  submissionsCount: number
  latestCritical: boolean
  historyCritical: boolean
  instruments: ScreeningInstrumentItem[]
}

export interface ScreeningSubmissionItem {
  id: string
  submittedAt: string
  semester: number | null
  importedAt: string
  importedBy: string
  instruments: ScreeningInstrumentItem[]
}

export interface ManualAssessmentItem {
  assessmentId: string
  appliedAt: string
  code: string
  riskLevel: string
  totalScore: number | null
  criticalFlag: boolean
}

export interface ScreeningStudentDetail {
  studentId: string
  studentNumber: string
  name: string
  programName: string
  institutionalEmail: string
  submissions: ScreeningSubmissionItem[]
  manualAssessments: ManualAssessmentItem[]
}

export type ScreeningSort = 'recent' | 'critical' | 'name'

// Filtros de la lista. Viven en la URL para que recargar, "atrás" y los enlaces conserven la vista.
export interface ScreeningFilters {
  q: string
  critical: boolean
  lastImport: boolean
  instrument: string
  level: string
  from: string
  to: string
  sort: ScreeningSort
  page: number
}
