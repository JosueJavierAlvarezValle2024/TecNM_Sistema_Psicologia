# Resultados de instrumentos (frontend, Fase 3)

Contrato de API: [specs/instruments.spec.md](../../../../../specs/instruments.spec.md). Aplicación: [instruments.spec.md](../../instruments/specs/instruments.spec.md). Reglas visuales: [DESIGN.md](../../../../DESIGN.md).

> Estado: **aprobada e implementada**. Verificada en la app real en claro, oscuro, 1280 px y 375 px.

## Alcance

- `/assessments/:id` ("Resultado"): resultado de una aplicación, con niveles de color, barras de puntaje y alertas críticas.
- `RecentAssessmentsList`: lista de las aplicaciones recientes, que se muestra en `/instruments`.
- Solo lectura. El frontend **no recalcula** nada: muestra `totalScore`, `riskLevel`, subescalas, sustancias y alertas tal como llegan de la API.

## Archivos

| Archivo | Estado | Función |
| --- | --- | --- |
| `modules/student-assessments/specs/student-assessments.spec.md` | nuevo | Esta spec. |
| `modules/student-assessments/types/assessment.ts` | nuevo | `AssessmentResponse`, `AssessmentSummary`, `ApplyAssessmentRequest`, `ResponseOption` y tipos de subescala, sustancia y respuesta. |
| `modules/student-assessments/api/assessmentsApi.ts` | nuevo | `applyAssessment(request)`, `getAssessment(id)`, `getRecentAssessments()`. |
| `modules/student-assessments/utils/riskTone.ts` | nuevo | Tabla de `riskLevel` → tono (`success` / `info` / `warning` / `danger`), `riskLabel` ("RiesgoInmediato" se muestra "Riesgo inmediato"), `formatDateTime` (zona de la clínica) y los textos de las alertas críticas (`criticalCopy`). Es presentación, no cálculo. Un nivel desconocido usa `info`. |
| `modules/student-assessments/components/ScoreBar.vue` | nuevo | Barra de puntaje ("12 de 21") con el color del tono. No existe barra de progreso compartida (`UiRange` es un control editable y `UiMetric` no tiene barra). |
| `modules/student-assessments/components/CriticalAlert.vue` | nuevo | `UiAlert danger` con `role="alert"`, título y texto de la alerta crítica; sin botón ni prop para cerrarla u ocultarla. También la usa el formulario de `instruments` para el aviso en vivo. |
| `modules/student-assessments/components/RecentAssessmentsList.vue` | nuevo | Lista de aplicaciones recientes con enlace a cada resultado (lista apilada en todos los anchos). |
| `modules/student-assessments/views/AssessmentResultView.vue` | nuevo | Pantalla del resultado. |
| `modules/student-assessments/routes.ts` | nuevo | Ruta `assessment-result`, vista diferida, `meta: { requiresAuth, roles: ['Psychologist'] }`. |
| `modules/student-assessments/index.ts` | nuevo | API pública: `assessmentRoutes`, `applyAssessment`, `getRecentAssessments`, `CriticalAlert`, `RecentAssessmentsList`, `criticalCopy`, tipos. |

## Pantalla de resultado (`/assessments/:id`)

Orden de arriba hacia abajo. **La alerta crítica va primero y siempre se muestra si `criticalFlag` es `true`**, aunque el resto de la pantalla tenga datos incompletos.

1. **Encabezado** (`UiBasePage fluid`): título = nombre del instrumento; descripción = "{alumno} · {matrícula} · {fecha y hora}" (zona `America/Monterrey`). Acciones: `UiButton primary` "Aplicar otro instrumento" (a `/instruments`).
   - **Agregado el 27/nov/2026 (aditivo):** antes de ese botón, un `UiButton secondary` para volver a los resultados, según el origen de la aplicación (`source`):
     - **Importada** (`Import`): "Volver al historial de tamizaje" → `/screenings/students/{student.personId}` (historial de ese alumno en Tamizajes).
     - **Aplicada en consulta** (`Manual`): "Volver a aplicaciones recientes" → `/instruments` (pantalla de instrumentos con la lista "Aplicaciones recientes").
     - Solo aparece cuando ya cargó el resultado (sin él no se sabe el origen; en ese caso sigue solo "Volver a instrumentos").
     - Los dos botones van juntos en un `UiLayout kind="row"` (12 px entre ellos). Van junto al título si caben; si no, bajan debajo del título en vez de aplastarlo (ajuste de estilo solo en esta vista, sin cambiar `UiPageHeader`). En móvil quedan uno debajo del otro.
2. **Alerta crítica** (`CriticalAlert`) si `criticalFlag`:
   - PHQ-9A: título "Alerta crítica: ideación suicida"; texto = `criticalDetails` de la API, y debajo "Requiere evaluación inmediata, exploración de riesgo suicida y acciones de protección." (plan 3.2).
   - ASQ-A: título "Riesgo inmediato"; texto = `criticalDetails`, y debajo "No dejar solo + notificación inmediata + referencia urgente." (plan 3.4).
3. **Aviso no crítico** si ASQ-A es `Positivo`: `UiAlert warning` "ASQ-A positivo: evaluación clínica el mismo día." (plan 3.4).
4. **Tarjeta "Resultado"** (`UiCard`):
   - `UiBadge` con el nivel en su color (tabla de tonos).
   - Si hay `totalScore`: número grande "12 de 21" y `ScoreBar`.
   - GAD-7: "Punto de corte: 10". CRIES-8: "Punto de corte: 17". Solo texto, tomado del plan.
   - CRIES-8: dos `ScoreBar` más, "Intrusión" y "Evitación" (de 20 cada una).
   - ASQ-A: sin barra; solo el resultado ("Negativo", "Positivo" o "Riesgo inmediato").
   - GAD-7: si se respondió, "Dificultad funcional: Algo" (no suma).
   - CRIES-8: "Evento traumático:" y el texto capturado.
