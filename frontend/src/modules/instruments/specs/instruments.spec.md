# Instrumentos: catálogo y aplicación (frontend, Fase 3)

Contrato de API: [specs/instruments.spec.md](../../../../../specs/instruments.spec.md). Resultados: [student-assessments.spec.md](../../student-assessments/specs/student-assessments.spec.md). Reglas visuales: [DESIGN.md](../../../../DESIGN.md) y [componentes](../../../shared/components/specs/components.spec.md).

> Estado: **aprobada e implementada**. Verificada en la app real en claro, oscuro, 1280 px y 375 px.

## Alcance

- `/instruments` ("Instrumentos"): catálogo de los 5 instrumentos y las aplicaciones recientes del psicólogo.
- `/instruments/:code/apply` ("Aplicar instrumento"): elegir alumno y responder el instrumento. Al guardar, lleva al resultado.
- Solo rol `Psychologist` (mismo guard por `meta.roles`).
- El frontend **no calcula** puntajes, niveles ni alertas: los muestra tal como los devuelve la API.

## Archivos

| Archivo | Estado | Función |
| --- | --- | --- |
| `modules/instruments/specs/instruments.spec.md` | nuevo | Esta spec. |
| `modules/instruments/types/instrument.ts` | nuevo | `InstrumentSummary`, `InstrumentDetail`, `InstrumentItem`, `StudentOption`, `StudentAppointment`. `ResponseOption` y `ApplyAssessmentRequest` viven en `student-assessments` (el envío es a `/assessments/apply`). |
| `modules/instruments/api/instrumentsApi.ts` | nuevo | `getInstruments()`, `getInstrument(code)`, `searchStudents(q)` y `getStudentAppointmentsOn(day, studentId)`. Las dos últimas llaman a los endpoints de citas que ya existen (`GET /api/appointments/students` y `GET /api/appointments?from&to&studentId`), **sin importar ni modificar** archivos del módulo de citas. |
| `modules/instruments/components/InstrumentCard.vue` | nuevo | Tarjeta del catálogo (nombre, nombre completo, población, periodo, número de ítems, botón "Aplicar"). Compone `UiCard`, `UiText`, `UiButton`. |
| `modules/instruments/components/StudentPicker.vue` | nuevo | Buscador de alumno (matrícula o nombre) con lista seleccionable. Mismo comportamiento que el de citas, pero propio de este módulo para no modificar la Fase 2 (el de citas vive dentro de `AppointmentFormDialog`). Solo ofrece alumnos `Active`, porque usa el mismo endpoint. |
| `modules/instruments/utils/clinic.ts` | nuevo | `clinicToday()` y `formatTimeRange()` en la zona `America/Monterrey` (copia mínima: el módulo de citas no expone esas funciones) y `newRequestId()` (`crypto.randomUUID` con respaldo para contextos no seguros). |
| `modules/instruments/components/ItemQuestion.vue` | nuevo | Un ítem: `fieldset` con la pregunta como `legend` y una opción `UiRadio` por respuesta. Marca los ítems críticos y muestra la alerta en vivo con `CriticalAlert` (de `student-assessments`). |
| `modules/instruments/components/AssistSubstanceBlock.vue` | nuevo | Bloque de una sustancia de ASSIST-A: P1 y, solo si P1 = Sí, P2 a P7. |
| `modules/instruments/views/InstrumentsView.vue` | nuevo | Catálogo + "Aplicaciones recientes" (usa `RecentAssessmentsList` del módulo de resultados). |
| `modules/instruments/views/ApplyInstrumentView.vue` | nuevo | Formulario dinámico de aplicación. |
| `modules/instruments/routes.ts` | nuevo | Rutas `instruments` e `instrument-apply`, vistas diferidas, `meta: { requiresAuth, roles: ['Psychologist'] }`. |
| `modules/instruments/index.ts` | nuevo | API pública: `instrumentRoutes`, tipos. |
| `app/router/index.ts` | **modificado (agregador)** | Agrega `instrumentRoutes` y `assessmentRoutes` a los hijos y los títulos "Instrumentos \| TecNM", "Aplicar instrumento \| TecNM" y "Resultado \| TecNM". Mismo tipo de cambio aditivo que en la Fase 2; no cambia el guard. |
| `app/layouts/mainLayout.config.ts` | **modificado (sidebar)** | Sidebar del psicólogo: "Panel", "Agenda", **"Instrumentos"**, "Mi información". |

Nada más de las fases 1 y 2 cambia: panel, agenda, citas, guard, login, `useCurrentUser`, `http.ts`, componentes `Ui*` y `global.css` quedan iguales.

