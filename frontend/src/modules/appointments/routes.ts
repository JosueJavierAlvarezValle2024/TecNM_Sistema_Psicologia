import type { RouteRecordRaw } from 'vue-router'

export const appointmentRoutes: RouteRecordRaw[] = [
  {
    path: 'agenda',
    name: 'agenda',
    component: () => import('./views/AgendaView.vue'),
    meta: { requiresAuth: true, roles: ['Psychologist'] },
  },
]
