<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'
import { GroupBadge } from '../../screenings'
import type { GroupFilter, ScreeningSummary } from '../../screenings'

// Contadores del panel (Fase 5). Cada tarjeta es un enlace a la lista de Tamizajes ya filtrada o a la Agenda de hoy.
// Las cifras de tamizaje vienen del servidor y son iguales al total de la lista con ese filtro.
const props = defineProps<{ summary: ScreeningSummary | null; todayTotal: number | null; todayPending: number }>()

type Card = { id: string; value: number; text: string; to: RouteLocationRaw; label: string; group?: GroupFilter; critical?: boolean; extra?: string }

const students = (n: number): string => (n === 1 ? '1 alumno' : `${n} alumnos`)
const groupNames: Record<Exclude<GroupFilter, 'none'>, string> = { A: 'grupo A', B: 'grupo B', C: 'grupo C', D: 'grupo D' }

const cards = computed<Card[]>(() => {
  const list: Card[] = []
  if (props.todayTotal !== null) {
    const pending = props.todayPending === 1 ? '1 pendiente' : `${props.todayPending} pendientes`
    list.push({ id: 'today', value: props.todayTotal, text: 'Citas de hoy', extra: pending, to: { name: 'agenda' },
      label: `${props.todayTotal} citas de hoy, ${pending}. Ver agenda de hoy` })
  }
  const s = props.summary
  if (s) {
    list.push({ id: 'critical', value: s.criticalStudents, text: 'Con alerta crítica en el tamizaje', critical: true,
      extra: 'Incluye alertas del historial', to: { name: 'screenings', query: { critical: 'true' } },
      label: `${students(s.criticalStudents)} con alerta crítica en el tamizaje, incluidas las del historial. Ver en Tamizajes` })
    for (const code of ['D', 'C', 'B', 'A'] as const)
      list.push({ id: `group-${code}`, value: s.groups[code], text: '', group: code, to: { name: 'screenings', query: { group: code } },
        label: `${students(s.groups[code])} en el ${groupNames[code]}. Ver en Tamizajes` })
    list.push({ id: 'group-none', value: s.groups.none, text: '', group: 'none', to: { name: 'screenings', query: { group: 'none' } },
      label: `${students(s.groups.none)} sin grupo de atención. Ver en Tamizajes` })
  }
  return list
})
</script>

<template>
  <ul class="summary-grid" aria-label="Resumen">
    <li v-for="card in cards" :key="card.id">
      <RouterLink class="summary-card" :class="{ critical: card.critical }" :to="card.to" :aria-label="card.label" :data-card="card.id">
        <span class="summary-value">{{ card.value }}</span>
        <GroupBadge v-if="card.group" :code="card.group === 'none' ? null : card.group" :label="null" :incomplete="card.group === 'none'" />
        <span v-else class="summary-text">{{ card.text }}</span>
        <span v-if="card.extra" class="summary-extra">{{ card.extra }}</span>
      </RouterLink>
    </li>
  </ul>
</template>

<style scoped>
.summary-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr)); gap: 16px;
  margin: 0; padding: 0; list-style: none;
}
.summary-grid li { min-width: 0; display: grid; }
/* Tarjeta KPI de DESIGN.md: borde superior de 4 px y cifra grande. */
.summary-card {
  display: grid; align-content: start; gap: 8px; min-height: 44px; padding: 16px;
  background: var(--color-surface-white); border: 1px solid var(--color-border); border-top: 4px solid var(--color-accent);
  border-radius: 12px; box-shadow: var(--card-shadow); color: var(--color-text-primary); text-decoration: none;
  transition: border-color 0.15s ease;
}
.summary-card:hover { border-color: var(--color-border-focus); border-top-color: var(--color-accent); }
.summary-card.critical, .summary-card.critical:hover { border-top-color: var(--color-danger-strong); }
.summary-card.critical .summary-text { color: var(--color-danger-text); }
.summary-value { font-size: 2rem; line-height: 1.1; font-weight: 700; }
.summary-text { font-weight: 600; overflow-wrap: anywhere; }
.summary-extra { color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
.summary-card :deep(.group-badge) { justify-self: start; }
</style>
