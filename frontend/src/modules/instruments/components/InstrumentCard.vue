<script setup lang="ts">
import { computed } from 'vue'
import { UiButton, UiCard } from '../../../shared/components'
import type { InstrumentSummary } from '../types/instrument'

const props = defineProps<{ instrument: InstrumentSummary }>()
const emit = defineEmits<{ apply: [code: string] }>()

const itemsText = computed(() =>
  props.instrument.instrumentType === 'Matrix'
    ? `${props.instrument.totalItems} preguntas por sustancia`
    : `${props.instrument.totalItems} preguntas`)
</script>

<template>
  <UiCard :title="instrument.name" class="instrument-card">
    <p v-if="instrument.description" class="instrument-muted">{{ instrument.description }}</p>
    <p v-if="instrument.population" class="instrument-meta">Población: {{ instrument.population }}</p>
    <p v-if="instrument.evalPeriod" class="instrument-meta">Periodo: {{ instrument.evalPeriod }}</p>
    <p class="instrument-meta">{{ itemsText }}</p>
    <div class="instrument-actions">
      <UiButton @click="emit('apply', instrument.code)">Aplicar</UiButton>
    </div>
  </UiCard>
</template>

<style scoped>
.instrument-card { display: flex; flex-direction: column; gap: 4px; }
.instrument-card p { margin: 0; }
.instrument-muted { color: var(--color-text-muted); font-size: 0.8125rem; }
.instrument-meta { color: var(--color-text-secondary); font-size: 0.875rem; }
/* El botón queda al pie de la tarjeta; el padding asegura 16 px de aire sobre él aunque el texto llegue hasta abajo. */
.instrument-actions { margin-top: auto; padding-top: 16px; }
.instrument-card :deep(.section-head) { margin-bottom: 8px; }
</style>
