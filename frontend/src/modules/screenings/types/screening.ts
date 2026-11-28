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
  group: GroupSummary
}

// ---- Grupo de atención (Fase 4, specs/classification.spec.md). Lo calcula SOLO el servidor. ----
export type GroupCode = 'A' | 'B' | 'C' | 'D'

export interface GroupSummary {
  code: GroupCode | null
  label: string | null
  incomplete: boolean
  missing: string[]
}

export interface ClassificationReason {
  kind: 'CriticalAlert' | 'InstrumentLevel' | 'NotAnswered'
  instrumentCode: string | null
  substance: string | null
  riskLevel: string | null
  totalScore: number | null
  appliedAt: string | null
  source: 'Import' | 'Manual' | null
  assessmentId: string | null
  group: GroupCode | null
  decisive: boolean
  text: string
}

export interface StudentClassification {
  group: GroupCode | null
  label: string | null
  suggestedAction: string | null
  incomplete: boolean
  missing: string[]
  reasons: ClassificationReason[]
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
  classification: StudentClassification
}

export type ScreeningSort = 'recent' | 'critical' | 'name' | 'group'
// Filtro de grupo: A–D o 'none' (sin grupo).
export type GroupFilter = GroupCode | 'none'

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
  groups: GroupFilter[]
  page: number
}

// Contadores del panel (Fase 5): cada cifra = total de la lista con ese filtro. groups trae A, B, C, D y none.
export interface ScreeningSummary {
  totalStudents: number
  criticalStudents: number
  groups: Record<GroupFilter, number>
}
