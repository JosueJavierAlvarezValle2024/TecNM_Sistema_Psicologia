<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { UiBadge, UiCard, UiLayout } from '../../../shared/components'
import { CriticalAlert } from '../../student-assessments'
import type { ClassificationReason, StudentClassification } from '../types/screening'
import { shortName } from '../utils/screening'
import GroupBadge from './GroupBadge.vue'

// Grupo de atención del alumno y el "por qué", punto por punto. Todo viene calculado por el servidor
// (specs/classification.spec.md); aquí solo se muestra, en el orden que llega.
const props = defineProps<{ classification: StudentClassification }>()

const criticalReasons = computed(() => props.classification.reasons.filter((reason) => reason.kind === 'CriticalAlert'))
const otherReasons = computed(() => props.classification.reasons.filter((reason) => reason.kind !== 'CriticalAlert'))
const sourceText = (reason: ClassificationReason): string | null =>
  reason.source === 'Import' ? 'Tamizaje' : reason.source === 'Manual' ? 'Aplicado en consulta' : null
</script>

<template>
  <UiCard title="Grupo de atención">
    <UiLayout kind="stack">
      <div class="group-head">
        <GroupBadge :code="classification.group" :label="classification.label" :incomplete="classification.incomplete" />
        <p v-if="classification.suggestedAction" class="group-action">
          <strong>Acción sugerida:</strong> {{ classification.suggestedAction }}
        </p>
        <p v-if="classification.incomplete" class="group-note">
          Tamizaje incompleto: faltan {{ classification.missing.map(shortName).join(', ') }}. El grupo puede cambiar cuando se apliquen.
        </p>
      </div>

      <!-- Alertas críticas que deciden el grupo: en rojo y sin poder cerrarse. -->
      <CriticalAlert
        v-if="criticalReasons.length"
        :title="criticalReasons.length === 1 ? 'Alerta crítica: lleva al grupo D' : `Alertas críticas (${criticalReasons.length}): llevan al grupo D`"
      >
        <ul class="critical-reasons">
          <li v-for="reason in criticalReasons" :key="reason.assessmentId ?? reason.text">
            {{ reason.text }}
            <template v-if="sourceText(reason)"> · Fuente: {{ sourceText(reason) }}</template>
            <template v-if="reason.assessmentId">
              · <RouterLink :to="{ name: 'assessment-result', params: { id: reason.assessmentId } }">Ver resultado</RouterLink>
            </template>
          </li>
        </ul>
      </CriticalAlert>

      <section aria-labelledby="group-reasons-title">
        <h3 id="group-reasons-title" class="reasons-title">Por qué</h3>
        <ul class="reasons">
          <li v-for="reason in otherReasons" :key="`${reason.kind}-${reason.instrumentCode}`" class="reason" :class="{ decisive: reason.decisive }">
            <p class="reason-text">{{ reason.text }}</p>
            <div class="reason-tags">
              <UiBadge v-if="reason.decisive" tone="info">Decide el grupo</UiBadge>
              <UiBadge v-if="sourceText(reason)" tone="purple">{{ sourceText(reason) }}</UiBadge>
              <RouterLink v-if="reason.assessmentId" class="reason-link" :to="{ name: 'assessment-result', params: { id: reason.assessmentId } }">
                Ver resultado
              </RouterLink>
            </div>
          </li>
        </ul>
      </section>

      <p class="group-note">
        El grupo se calcula con los tamizajes y con lo que tú aplicaste en consulta; otro psicólogo puede ver un grupo distinto si aplicó otros instrumentos.
      </p>
    </UiLayout>
  </UiCard>
</template>

<style scoped>
.group-head { display: grid; gap: 8px; justify-items: start; }
.group-head :deep(.group-badge) { font-size: 0.9375rem; }
.group-action { margin: 0; color: var(--color-text-primary); overflow-wrap: anywhere; }
.group-note { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
.critical-reasons { margin: 4px 0 0; padding-left: 20px; }
.critical-reasons a { color: inherit; font-weight: 600; text-decoration: underline; }
.reasons-title { margin: 0 0 8px; font-size: 1rem; color: var(--color-text-primary); }
.reasons { display: grid; margin: 0; padding: 0; list-style: none; }
.reason { display: grid; gap: 6px; padding: 10px 0 10px 12px; border-left: 3px solid var(--color-border-light); border-bottom: 1px solid var(--color-border-light); }
.reason:last-child { border-bottom: 0; }
.reason.decisive { border-left-color: var(--color-primary); }
.reason-text { margin: 0; color: var(--color-text-primary); overflow-wrap: anywhere; }
.reason.decisive .reason-text { font-weight: 600; }
.reason-tags { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.reason-link { color: var(--color-primary); font-weight: 600; font-size: 0.875rem; }
</style>
