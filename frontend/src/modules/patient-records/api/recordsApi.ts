import { http } from '../../../shared/api/http'
import type { PatientRecord } from '../types/record'

// Expediente del alumno: datos, grupo de atención con el "por qué" e historial cronológico.
export async function getPatientRecord(studentId: string): Promise<PatientRecord> {
  const { data } = await http.get<PatientRecord>(`/patients/${encodeURIComponent(studentId)}/record`)
  return data
}