5. **ASSIST-A, tarjeta "Por sustancia"**: una fila por sustancia en el orden del catálogo, con nombre, `UiBadge` del nivel y `ScoreBar` (de 39). Las que tienen "Sin uso reportado" muestran solo el badge, sin barra. Nota fija con los cortes del plan: "Alcohol: Bajo 0–10 · Moderado 11–26 · Alto ≥27. Otras sustancias: Bajo 0–3 · Moderado 4–26 · Alto ≥27."
6. **"Respuestas"** (`UiDisclosure`, cerrado por defecto): cada pregunta con la etiqueta elegida y su valor ("Varios días (1)"). Los ítems críticos llevan `UiBadge danger` "Ítem crítico". En ASSIST-A van agrupadas por sustancia.
7. **Notas**, si existen.

### `riskLevel` → color (tono)

| Instrumento | `success` | `info` | `warning` | `danger` |
| --- | --- | --- | --- | --- |
| GAD-7 | Mínima | Leve | Moderada | Grave |
| PHQ-9A | Sin depresión o mínima | Depresión leve | Depresión moderada | Depresión moderadamente grave · Depresión grave |
| CRIES-8 | Sin indicios clínicos de TEPT | — | — | Alto riesgo de Estrés Postraumático |
| ASQ-A | Negativo | — | Positivo | RiesgoInmediato (se muestra "Riesgo inmediato") |
| ASSIST-A | Sin uso reportado · Bajo | — | Moderado | Alto |

El color nunca es la única señal: el badge siempre lleva el texto del nivel y la barra lleva el número.

## Aplicaciones recientes (`RecentAssessmentsList`)

En `/instruments`. Hasta 20 filas: fecha y hora, alumno y matrícula, instrumento, `UiBadge` del nivel y, si aplica, `UiBadge danger` "Alerta crítica". Cada fila enlaza a su resultado. Vacío: `UiCallout` "Todavía no has aplicado instrumentos." Es una lista apilada (no `UiTable`: con cinco columnas obligaba a desplazar en horizontal a 375 px). Cada fila: enlace con la fecha, alumno, matrícula, instrumento y las etiquetas.

## Estados de las consultas

| Caso | Comportamiento |
| --- | --- |
| Cargando | `UiAlert info` "Cargando resultado…", `aria-busy`. |
| `401` | El interceptor redirige a login. |
| `403` | Redirige a `/`. |
| `404` | `UiAlert warning` "No encontramos este resultado." y botón "Volver a instrumentos" (cubre id inexistente, ajeno o ficha no vigente sin revelar cuál). |
| Red o `5xx` | `UiAlert danger` y botón "Reintentar" (deshabilitado mientras carga). |

## Diseño

Solo variables CSS del tema; ningún hex ni `rgb()`. Espaciado con `UiLayout` y la escala de `DESIGN.md`.

### Componentes reutilizados
`UiBasePage`, `UiCard`, `UiBadge`, `UiAlert`, `UiCallout`, `UiButton`, `UiDisclosure`, `UiLayout`. Nuevos (del módulo): `ScoreBar`, `CriticalAlert`, `RecentAssessmentsList`.

### Tokens por elemento

| Elemento | Componente | Tokens |
| --- | --- | --- |
| Tarjetas | `UiCard` | fondo `--color-surface-white`, borde `--color-border`, sombra `--card-shadow` |
| Nivel | `UiBadge` del tono | `--color-{tono}-badge`, `--color-{tono}-text`, `--color-{tono}-border` (danger usa la clase del componente) |
| Puntaje grande | CSS local | `--color-text-primary` |
| "de 21", cortes, notas | CSS local | `--color-text-secondary` |
| Barra: fondo | `ScoreBar` | fondo `--color-border`, borde `--color-border-medium` (se distingue de la tarjeta en claro y en oscuro) |
| Barra: relleno | `ScoreBar` | `--color-success` / `--color-info` / `--color-warning` / `--color-danger` según tono |
| Alerta crítica | `CriticalAlert` (`UiAlert danger`) | `--color-danger-bg`, `--color-danger-text`, `--color-danger-border`; borde izquierdo reforzado `--color-danger-strong` |
| Aviso ASQ-A positivo | `UiAlert warning` | `--color-warning-bg`, `--color-warning-text`, `--color-warning-border` |
| Fila de sustancia | CSS local | separador `--color-border-light`, nombre `--color-text-primary` |
| Respuestas | `UiDisclosure` | tokens del componente; etiqueta `--color-text-secondary` |
| Lista vacía | `UiCallout` | tokens del componente |
| Foco con teclado | global | `--color-border-focus` |

### Responsive y accesibilidad
- `ScoreBar`: `role="meter"` con `aria-valuemin`, `aria-valuemax`, `aria-valuenow` y `aria-label` ("Puntaje total: 12 de 21").
- `CriticalAlert`: `role="alert"`, se anuncia al cargar; no se puede cerrar.
- Claro y oscuro con tokens; contraste de las barras revisado en ambos modos.
- Móvil (375 px): tarjetas a una columna, sustancias apiladas, sin scroll horizontal.

## Aceptación

- Cada caso de la tabla del contrato se ve con el número, el nivel y el color esperados.
- P4, P5, P11, A4 y A5 muestran la alerta crítica arriba de todo; A2 y A3 muestran el aviso amarillo y **no** la alerta roja.
- S2 muestra Tabaco "Moderado" y Alcohol "Bajo" con el mismo puntaje 10.
- La lista de recientes enlaza a cada resultado y marca las alertas críticas.
- Un resultado de otro psicólogo muestra "No encontramos este resultado."