## Pantallas

### Catálogo (`/instruments`)
- `UiBasePage fluid`, título "Instrumentos", descripción "Aplica los instrumentos clínicos del departamento y consulta sus resultados."
- Rejilla de 5 `InstrumentCard` (3 columnas en escritorio, 2 en ≤ 1100 px y 1 en ≤ 640 px). Cada una: nombre, nombre completo, "Población: …" y "Periodo: …" (si el dato existe), "{totalItems} preguntas" (en ASSIST-A: "7 preguntas por sustancia") y `UiButton primary` "Aplicar".
- Abajo, `UiCard` "Aplicaciones recientes" con `RecentAssessmentsList`.

### Aplicar (`/instruments/:code/apply`)
- `UiBasePage fluid`, título = nombre del instrumento; descripción = "Población: … · Periodo: …". Acción del encabezado: `UiButton secondary` "Volver a instrumentos".
- **Paso 1, alumno:** `StudentPicker`. El alumno elegido se muestra con un botón "Cambiar". Si ese alumno tiene citas hoy con el psicólogo (que no estén canceladas), aparece `UiField as="select"` "Cita relacionada (opcional)", con "Sin cita" por defecto.
- **Paso 2, preguntas** (aparecen al elegir alumno):
  - Estándar (GAD-7, PHQ-9A, ASQ-A) y subescala (CRIES-8): un `ItemQuestion` por ítem, numerado, en el orden del catálogo. Las opciones muestran solo la etiqueta ("Varios días"), no el valor.
  - CRIES-8: antes de las preguntas, `UiField as="textarea"` "Describe el evento traumático" (obligatorio, máx. 1000).
  - GAD-7: después de las 7 preguntas, la pregunta funcional "¿Qué tan difícil ha sido realizar tus actividades?" (opcional, "no suma al puntaje").
  - ASSIST-A (matriz): un `AssistSubstanceBlock` por sustancia, en el orden del catálogo. P2 a P7 aparecen solo si P1 = "Sí"; si se cambia P1 a "No", se borran sus respuestas.
  - Al final: `UiField as="textarea"` "Notas (opcional)", máx. 2000.
- **Pregunta funcional de GAD-7:** es un texto fijo del plan (3.1) dentro de la vista, con las opciones Nada, Algo, Muy y Extremadamente; no viene del catálogo.
- **Progreso:** texto "Respondidas 5 de 7" (en ASSIST-A cuenta todas las respuestas obligatorias según P1), siempre visible arriba del botón.
- **Guardar:** `UiButton primary` "Guardar y calcular resultado", deshabilitado hasta que todo lo obligatorio esté respondido; el texto de progreso explica por qué ("Faltan 2 preguntas."). Mientras envía: `isSubmitting` bloquea reentrada, el botón queda `loading` y `disabled`, y los campos `disabled`.
- `requestId`: `crypto.randomUUID()` **una vez** al abrir el formulario; los reintentos reusan el mismo, así un doble clic o un reintento tras error de red no duplica la aplicación.
- Éxito (`201` o `200`): navega a `/assessments/:id` (el resultado).
- `400`: `UiAlert danger` arriba del botón con el mensaje de la API; se conservan las respuestas. Red o `5xx`: "No fue posible guardar la aplicación. Intenta nuevamente."

### Ítems críticos en el formulario (alertas que nunca se omiten)
- PHQ-9A ítem 9 y ASQ-A pregunta 5 llevan `UiBadge danger` "Ítem crítico" junto a la pregunta.
- Si se elige una respuesta de riesgo (PHQ-9A ítem 9 distinta de "Nunca"; ASQ-A pregunta 5 = "Sí"), aparece **de inmediato** bajo el ítem un `UiAlert danger` con `role="alert"`:
  - PHQ-9A: título "Alerta crítica: ideación suicida". Texto: "Esta respuesta requiere evaluación inmediata, exploración de riesgo suicida y acciones de protección. La alerta quedará registrada al guardar."
  - ASQ-A: título "Riesgo inmediato". Texto: "No dejes solo al alumno. Se requiere notificación inmediata y referencia urgente. La alerta quedará registrada al guardar."
  - Los textos salen de las secciones 3.2 y 3.4 del plan. Este aviso es **adicional**: la alerta oficial la calcula y guarda el backend, y se muestra en el resultado.
- Ningún control oculta, cierra o pospone estas alertas.

## Estados de las consultas

