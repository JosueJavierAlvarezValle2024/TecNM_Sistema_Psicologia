import { ref, watch } from 'vue'

// La elección del usuario se guarda en localStorage; el tema del sistema solo se usa si nunca eligió uno.
// try/catch: localStorage puede no estar disponible (modo privado estricto o almacenamiento bloqueado).
const STORAGE_KEY = 'tecnm-theme'

function readStoredTheme(): boolean | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'dark' ? true : value === 'light' ? false : null
  } catch {
    return null
  }
}

const dark = ref(readStoredTheme() ?? window.matchMedia('(prefers-color-scheme: dark)').matches)
watch(dark, (value) => {
  document.documentElement.dataset.theme = value ? 'dark' : 'light'
}, { immediate: true })
// Sin immediate: solo se guarda cuando el usuario cambia el tema, no al arrancar con el del sistema.
watch(dark, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'dark' : 'light')
  } catch {
    // Sin almacenamiento: el tema funciona igual, solo no se recuerda al recargar.
  }
})

export function useTheme() {
  return { dark }
}
