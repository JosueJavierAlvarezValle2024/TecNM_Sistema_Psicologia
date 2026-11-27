import { http } from '../../../shared/api/http'
import type { ApplyAssessmentRequest, AssessmentResponse, AssessmentSummary } from '../types/assessment'

// 201 si se guardó ahora y 200 si el requestId ya existía: en ambos casos llega la misma aplicación.
export async function applyAssessment(request: ApplyAssessmentRequest): Promise<AssessmentResponse> {
  const { data } = await http.post<AssessmentResponse>('/assessments/apply', request)
  return data
}

export async function getAssessment(id: string): Promise<AssessmentResponse> {
  const { data } = await http.get<AssessmentResponse>(`/assessments/${encodeURIComponent(id)}`)
  return data
}

export async function getRecentAssessments(): Promise<AssessmentSummary[]> {
  const { data } = await http.get<AssessmentSummary[]>('/assessments/recent')
  return data
}
