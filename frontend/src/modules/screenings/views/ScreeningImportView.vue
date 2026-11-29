<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import { UiAlert, UiBasePage, UiButton, UiCard, UiLayout } from '../../../shared/components'
import { confirmImport, downloadTemplate, previewImport } from '../api/screeningsApi'
import ImportDropzone from '../components/ImportDropzone.vue'
import ImportPreviewPanel from '../components/ImportPreviewPanel.vue'
import type { ImportPreview } from '../types/screening'

type Step = 'select' | 'preview' | 'summary'

const router = useRouter()
const step = ref<Step>('select')
// El archivo se conserva solo en memoria para confirmar; se descarta al salir de la pantalla.
const file = ref<File | null>(null)
const preview = ref<ImportPreview | null>(null)
const summary = ref<ImportPreview | null>(null)
const isReviewing = ref(false)
const isConfirming = ref(false)
const isDownloading = ref(false)
const errorMessage = ref('')
const conflictMessage = ref('')
const noProfile = ref(false)
const dropzone = ref<{ clear: () => void } | null>(null)
// Columnas sin reconocer en PHQ-9A o ASQ-A: no se puede confirmar (el servidor también lo impide).
const isBlocked = computed(() => (preview.value?.blockingErrors.length ?? 0) > 0)

function apiError(error: unknown): { status?: number; message?: string } {
  if (!isAxiosError(error)) return {}
  return { status: error.response?.status, message: (error.response?.data as { message?: string } | undefined)?.message }
}

// 401: el interceptor de http.ts redirige al login. 403: el rol cambió. 404: ficha no vigente.
async function handleCommon(status?: number): Promise<boolean> {
  if (status === 401) return true
  if (status === 403) { await router.replace({ name: 'session' }); return true }
  if (status === 404) { noProfile.value = true; return true }
  return false
}

async function scrollTop(): Promise<void> {
  await nextTick()
  window.scrollTo({ top: 0 })
}

async function review(): Promise<void> {
  if (isReviewing.value || !file.value) return
  isReviewing.value = true
  errorMessage.value = ''
  conflictMessage.value = ''
  try {
    preview.value = await previewImport(file.value)
    step.value = 'preview'
    await scrollTop()
  } catch (error) {
    const { status, message } = apiError(error)
    if (await handleCommon(status)) return
    errorMessage.value = status === 400 || status === 413
      ? message ?? 'El archivo no se puede leer.'
      : 'No fue posible revisar el archivo. Verifica tu conexión e intenta nuevamente.'
  } finally {
    isReviewing.value = false
  }
}

async function confirm(): Promise<void> {
  if (isConfirming.value || !file.value || !preview.value?.newRows || isBlocked.value) return
  isConfirming.value = true
  errorMessage.value = ''
  conflictMessage.value = ''
  try {
    summary.value = await confirmImport(file.value)
    step.value = 'summary'
    file.value = null
    await scrollTop()
  } catch (error) {
    const { status, message } = apiError(error)
    if (await handleCommon(status)) return
    // 409: otra importación guardó al mismo tiempo; no se guardó nada y se puede volver a intentar.
    if (status === 409) conflictMessage.value = message ?? 'Otra importación se guardó al mismo tiempo. Vuelve a intentarlo.'
    else if (status === 400 || status === 413) { errorMessage.value = message ?? 'El archivo no se puede leer.'; restart() }
    else errorMessage.value = 'No fue posible guardar la importación. No se guardó nada; intenta nuevamente.'
  } finally {
    isConfirming.value = false
  }
}

function restart(): void {
  step.value = 'select'
  preview.value = null
  summary.value = null
  file.value = null
  conflictMessage.value = ''
  dropzone.value?.clear()
}

async function template(): Promise<void> {
  if (isDownloading.value) return
  isDownloading.value = true
  try {
    await downloadTemplate()
  } catch (error) {
    const { status } = apiError(error)
    if (!(await handleCommon(status))) errorMessage.value = 'No fue posible descargar la plantilla. Intenta nuevamente.'
  } finally {
    isDownloading.value = false
  }
}
</script>

