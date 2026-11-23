import type { RouteRecordRaw } from 'vue-router'

export const psychologistRoutes: RouteRecordRaw[] = [
  {
    path: 'psychologist',
    name: 'psychologist-dashboard',
    component: () => import('./views/PsychologistDashboardView.vue'),
    meta: { requiresAuth: true, roles: ['Psychologist'] },
  },
]
