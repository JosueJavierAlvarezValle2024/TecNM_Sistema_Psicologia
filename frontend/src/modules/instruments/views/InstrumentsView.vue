<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { UiAlert, UiBasePage, UiButton, UiCard, UiLayout } from '../../../shared/components'
import { RecentAssessmentsList, getRecentAssessments } from '../../student-assessments'
import type { AssessmentSummary } from '../../student-assessments'
import { getInstruments } from '../api/instrumentsApi'
import InstrumentCard from '../components/InstrumentCard.vue'
import type { InstrumentSummary } from '../types/instrument'

const router = useRouter()
const instruments = ref<InstrumentSummary[]>([])
const recent = ref<AssessmentSummary[]>([])
const isLoading = ref(false)
const isLoadingRecent = ref(false)
const isNotFound = ref(false)
const errorMessage = ref('')
const recentError = ref('')
const isBusy = computed(() => isLoading.value || isLoadingRecent.value)

async function loadCatalog(): Promise<void> {
  if (isLoading.value) return
  isLoading.value = true
  isNotFound.value = false
  errorMessage.value = ''
  try {
    instruments.value = await getInstruments()
  } catch (error) {
    instruments.value = []
    const status = isAxiosError(error) ? error.response?.status : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) isNotFound.value = true
    else if (status !== 401)
      errorMessage.value = 'No fue posible consultar los instrumentos. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoading.value = false
  }
}

// Las aplicaciones recientes se consultan aparte del catálogo: si una falla, la otra se muestra igual.
async function loadRecent(): Promise<void> {
  if (isLoadingRecent.value) return
  isLoadingRecent.value = true
  recentError.value = ''
  try {
    recent.value = await getRecentAssessments()
  } catch (error) {
    recent.value = []
    const status = isAxiosError(error) ? error.response?.status : undefined
    if (status !== 401 && status !== 403 && status !== 404)
      recentError.value = 'No fue posible consultar tus aplicaciones recientes. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isLoadingRecent.value = false
  }
}

const refresh = (): Promise<unknown> => Promise.all([loadCatalog(), loadRecent()])

onMounted(refresh)
</script>

<template>
  <UiBasePage
    fluid
    title="Instrumentos"
    description="Aplica los instrumentos clínicos del departamento y consulta sus resultados."
  >
    <template v-if="errorMessage || recentError" #actions>
      <UiButton variant="secondary" :loading="isBusy" :disabled="isBusy" @click="refresh">Reintentar</UiButton>
    </template>
    <UiLayout kind="stack" :aria-busy="isBusy">
      <div role="status" aria-live="polite">
        <UiAlert v-if="isLoading" tone="info" title="Cargando instrumentos…" />
        <UiAlert v-else-if="isNotFound" tone="warning" title="Ficha no vigente">
          Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.
        </UiAlert>
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
      </div>

      <div v-if="instruments.length" class="instrument-grid">
        <InstrumentCard
          v-for="instrument in instruments"
          :key="instrument.code"
          :instrument="instrument"
          @apply="(code) => router.push({ name: 'instrument-apply', params: { code } })"
        />
      </div>

      <UiCard v-if="!isNotFound" title="Aplicaciones recientes">
        <UiAlert v-if="isLoadingRecent" tone="info" title="Consultando tus aplicaciones…" />
        <UiAlert v-else-if="recentError" tone="danger" :title="recentError" />
        <RecentAssessmentsList v-else :assessments="recent" />
      </UiCard>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.instrument-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 24px; }
</style>
