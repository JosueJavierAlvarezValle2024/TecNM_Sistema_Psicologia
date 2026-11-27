<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UiAlert, UiBasePage, UiButton, UiCallout, UiCard, UiLayout } from '../../../shared/components'
import { ScreeningNotice } from '../../student-assessments'
import { getScreeningStudents, PAGE_SIZE } from '../api/screeningsApi'
import PaginationControls from '../components/PaginationControls.vue'
import ScreeningFiltersPanel from '../components/ScreeningFilters.vue'
import ScreeningStudentRow from '../components/ScreeningStudentRow.vue'
import type { PagedResult, ScreeningFilters, ScreeningStudentItem } from '../types/screening'
import { emptyFilters, filtersFromQuery, filtersToQuery, hasActiveFilters } from '../utils/screening'

const route = useRoute()
const router = useRouter()
// La URL es la fuente de verdad: recargar, "atrás" y los enlaces conservan filtros y página.
const filters = computed<ScreeningFilters>(() => filtersFromQuery(route.query))
const result = ref<PagedResult<ScreeningStudentItem> | null>(null)
const isLoading = ref(false)
const isNotFound = ref(false)
const errorMessage = ref('')
let requestSeq = 0

async function load(): Promise<void> {
  const seq = ++requestSeq
  isLoading.value = true
  isNotFound.value = false
  errorMessage.value = ''
  try {
    const data = await getScreeningStudents(filters.value)
    if (seq !== requestSeq) return
    result.value = data
    // Si la página pedida ya no existe (por ejemplo tras filtrar), se va a la última.
    const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE))
    if (filters.value.page > lastPage) await change({ page: lastPage }, false)
  } catch (error) {
    if (seq !== requestSeq) return
    result.value = null
    const status = isAxiosError(error) ? error.response?.status : undefined
    // 401: el interceptor de http.ts ya redirige al login; aquí no se muestra nada.
    if (status === 403) await router.replace({ name: 'session' })
    else if (status === 404) isNotFound.value = true
    else if (status === 400)
      errorMessage.value = (isAxiosError(error) ? (error.response?.data as { message?: string })?.message : undefined) ?? 'Revisa los filtros.'
    else if (status !== 401) errorMessage.value = 'No fue posible consultar los tamizajes. Verifica tu conexión e intenta nuevamente.'
  } finally {
    if (seq === requestSeq) isLoading.value = false
  }
}

// Cada cambio de filtro vuelve a la página 1 (salvo que se cambie la página misma).
async function change(patch: Partial<ScreeningFilters>, resetPage = true): Promise<void> {
  const next = { ...filters.value, ...patch, ...(resetPage && !('page' in patch) ? { page: 1 } : {}) }
  await router.replace({ query: filtersToQuery(next) })
}

async function goToPage(page: number): Promise<void> {
  await router.push({ query: filtersToQuery({ ...filters.value, page }) })
  window.scrollTo({ top: 0 })
}

watch(() => route.query, () => { if (route.name === 'screenings') void load() }, { immediate: true })

const countText = computed(() => {
  const total = result.value?.total ?? 0
  return total === 1 ? '1 alumno' : `${total} alumnos`
})
</script>

<template>
  <UiBasePage
    fluid
    title="Tamizajes"
    description="Alumnos que respondieron el formulario de tamizaje. Lo más reciente primero."
  >
    <template #actions>
      <UiButton @click="router.push({ name: 'screening-import' })">Importar respuestas</UiButton>
    </template>

    <UiLayout kind="stack" :aria-busy="isLoading">
      <ScreeningNotice />
      <UiAlert v-if="isNotFound" tone="warning" title="Ficha no vigente">
        Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.
      </UiAlert>

      <template v-else>
        <UiCard title="Buscar y filtrar">
          <ScreeningFiltersPanel :filters="filters" :disabled="isLoading" @change="change" @clear="change(emptyFilters())" />
        </UiCard>

        <UiCard :title="result ? `Alumnos tamizados (${countText})` : 'Alumnos tamizados'">
          <UiLayout kind="stack">
            <div role="status" aria-live="polite">
              <UiAlert v-if="isLoading" tone="info" title="Consultando tamizajes…" />
              <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
            </div>
            <UiButton v-if="errorMessage && !isLoading" variant="secondary" @click="load">Reintentar</UiButton>

            <template v-if="result && !isLoading">
              <UiCallout v-if="result.items.length === 0">
                {{ hasActiveFilters(filters) ? 'Ningún alumno coincide con los filtros.' : 'Todavía no hay tamizajes importados.' }}
              </UiCallout>
              <ul v-else class="student-list">
                <ScreeningStudentRow v-for="student in result.items" :key="student.studentId" :student="student" />
              </ul>
              <PaginationControls
                :page="result.page"
                :limit="result.limit"
                :total="result.total"
                :disabled="isLoading"
                @go="goToPage"
              />
            </template>
          </UiLayout>
        </UiCard>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.student-list { display: grid; margin: 0; padding: 0; list-style: none; }
</style>
