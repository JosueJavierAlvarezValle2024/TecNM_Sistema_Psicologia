<script setup lang="ts">
import { UiDialog, UiLayout } from '../../../shared/components'

// UiDialog (componente de la plantilla) no separa el cuerpo de las acciones: sus 24 px salen de
// "dialog p", así que solo existen si el cuerpo termina en un párrafo. Este envoltorio los pone
// en un stack, que aplica el paso de 24 px de DESIGN.md (gap-6), en un solo lugar para los
// diálogos de citas. Los atributos (class, etc.) pasan a UiDialog.
defineProps<{ title: string; busy?: boolean }>()
const model = defineModel<boolean>({ default: false })
</script>

<template>
  <UiDialog v-model="model" :title="title">
    <UiLayout kind="stack" :aria-busy="busy">
      <div><slot /></div>
      <UiLayout v-if="$slots.actions" kind="row"><slot name="actions" /></UiLayout>
    </UiLayout>
  </UiDialog>
</template>
