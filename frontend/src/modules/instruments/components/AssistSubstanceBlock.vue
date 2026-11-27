<script setup lang="ts">
import { UiCard, UiLayout } from '../../../shared/components'
import type { InstrumentItem } from '../types/instrument'
import ItemQuestion from './ItemQuestion.vue'

// Una sustancia de ASSIST-A. P1 (uso alguna vez) siempre; P2 a P7 solo si P1 = Sí.
// Si P1 pasa a No, el padre borra P2–P7 (así no se manda nada que el servidor rechazaría).
defineProps<{
  substance: string
  items: InstrumentItem[]
  modelValue: Record<number, number | undefined>
  disabled?: boolean
}>()
const emit = defineEmits<{ answer: [itemNumber: number, value: number] }>()
</script>

<template>
  <UiCard :title="substance">
    <UiLayout kind="stack">
      <template v-for="item in items" :key="item.itemNumber">
        <ItemQuestion
          v-if="item.itemNumber === 1 || modelValue[1] === 1"
          instrument-code="ASSISTA"
          :item="item"
          :label="`P${item.itemNumber}`"
          :name="`assist-${substance}-${item.itemNumber}`"
          :model-value="modelValue[item.itemNumber] ?? null"
          :disabled="disabled"
          @update:model-value="(value: number | null) => value !== null && emit('answer', item.itemNumber, value)"
        />
      </template>
    </UiLayout>
  </UiCard>
</template>
