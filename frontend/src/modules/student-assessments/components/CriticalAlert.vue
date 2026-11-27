<script setup lang="ts">
import { UiAlert } from '../../../shared/components'

// Alerta crítica (PHQ-9A ítem 9, ASQ-A pregunta 5). No tiene botón para cerrarla ni prop para ocultarla:
// si se renderiza, se ve. Quien la use decide mostrarla según lo que devuelve la API.
defineProps<{ title: string }>()
</script>

<template>
  <UiAlert tone="danger" :title="title" role="alert" class="critical-alert">
    <slot />
  </UiAlert>
</template>

<style scoped>
.critical-alert { border-left: 8px solid var(--color-danger-strong); }
.critical-alert :deep(strong) { font-size: 1.0625rem; }
.critical-alert :deep(p) { margin: 4px 0 0; font-size: 0.9375rem; }
</style>
