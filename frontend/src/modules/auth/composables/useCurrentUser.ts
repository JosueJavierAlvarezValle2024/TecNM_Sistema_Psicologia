import { ref } from 'vue'

import { http } from '../../../shared/api/http'
import type { UserResponse } from '../types/auth'

// Usuario de la sesión en memoria. El rol no se puede leer de las cookies
// (auth_token es httpOnly), así que se obtiene de UserResponse.role.
const currentUser = ref<UserResponse | null>(null)
let pendingRequest: Promise<UserResponse> | null = null
// Cambia cada vez que se limpia la sesión: una consulta a /auth/me que termine después
// (por ejemplo, iniciada antes de cerrar sesión) ya no vuelve a guardar al usuario.
let generation = 0

function setCurrentUser(user: UserResponse): void {
  currentUser.value = user
}

function clearCurrentUser(): void {
  currentUser.value = null
  pendingRequest = null
  generation += 1
}

// Devuelve el usuario en memoria o lo consulta una sola vez a /auth/me.
// Si ya hay una consulta en curso, la reutiliza para no duplicar peticiones.
function ensureCurrentUser(): Promise<UserResponse> {
  if (currentUser.value) return Promise.resolve(currentUser.value)

  if (pendingRequest) return pendingRequest
  const requestGeneration = generation
  const request = http
    .get<UserResponse>('/auth/me')
    .then(({ data }) => {
      if (requestGeneration === generation) currentUser.value = data
      return data
    })
    .finally(() => {
      if (pendingRequest === request) pendingRequest = null
    })
  pendingRequest = request

  return request
}

export function useCurrentUser() {
  return { currentUser, setCurrentUser, clearCurrentUser, ensureCurrentUser }
}
