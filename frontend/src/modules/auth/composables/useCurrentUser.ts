import { ref } from 'vue'

import { http } from '../../../shared/api/http'
import type { UserResponse } from '../types/auth'

// Usuario de la sesión en memoria. El rol no se puede leer de las cookies
// (auth_token es httpOnly), así que se obtiene de UserResponse.role.
const currentUser = ref<UserResponse | null>(null)
let pendingRequest: Promise<UserResponse> | null = null

function setCurrentUser(user: UserResponse): void {
  currentUser.value = user
}

function clearCurrentUser(): void {
  currentUser.value = null
}

// Devuelve el usuario en memoria o lo consulta una sola vez a /auth/me.
// Si ya hay una consulta en curso, la reutiliza para no duplicar peticiones.
function ensureCurrentUser(): Promise<UserResponse> {
  if (currentUser.value) return Promise.resolve(currentUser.value)

  pendingRequest ??= http
    .get<UserResponse>('/auth/me')
    .then(({ data }) => {
      currentUser.value = data
      return data
    })
    .finally(() => {
      pendingRequest = null
    })

  return pendingRequest
}

export function useCurrentUser() {
  return { currentUser, setCurrentUser, clearCurrentUser, ensureCurrentUser }
}
