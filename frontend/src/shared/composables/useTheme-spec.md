# useTheme

## Propósito

`useTheme` comparte modo claro u oscuro entre componentes Vue. Mantiene una única ref de módulo llamada `dark`.
Todas las llamadas a `useTheme()` reciben mismo estado mientras aplicación está cargada.

## Comportamiento

- Estado inicial: la elección guardada en `localStorage` (clave `tecnm-theme`, valor `dark` o `light`). Si nunca se eligió, usa `window.matchMedia('(prefers-color-scheme: dark)')`.
- `dark=true` asigna `data-theme="dark"` a `document.documentElement`.
- `dark=false` asigna `data-theme="light"`.
- Watch se ejecuta inmediatamente; tema queda aplicado al cargar módulo.
- Tokens de `global.css` responden a atributo `data-theme`.
- Cada cambio de `dark` se guarda en `localStorage` (el arranque con el tema del sistema no se guarda). Recargar conserva la elección.
- Lectura y escritura van en `try/catch`: si `localStorage` no está disponible, el tema funciona igual y solo no se recuerda.
- No se guarda nada en cookies.
- Cambios posteriores de preferencia del sistema no sustituyen elección activa. Agregar sincronización solo si producto lo requiere.

## Uso

```vue
<script setup lang="ts">
import { UiToggle } from '@/shared/components'
import { useTheme } from '@/shared/composables/useTheme'

const { dark } = useTheme()
</script>

<template>
  <UiToggle v-model="dark" type="switch" label="Modo oscuro" />
</template>
```

Usar `dark` directamente con `v-model`. No crear otra ref local ni modificar `data-theme` desde vistas.
MainLayout debe alojar control global de tema para conservarlo durante navegación.

## Límites

- Composable requiere navegador porque usa `window` y `document` al importar módulo.
- Si proyecto agrega SSR, proteger acceso al DOM y aplicar tema inicial desde servidor.
- Persistencia agregada el 29/nov/2026 (antes estaba fuera de alcance); ver sección 12 del plan del proyecto.
