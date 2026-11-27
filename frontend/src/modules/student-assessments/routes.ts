import type { RouteRecordRaw } from 'vue-router'

export const assessmentRoutes: RouteRecordRaw[] = [
  {
    path: 'assessments/:id',
    name: 'assessment-result',
    component: () => import('./views/AssessmentResultView.vue'),
    meta: { requiresAuth: true, roles: ['Psychologist'] },
  },
]
