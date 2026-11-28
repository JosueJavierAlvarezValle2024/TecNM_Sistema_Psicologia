import type { RouteRecordRaw } from 'vue-router'

export const patientRecordRoutes: RouteRecordRaw[] = [
  {
    path: 'screenings/students/:studentId/record',
    name: 'student-record',
    component: () => import('./views/StudentRecordView.vue'),
    meta: { requiresAuth: true, roles: ['Psychologist'] },
  },
]
