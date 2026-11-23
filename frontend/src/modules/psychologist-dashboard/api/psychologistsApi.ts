import { http } from '../../../shared/api/http'
import type { PsychologistResponse } from '../types/psychologist'

export async function getMyProfile(): Promise<PsychologistResponse> {
  const { data } = await http.get<PsychologistResponse>('/psychologists/me')
  return data
}
