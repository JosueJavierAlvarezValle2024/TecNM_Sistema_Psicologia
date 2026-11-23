import type { CatalogResponse } from '../../auth'

export interface PsychologistEmployeeResponse {
  personId: string
  employeeNumber: string
  jobTitle: string
  hireDate: string | null
  isActive: boolean
  isTeacher: boolean
  isAdministrative: boolean
  department: CatalogResponse
}

export interface PsychologistResponse {
  personId: string
  name: string
  institutionalEmail: string
  licenseNumber: string | null
  specialty: string | null
  isActive: boolean
  employee: PsychologistEmployeeResponse
}
