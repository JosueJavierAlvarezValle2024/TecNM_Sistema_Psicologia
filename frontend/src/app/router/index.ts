import { isAxiosError } from 'axios'
import { createRouter, createWebHistory } from 'vue-router'

import { appointmentRoutes } from '../../modules/appointments'
import { authRoutes, authenticatedAuthRoutes, useCurrentUser } from '../../modules/auth'
import type { UserRole } from '../../modules/auth'
import { instrumentRoutes } from '../../modules/instruments'
import { patientRecordRoutes } from '../../modules/patient-records'
import { psychologistRoutes } from '../../modules/psychologist-dashboard'
import { screeningRoutes } from '../../modules/screenings'
import { assessmentRoutes } from '../../modules/student-assessments'
import {
  clearSessionMarker,
  hasActiveSession,
} from '../../shared/utils/sessionCookie'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    roles?: UserRole[]
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...authRoutes,
    {
      path: '/',
      component: () => import('../layouts/MainLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        ...authenticatedAuthRoutes, ...psychologistRoutes, ...appointmentRoutes, ...instrumentRoutes, ...assessmentRoutes,
        ...screeningRoutes, ...patientRecordRoutes,
      ],
    },
  ],
  scrollBehavior(to, _from, savedPosition) {
    return savedPosition ?? (to.hash ? { el: to.hash, top: 24 } : { top: 0 })
  },
})

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return true

  const { clearCurrentUser, ensureCurrentUser } = useCurrentUser()

  if (!hasActiveSession()) {
    clearSessionMarker()
    clearCurrentUser()
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }

  // El rol solo se conoce preguntando a la API (auth_token es httpOnly).
  const allowedRoles = to.meta.roles
  try {
    const user = await ensureCurrentUser()
    if (allowedRoles && !allowedRoles.includes(user.role)) return { name: 'session' }
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) {
      clearSessionMarker()
      clearCurrentUser()
      return { name: 'login', query: { redirect: to.fullPath } }
    }
    // Sin poder confirmar el rol, una ruta restringida no se muestra.
    if (allowedRoles) return { name: 'session' }
  }

  return true
})

const routeTitles: Record<string, string> = {
  login: 'Acceso institucional | TecNM',
  'psychologist-dashboard': 'Panel del psicólogo | TecNM',
  agenda: 'Agenda | TecNM',
  instruments: 'Instrumentos | TecNM',
  'instrument-apply': 'Aplicar instrumento | TecNM',
  'assessment-result': 'Resultado | TecNM',
  screenings: 'Tamizajes | TecNM',
  'screening-import': 'Importar respuestas | TecNM',
  'screening-student': 'Historial de tamizaje | TecNM',
  'student-record': 'Expediente del alumno | TecNM',
}

router.afterEach((to) => {
  document.title = routeTitles[String(to.name)] ?? 'Mi información | TecNM'
})

// "Atrás"/"Adelante" pueden restaurar la página entera desde la caché del navegador (bfcache):
// no se ejecuta el guard ni se pide nada a la API, y se verían los datos de antes de cerrar sesión.
// index.html se sirve con Cache-Control: no-store para evitarlo; esto es la segunda capa:
// se oculta la página, se revalida la sesión contra el servidor y, si ya no existe, se va al login.
async function revalidateRestoredPage(): Promise<void> {
  const route = router.currentRoute.value
  if (!route.meta.requiresAuth) return

  const { clearCurrentUser, ensureCurrentUser } = useCurrentUser()
  const toLogin = () => router.replace({ name: 'login', query: { redirect: route.fullPath } })
  clearCurrentUser()
  document.documentElement.style.visibility = 'hidden'
  try {
    if (!hasActiveSession()) {
      clearSessionMarker()
      await toLogin()
      return
    }
    await ensureCurrentUser()
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) {
      clearSessionMarker()
      await toLogin()
    }
  } finally {
    document.documentElement.style.visibility = ''
  }
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted) void revalidateRestoredPage()
})

export default router
