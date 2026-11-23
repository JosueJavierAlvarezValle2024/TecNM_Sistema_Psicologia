export { authRoutes, authenticatedAuthRoutes } from './routes'
export type { CatalogResponse, LoginRequest, UserResponse, UserRole } from './types/auth'
export { default as LogoutButton } from './components/LogoutButton.vue'
export { useCurrentUser } from './composables/useCurrentUser'
