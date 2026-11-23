import { http } from '../../../shared/api/http'
import { useCurrentUser } from '../composables/useCurrentUser'
import type { LoginRequest, UserResponse } from '../types/auth'

const { setCurrentUser, clearCurrentUser } = useCurrentUser()

export async function login(credentials: LoginRequest): Promise<UserResponse> {
  const { data } = await http.post<UserResponse>('/auth/login', credentials)
  setCurrentUser(data)
  return data
}

export async function me(): Promise<UserResponse> {
  const { data } = await http.get<UserResponse>('/auth/me')
  return data
}

export async function logout(): Promise<void> {
  try {
    await http.post('/auth/logout')
  } finally {
    clearCurrentUser()
  }
}
