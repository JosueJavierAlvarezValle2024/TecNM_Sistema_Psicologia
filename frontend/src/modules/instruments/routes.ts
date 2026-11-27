import type { RouteRecordRaw } from 'vue-router'

export const instrumentRoutes: RouteRecordRaw[] = [
  {
    path: 'instruments',
    name: 'instruments',
    component: () => import('./views/InstrumentsView.vue'),
    meta: { requiresAuth: true, roles: ['Psychologist'] },
  },
  {
    path: 'instruments/:code/apply',
    name: 'instrument-apply',
    component: () => import('./views/ApplyInstrumentView.vue'),
    meta: { requiresAuth: true, roles: ['Psychologist'] },
  },
]
