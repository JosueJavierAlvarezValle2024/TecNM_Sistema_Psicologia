<script setup lang="ts">
import { UiBadge } from '../../../shared/components'
import { riskLabel, riskTone } from '../../student-assessments'
import { shortName } from '../utils/screening'

// Una etiqueta por instrumento con el nivel de riesgo que calculó el servidor: color Y texto.
defineProps<{ instruments: { code: string; riskLevel: string | null; criticalFlag: boolean }[] }>()
</script>

<template>
  <ul class="level-badges" aria-label="Nivel de riesgo por instrumento">
    <li v-for="item in instruments" :key="item.code">
      <UiBadge v-if="item.riskLevel" :tone="riskTone(item.riskLevel)">
        {{ shortName(item.code) }} · {{ riskLabel(item.riskLevel) }}<template v-if="item.criticalFlag"> · alerta</template>
      </UiBadge>
    </li>
  </ul>
</template>

<style scoped>
.level-badges { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.level-badges :deep(.badge) { white-space: normal; }
</style>
