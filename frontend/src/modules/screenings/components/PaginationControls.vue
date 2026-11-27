<script setup lang="ts">
import { computed } from 'vue'
import { UiButton } from '../../../shared/components'

// Paginación del servidor con la convención page/limit de la plantilla. No existe un componente compartido.
const props = defineProps<{ page: number; limit: number; total: number; disabled?: boolean }>()
const emit = defineEmits<{ go: [page: number] }>()

const pages = computed(() => Math.max(1, Math.ceil(props.total / props.limit)))
const first = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.limit + 1))
const last = computed(() => Math.min(props.total, props.page * props.limit))
</script>

<template>
  <nav v-if="total > 0" class="pagination" aria-label="Paginación">
    <p class="pagination-text" aria-live="polite">
      Mostrando {{ first }}–{{ last }} de {{ total }} · <span aria-current="page">Página {{ page }} de {{ pages }}</span>
    </p>
    <div class="pagination-buttons">
      <UiButton variant="secondary" :disabled="disabled || page <= 1" @click="emit('go', page - 1)">Anterior</UiButton>
      <UiButton variant="secondary" :disabled="disabled || page >= pages" @click="emit('go', page + 1)">Siguiente</UiButton>
    </div>
  </nav>
</template>

<style scoped>
.pagination { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.pagination-text { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; }
.pagination-buttons { display: flex; gap: 8px; }
</style>
