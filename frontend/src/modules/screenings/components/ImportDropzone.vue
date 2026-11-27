<script setup lang="ts">
import { ref } from 'vue'
import { formatBytes } from '../utils/screening'

// Selector del CSV exportado de Google Forms. Revisa extensión y tamaño antes de enviar (el servidor vuelve a revisar).
const MAX_BYTES = 5 * 1024 * 1024
defineProps<{ disabled?: boolean }>()
const file = defineModel<File | null>({ default: null })
const error = ref('')
const input = ref<HTMLInputElement | null>(null)

function onChange(event: Event): void {
  const chosen = (event.target as HTMLInputElement).files?.[0] ?? null
  error.value = ''
  if (!chosen) { file.value = null; return }
  if (!chosen.name.toLowerCase().endsWith('.csv')) error.value = 'El archivo debe ser .csv (exportado desde Google Forms).'
  else if (chosen.size > MAX_BYTES) error.value = `El archivo pesa ${formatBytes(chosen.size)}; el máximo es 5 MB.`
  else if (chosen.size === 0) error.value = 'El archivo está vacío.'
  file.value = error.value ? null : chosen
  if (error.value && input.value) input.value.value = ''
}

// Permite al padre limpiar la selección ("Elegir otro archivo").
function clear(): void {
  file.value = null
  error.value = ''
  if (input.value) input.value.value = ''
}
defineExpose({ clear })
</script>

<template>
  <div class="field dropzone">
    <label for="screening-file">Archivo CSV de respuestas</label>
    <input
      id="screening-file"
      ref="input"
      type="file"
      accept=".csv,text/csv"
      :disabled="disabled"
      :aria-invalid="error ? 'true' : undefined"
      aria-describedby="screening-file-hint"
      @change="onChange"
    />
    <span id="screening-file-hint" class="hint">
      Exporta las respuestas desde Google Forms (hoja vinculada → Archivo → Descargar → .csv) y sube el archivo completo: solo se agregarán las respuestas nuevas. Máximo 5 MB.
    </span>
    <p v-if="file" class="dropzone-file">{{ file.name }} · {{ formatBytes(file.size) }}</p>
    <span v-if="error" class="error" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.dropzone input[type="file"] { min-height: 44px; padding: 8px; cursor: pointer; }
.dropzone-file { margin: 0; color: var(--color-text-primary); font-weight: 600; overflow-wrap: anywhere; }
</style>
