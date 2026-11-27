<script setup lang="ts">
import { computed } from 'vue'
import { UiBadge, UiRadio } from '../../../shared/components'
import { CriticalAlert, criticalCopy } from '../../student-assessments'
import type { InstrumentItem } from '../types/instrument'

const props = defineProps<{
  item: InstrumentItem
  label: string
  name: string
  instrumentCode: string
  disabled?: boolean
}>()
const model = defineModel<number | null>({ default: null })

// Aviso EN VIVO mientras se responde: se enciende con cualquier respuesta de riesgo en un ítem crítico
// (PHQ-9A ítem 9 distinta de "Nunca"; ASQ-A pregunta 5 = "Sí"). Es solo un aviso adicional:
// la alerta oficial la calcula y la guarda el servidor, y se muestra en el resultado.
const showLiveAlert = computed(() => props.item.isCritical && model.value !== null && model.value > 0)
const copy = computed(() => criticalCopy(props.instrumentCode))

function choose(value: string): void {
  model.value = Number(value)
}
</script>

<template>
  <fieldset class="item" :class="{ critical: item.isCritical }">
    <legend>
      <span class="item-number">{{ label }}</span>
      {{ item.questionText }}
      <UiBadge v-if="item.isCritical" tone="danger">Ítem crítico</UiBadge>
    </legend>
    <div class="item-options">
      <UiRadio
        v-for="option in item.options"
        :key="option.value"
        :name="name"
        :value="String(option.value)"
        :label="option.label"
        :disabled="disabled"
        :model-value="model === null ? '' : String(model)"
        @update:model-value="choose"
      />
    </div>
    <CriticalAlert v-if="showLiveAlert" :title="copy.title">
      <p>{{ copy.live }}</p>
    </CriticalAlert>
  </fieldset>
</template>

<style scoped>
.item { display: grid; gap: 8px; min-width: 0; margin: 0; padding: 0 0 16px; border: 0; border-bottom: 1px solid var(--color-border-light); }
.item.critical { padding-left: 12px; border-left: 4px solid var(--color-danger); }
.item legend { margin: 0; padding: 0; color: var(--color-text-primary); font-weight: 600; }
.item-number { margin-right: 4px; color: var(--color-primary); }
.item-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0 16px; }
</style>
