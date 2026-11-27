<script setup lang="ts">
import { computed } from 'vue'
import type { Tone } from '../types/assessment'

// Barra de puntaje de solo lectura. No existe una barra compartida (UiRange es un control editable).
// El color acompaña al número, nunca lo reemplaza: el texto "12 de 21" siempre se ve.
const props = withDefaults(defineProps<{
  label: string
  value: number
  max: number
  tone?: Tone | 'primary'
}>(), { tone: 'primary' })

const percent = computed(() => (props.max > 0 ? Math.min(100, Math.max(0, (props.value / props.max) * 100)) : 0))
</script>

<template>
  <div class="score-bar" :class="`tone-${tone}`">
    <div class="score-bar-head">
      <span>{{ label }}</span>
      <strong>{{ value }} de {{ max }}</strong>
    </div>
    <div
      class="score-bar-track"
      role="meter"
      :aria-label="`${label}: ${value} de ${max}`"
      aria-valuemin="0"
      :aria-valuemax="max"
      :aria-valuenow="value"
    >
      <div class="score-bar-fill" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>

<style scoped>
.score-bar { display: grid; gap: 4px; --bar-color: var(--color-primary); }
.score-bar.tone-success { --bar-color: var(--color-success); }
.score-bar.tone-info { --bar-color: var(--color-info); }
.score-bar.tone-warning { --bar-color: var(--color-warning); }
.score-bar.tone-danger { --bar-color: var(--color-danger); }
.score-bar-head { display: flex; justify-content: space-between; gap: 12px; font-size: 0.875rem; color: var(--color-text-secondary); }
.score-bar-head strong { color: var(--color-text-primary); }
.score-bar-track {
  height: 12px; overflow: hidden; border-radius: 6px;
  border: 1px solid var(--color-border-medium); background: var(--color-border);
}
.score-bar-fill { height: 100%; border-radius: 6px; background: var(--bar-color); }
</style>
