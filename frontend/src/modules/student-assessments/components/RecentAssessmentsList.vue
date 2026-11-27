<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { UiBadge, UiCallout } from '../../../shared/components'
import type { AssessmentSummary } from '../types/assessment'
import { formatDateTime, riskLabel, riskTone } from '../utils/riskTone'

defineProps<{ assessments: AssessmentSummary[] }>()
</script>

<template>
  <UiCallout v-if="assessments.length === 0">Todavía no has aplicado instrumentos.</UiCallout>
  <ul v-else class="recent-list">
    <li v-for="item in assessments" :key="item.id" class="recent-item">
      <div class="recent-main">
        <RouterLink class="recent-date" :to="{ name: 'assessment-result', params: { id: item.id } }">
          {{ formatDateTime(item.appliedAt) }}
        </RouterLink>
        <span class="recent-student">{{ item.studentName }}</span>
        <small class="recent-meta">{{ item.studentNumber }} · {{ item.instrumentName }}</small>
      </div>
      <div class="recent-badges">
        <UiBadge v-if="item.criticalFlag" tone="danger">Alerta crítica</UiBadge>
        <UiBadge :tone="riskTone(item.riskLevel)">{{ riskLabel(item.riskLevel) }}</UiBadge>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.recent-list { display: grid; margin: 0; padding: 0; list-style: none; }
.recent-item {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px;
  padding: 12px 0; border-bottom: 1px solid var(--color-border-light);
}
.recent-item:last-child { border-bottom: 0; }
.recent-main { display: grid; gap: 2px; min-width: 0; }
.recent-date { color: var(--color-primary); font-weight: 600; }
.recent-student { color: var(--color-text-primary); }
.recent-meta { color: var(--color-text-muted); font-size: 0.8125rem; overflow-wrap: anywhere; }
.recent-badges { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
