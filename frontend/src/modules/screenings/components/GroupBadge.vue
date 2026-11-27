<script setup lang="ts">
import { computed } from 'vue'
import { UiBadge } from '../../../shared/components'
import type { GroupCode } from '../types/screening'

// Grupo de atención con color Y texto. El grupo y su texto los calcula el servidor; aquí solo se pintan.
// A verde, B amarillo, C naranja, D rojo (colores del plan). "Sin grupo" en azul informativo.
const props = defineProps<{ code: GroupCode | null; label: string | null; incomplete: boolean }>()

// C usa "warning" como base y la clase .group-c lo vuelve naranja.
const tones = { A: 'success', B: 'warning', C: 'warning', D: 'danger' } as const
const tone = computed(() => (props.code ? tones[props.code] : 'info'))
const text = computed(() => {
  if (!props.code) return props.incomplete ? 'Sin grupo · tamizaje incompleto' : 'Sin grupo'
  return `Grupo ${props.code}${props.label ? ` · ${props.label}` : ''}${props.incomplete ? ' · incompleto' : ''}`
})
</script>

<template>
  <UiBadge :tone="tone" class="group-badge" :class="{ 'group-c': code === 'C' }" :data-group="code ?? 'none'">{{ text }}</UiBadge>
</template>

<style scoped>
.group-badge { white-space: normal; font-weight: 700; }
/* Naranja del grupo C, SOLO en este módulo: 35 % del token de advertencia (amarillo) y 65 % del de peligro (rojo).
   Reemplaza las variables que usa .badge; no toca UiBadge ni los tokens globales, y se adapta solo al tema oscuro. */
.group-c {
  --badge-bg: color-mix(in srgb, var(--color-warning-badge) 35%, var(--color-danger-badge));
  --state-text: color-mix(in srgb, var(--color-warning-text) 35%, var(--color-danger-text));
  --state-border: color-mix(in srgb, var(--color-warning-border) 35%, var(--color-danger-border));
}
</style>
