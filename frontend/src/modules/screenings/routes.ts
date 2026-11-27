import type { RouteRecordRaw } from 'vue-router'

const meta = { requiresAuth: true, roles: ['Psychologist' as const] }

export const screeningRoutes: RouteRecordRaw[] = [
  { path: 'screenings', name: 'screenings', component: () => import('./views/ScreeningsView.vue'), meta },
  { path: 'screenings/import', name: 'screening-import', component: () => import('./views/ScreeningImportView.vue'), meta },
  {
    path: 'screenings/students/:studentId',
    name: 'screening-student',
    component: () => import('./views/ScreeningStudentView.vue'),
    meta,
  },
]