| Caso | Comportamiento |
| --- | --- |
| Cargando | `UiAlert info` "Cargando instrumentos…" / "Cargando instrumento…", `aria-busy`. |
| `401` | El interceptor redirige a login; la vista no muestra error. |
| `403` | Redirige a `/`. |
| `404` ficha | `UiAlert warning` "Ficha no vigente" con el mismo texto del panel; sin catálogo ni formulario. |
| `404` instrumento | `UiAlert warning` "El instrumento no existe." y botón "Volver a instrumentos". |
| Red o `5xx` | `UiAlert danger` y botón "Reintentar" (deshabilitado mientras carga). |

## Diseño

Respeta `DESIGN.md`: azul marino TecNM, dorado y grises pizarra. Solo variables CSS del tema; ningún hex ni `rgb()`. Espaciado con la escala de `DESIGN.md` mediante `UiLayout` (`stack` = 24 px) y múltiplos de 4/8.

### Componentes reutilizados
`UiBasePage`, `UiCard`, `UiText`, `UiButton`, `UiField`, `UiRadio`, `UiBadge`, `UiAlert`, `UiLayout`. Layout (`UiShell`, `UiSidebar`, `UiNavigation`/`UiNavLink`) sin cambios.

Componentes nuevos (todos del módulo): `InstrumentCard`, `StudentPicker`, `ItemQuestion`, `AssistSubstanceBlock`. No hay equivalente compartido; son composición de `Ui*`. `UiAlert` tiene `role="status"` fijo: para las alertas críticas se le pasa `role="alert"` como atributo (Vue lo aplica sobre el del componente; comprobado en el DOM), **sin modificar** `UiAlert`.

### Tokens por elemento

| Elemento | Componente | Tokens |
| --- | --- | --- |
| Tarjeta de instrumento | `UiCard` | fondo `--color-surface-white`, borde `--color-border`, sombra `--card-shadow` |
| Nombre del instrumento | `UiText` | `--color-text-primary` |
| Nombre completo, población, periodo | CSS local | `--color-text-secondary` / `--color-text-muted` |
| Pregunta (`legend`) | CSS local | `--color-text-primary` |
| Número de pregunta | CSS local | `--color-primary` |
| Opción de respuesta | `UiRadio` | tokens del componente; seleccionada con `--color-primary` |
| Separador entre preguntas | CSS local | `--color-border-light` |
| Ítem crítico (marca) | `UiBadge danger` | `--color-danger-badge`, `--color-danger-text`, `--color-danger-border` |
| Borde del ítem crítico | CSS local | borde izquierdo `--color-danger` |
| Alerta crítica en vivo | `CriticalAlert` (`UiAlert danger`) | `--color-danger-bg`, `--color-danger-text`, `--color-danger-border` |
| Bloque de sustancia | `UiCard` | igual que tarjeta |
| Texto de progreso | CSS local | `--color-text-secondary` |
| Botón "Aplicar" / "Guardar" | `UiButton primary` | tokens del componente |
| Alertas de carga / 404 / error | `UiAlert info` / `warning` / `danger` | tokens del componente |
| Foco con teclado | global | `--color-border-focus` |

El dorado (`--color-accent`) no se usa en esta pantalla, salvo el enlace activo del sidebar (como en el resto del sistema).

### Responsive y accesibilidad
- Móvil (≤ 640 px, desde 375 px): una columna, opciones de respuesta apiladas y área táctil de al menos 44 px; sin scroll horizontal.
- Cada ítem es un `fieldset` con `legend`; las opciones comparten `name`; navegable con teclado (flechas dentro del grupo).
- Claro y oscuro con tokens; foco visible; `prefers-reduced-motion` global.
- El texto de progreso usa `aria-live="polite"`.

## Aceptación

- `psicologo` ve "Instrumentos" en el sidebar y los 5 instrumentos con el texto del plan.
- Aplica cada uno de los 5 a un alumno y llega a su resultado.
- En ASSIST-A, P2–P7 aparecen solo con P1 = "Sí".
- Al responder PHQ-9A ítem 9 ≠ "Nunca" o ASQ-A pregunta 5 = "Sí" aparece de inmediato la alerta roja.
- "Guardar" está deshabilitado hasta responder todo; un doble clic guarda una sola aplicación.
- `alumno` y `admin` no ven "Instrumentos" y son redirigidos a `/` si escriben la ruta.
- Panel, agenda y "Mi información" siguen igual.

## Verificación

- `npm --prefix frontend run build` y, desde `frontend`, `node scripts/check-layout.mjs`.
- Búsqueda de `#hex` y `rgb(` en los módulos nuevos y archivos tocados: sin coincidencias.
- Revisión visual en claro, oscuro, 375 px y 1280 px.
- Reconstrucción del contenedor del frontend sin tocar la base.