<template>
  <UiBasePage
    fluid
    title="Importar respuestas"
    description="Importa las respuestas del formulario de tamizaje exportadas de Google Forms."
  >
    <template #actions>
      <UiButton variant="secondary" :disabled="isConfirming" @click="router.push({ name: 'screenings' })">Volver a tamizajes</UiButton>
    </template>

    <UiLayout kind="stack" :aria-busy="isReviewing || isConfirming">
      <div role="status" aria-live="polite">
        <UiAlert v-if="noProfile" tone="warning" title="Ficha no vigente">
          Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema.
        </UiAlert>
        <UiAlert v-else-if="errorMessage" tone="danger" :title="errorMessage" />
        <UiAlert v-if="conflictMessage" tone="warning" :title="conflictMessage" />
      </div>

      <!-- Paso 1: archivo -->
      <UiCard v-if="step === 'select' && !noProfile" title="Archivo de respuestas">
        <UiLayout kind="stack">
          <ImportDropzone ref="dropzone" v-model="file" :disabled="isReviewing" />
          <!-- Solo aviso: la regla de matrícula la aplica el servidor (specs/student-number.spec.md). -->
          <p class="import-hint">La matrícula debe ser una letra seguida de 8 o 9 dígitos, por ejemplo I21500123. Las filas que no cumplan se rechazan en la vista previa.</p>
          <UiLayout kind="row">
            <UiButton :loading="isReviewing" :disabled="!file || isReviewing" @click="review">
              {{ isReviewing ? 'Revisando…' : 'Revisar archivo' }}
            </UiButton>
            <UiButton variant="secondary" :loading="isDownloading" :disabled="isDownloading" @click="template">
              Descargar plantilla CSV
            </UiButton>
          </UiLayout>
        </UiLayout>
      </UiCard>

      <!-- Paso 2: vista previa (nada guardado) -->
      <template v-if="step === 'preview' && preview">
        <UiAlert tone="info" title="Todavía no se ha guardado nada.">
          Revisa la vista previa y confirma para guardar solo las respuestas nuevas.
        </UiAlert>
        <ImportPreviewPanel :preview="preview" mode="preview" />
        <UiAlert v-if="isBlocked" tone="danger" title="No se puede confirmar la importación.">
          Hay columnas sin reconocer en preguntas con alertas críticas (PHQ-9A o ASQ-A). Corrige los títulos de las columnas en el CSV (o en el formulario) y vuelve a revisar el archivo.
        </UiAlert>
        <UiLayout kind="row" class="actions">
          <UiButton :loading="isConfirming" :disabled="isConfirming || preview.newRows === 0 || isBlocked" @click="confirm">
            {{ isConfirming ? 'Guardando…' : isBlocked ? 'Corrige los errores para importar' : preview.newRows === 0 ? 'No hay respuestas nuevas' : `Confirmar importación (${preview.newRows} nuevas)` }}
          </UiButton>
          <UiButton variant="secondary" :disabled="isConfirming" @click="restart">Elegir otro archivo</UiButton>
        </UiLayout>
      </template>

      <!-- Paso 3: resumen -->
      <template v-if="step === 'summary' && summary">
        <UiAlert v-if="summary.importId" tone="success" title="Importación guardada.">
          Se guardaron {{ summary.newRows }} respuestas nuevas. Las alertas críticas aparecen primero.
        </UiAlert>
        <UiAlert v-else tone="info" title="No había respuestas nuevas; no se guardó nada." />
        <ImportPreviewPanel :preview="summary" mode="summary" />
        <UiLayout kind="row" class="actions">
          <UiButton v-if="summary.importId" @click="router.push({ name: 'screenings', query: { lastImport: 'true' } })">
            Ver tamizajes de esta importación
          </UiButton>
          <UiButton variant="secondary" @click="restart">Importar otro archivo</UiButton>
        </UiLayout>
      </template>
    </UiLayout>
  </UiBasePage>
</template>

<style scoped>
.import-hint { margin: 0; color: var(--color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
</style>
