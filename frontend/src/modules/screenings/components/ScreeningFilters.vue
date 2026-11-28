<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { UiButton, UiChip, UiField, UiLayout } from '../../../shared/components'
import { riskLabel } from '../../student-assessments'
import type { GroupFilter, ScreeningFilters, ScreeningSort } from '../types/screening'
import { GROUP_FILTERS, hasActiveFilters, instrumentShortNames, levelsByInstrument } from '../utils/screening'

// Búsqueda, filtros y orden. No guarda estado propio salvo el texto que se está escribiendo:
// la fuente de verdad son los filtros de la URL que recibe del padre.
const props = defineProps<{ filters: ScreeningFilters; disabled?: boolean }>()
const emit = defineEmits<{ change: [patch: Partial<ScreeningFilters>]; clear: [] }>()

const search = ref(props.filters.q)
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => props.filters.q, (value) => { if (value !== search.value.trim()) search.value = value })
onBeforeUnmount(() => clearTimeout(timer))

// Espera ~300 ms al escribir; con 1 carácter no busca (la API pide 2 o más).
function onSearch(value: string): void {
  search.value = value
  clearTimeout(timer)
  timer = setTimeout(() => {
    const q = value.trim()
    if (q.length === 1) return
    if (q !== props.filters.q) emit('change', { q })
  }, 300)
}

const instrumentOptions = [{ value: '', label: 'Todos' },
  ...Object.entries(instrumentShortNames).map(([value, label]) => ({ value, label }))]
const levelOptions = computed(() => [{ value: '', label: 'Todos' },
  ...(levelsByInstrument[props.filters.instrument] ?? []).map((value) => ({ value, label: riskLabel(value) }))])
const sortOptions: { value: ScreeningSort; label: string }[] = [
  { value: 'recent', label: 'Más reciente primero' },
  { value: 'critical', label: 'Alertas primero' },
  { value: 'name', label: 'Nombre (A–Z)' },
  { value: 'group', label: 'Grupo de atención (D primero)' },
]

// Filtro por grupo de atención (Fase 4): se pueden combinar; el orden en la URL es fijo.
const groupLabel = (group: GroupFilter): string => (group === 'none' ? 'Sin grupo' : `Grupo ${group}`)
function toggleGroup(group: GroupFilter): void {
  const next = props.filters.groups.includes(group)
    ? props.filters.groups.filter((item) => item !== group)
    : GROUP_FILTERS.filter((item) => item === group || props.filters.groups.includes(item))
  emit('change', { groups: next })
}
</script>

<template>
  <div class="screening-filters" role="search">
    <UiLayout kind="stack">
      <UiField
        :model-value="search"
        label="Buscar por matrícula o nombre"
        type="search"
        autocomplete="off"
        hint="Escribe al menos 2 caracteres."
        @update:model-value="onSearch"
      />
      <UiLayout kind="row" aria-label="Filtros rápidos">
        <UiChip :pressed="filters.critical" :disabled="disabled" @click="emit('change', { critical: !filters.critical })">
          Con alertas críticas
        </UiChip>
        <UiChip :pressed="filters.lastImport" :disabled="disabled" @click="emit('change', { lastImport: !filters.lastImport })">
          Agregados en mi última importación
        </UiChip>
      </UiLayout>
      <div class="group-filter" role="group" aria-labelledby="group-filter-label" aria-describedby="group-filter-help">
        <span id="group-filter-label" class="group-filter-label">Grupo de atención</span>
        <span id="group-filter-help" class="group-filter-help">Puedes elegir varios grupos.</span>
        <UiLayout kind="row">
          <!-- "Todos": activo cuando no hay grupo elegido; al pulsarlo quita la selección del filtro de grupo. -->
          <UiChip
            class="group-chip"
            :pressed="filters.groups.length === 0"
            :disabled="disabled"
            @click="filters.groups.length && emit('change', { groups: [] })"
          >
            <span v-if="filters.groups.length === 0" class="chip-check" aria-hidden="true">✓</span>Todos
          </UiChip>
          <UiChip
            v-for="group in GROUP_FILTERS"
            :key="group"
            class="group-chip"
            :pressed="filters.groups.includes(group)"
            :disabled="disabled"
            @click="toggleGroup(group)"
          >
            <span v-if="filters.groups.includes(group)" class="chip-check" aria-hidden="true">✓</span>{{ groupLabel(group) }}
          </UiChip>
        </UiLayout>
      </div>
      <div class="filter-grid">
        <UiField
          :model-value="filters.instrument"
          as="select"
          label="Instrumento"
          :options="instrumentOptions"
          :disabled="disabled"
          @update:model-value="(value) => emit('change', { instrument: value, level: '' })"
        />
        <UiField
          :model-value="filters.level"
          as="select"
          label="Nivel de riesgo"
          :options="levelOptions"
          :disabled="disabled || !filters.instrument"
          :hint="filters.instrument ? undefined : 'Elige primero un instrumento.'"
          @update:model-value="(value) => emit('change', { level: value })"
        />
        <UiField
          :model-value="filters.from"
          type="date"
          label="Respondió desde"
          :max="filters.to || undefined"
          :disabled="disabled"
          @update:model-value="(value) => emit('change', { from: value })"
        />
        <UiField
          :model-value="filters.to"
          type="date"
          label="Respondió hasta"
          :min="filters.from || undefined"
          :disabled="disabled"
          @update:model-value="(value) => emit('change', { to: value })"
        />
        <UiField
          :model-value="filters.sort"
          as="select"
          label="Ordenar"
          :options="sortOptions"
          :disabled="disabled"
          @update:model-value="(value) => emit('change', { sort: value as ScreeningSort })"
        />
      </div>
      <UiLayout v-if="hasActiveFilters(filters)" kind="row">
        <UiButton variant="secondary" :disabled="disabled" @click="search = ''; emit('clear')">Limpiar filtros</UiButton>
      </UiLayout>
    </UiLayout>
  </div>
</template>

<style scoped>
.group-filter { display: grid; gap: 8px; }
.group-filter-label { color: var(--color-text-primary); font-size: 0.875rem; font-weight: 600; }
.group-filter-help { color: var(--color-text-secondary); font-size: 0.875rem; }
/* Botón de grupo elegido: palomita y borde más fuerte (borde + sombra interior, sin cambiar el tamaño). Solo en este módulo. */
.group-chip[aria-pressed="true"] {
  /* --color-border-focus: azul marino en claro (11.4:1) y azul claro en oscuro (6.5:1); --color-primary en oscuro solo da 2.6:1. */
  border-color: var(--color-border-focus);
  box-shadow: inset 0 0 0 1px var(--color-border-focus);
  font-weight: 600;
}
.chip-check { margin-right: 6px; font-weight: 700; }
.filter-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; align-items: start; }
</style>
