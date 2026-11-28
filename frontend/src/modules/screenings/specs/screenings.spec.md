# Tamizajes (frontend)

Contrato de API: [specs/screenings.spec.md](../../../../../specs/screenings.spec.md). Reutiliza [student-assessments](../../student-assessments/specs/student-assessments.spec.md) (colores de nivel, barras, alerta crítica y pantalla de resultado). Reglas visuales: [DESIGN.md](../../../../DESIGN.md).

> Estado: **aprobada e implementada**. Verificada en la app real con `docs/templates/tamizaje-demo.csv` (datos ficticios) en claro, oscuro, 1280 px y 375 px.

## Alcance

| Ruta | Nombre | Pantalla |
| --- | --- | --- |
| `/screenings` | `screenings` | "Tamizajes": lista de alumnos con su tamizaje más reciente |
| `/screenings/import` | `screening-import` | "Importar respuestas": subir CSV, vista previa, confirmar y resumen |
| `/screenings/students/:studentId` | `screening-student` | "Historial de tamizaje" del alumno |

- Solo rol `Psychologist` (mismo guard por `meta.roles`).
- Sidebar del psicólogo: Panel, Agenda, Instrumentos, **Tamizajes**, Mi información (cambio aditivo).
- Las pantallas de la Fase 3 (`/instruments`, el formulario y `/assessments/:id`) no cambian. El resultado de una aplicación importada se ve en la misma pantalla `/assessments/:id`, que solo agrega el aviso de tamizaje y "Origen: importación del … · semestre …" cuando `source = 'Import'`.
- El frontend **no calcula** nada: muestra lo que devuelve la API.
- Textos: "tamizaje" y "nivel de riesgo"; nunca "diagnóstico". Aviso fijo en lista, detalle y resultado: "Resultados de tamizaje. No constituyen un diagnóstico."

## Archivos

| Archivo | Estado | Función |
| --- | --- | --- |
| `modules/screenings/types/screening.ts` | nuevo | Tipos de vista previa, resumen, lista paginada y detalle. |
| `modules/screenings/api/screeningsApi.ts` | nuevo | `downloadTemplate()`, `previewImport(file)`, `confirmImport(file)`, `getImports(page)`, `getScreeningStudents(filters)`, `getScreeningStudent(id)`. Los archivos van como `FormData`. |
| `modules/screenings/components/ImportDropzone.vue` | nuevo | Selector de archivo (`input type="file" accept=".csv"`), nombre y tamaño del archivo elegido, validación local de extensión y de 5 MB antes de enviar. |
| `modules/screenings/components/ImportPreviewPanel.vue` | nuevo | Contadores, alertas críticas primero y filas por estado. Se usa para la vista previa y para el resumen. |
| `modules/screenings/components/ScreeningFilters.vue` | nuevo | Búsqueda, filtros y orden de la lista. |
| `modules/screenings/components/ScreeningStudentRow.vue` | nuevo | Una fila de la lista: alumno, fecha, semestre, niveles por instrumento y marcas de alerta. |
| `modules/screenings/components/PaginationControls.vue` | nuevo | "Anterior", "Página X de Y" y "Siguiente", siguiendo la convención `page`/`limit` de la plantilla. No existe un componente compartido equivalente. |
| `modules/screenings/views/ScreeningsView.vue` | nuevo | Lista. |
| `modules/screenings/views/ScreeningImportView.vue` | nuevo | Importación. |
| `modules/screenings/views/ScreeningStudentView.vue` | nuevo | Historial del alumno. |
| `modules/screenings/routes.ts`, `index.ts` | nuevos | Rutas diferidas y API pública. |
| `modules/student-assessments/index.ts` | modificado (Fase 3) | Exporta `ScoreBar`, `riskTone`, `riskLabel` y `formatDateTime` para reutilizarlos. |
| `modules/student-assessments/views/AssessmentResultView.vue` | modificado (Fase 3) | Si `source = 'Import'`: aviso de tamizaje y origen. Nada más. |
| `app/router/index.ts`, `app/layouts/mainLayout.config.ts` | modificados (aditivo) | Rutas, títulos y "Tamizajes" en el sidebar. |

Nada de las fases 1 y 2 cambia.

## Pantallas

### Importar respuestas (`/screenings/import`)
1. **Paso 1, archivo:**
   - `UiCard` "Archivo de respuestas" con `ImportDropzone`.
   - `UiButton secondary` "Descargar plantilla CSV".
   - Texto de ayuda: "Exporta las respuestas desde Google Forms (Respuestas → Descargar .csv) y sube el archivo completo; solo se agregarán las respuestas nuevas."
   - `UiButton primary` "Revisar archivo".
2. **Paso 2, vista previa** (`ImportPreviewPanel`):
   - Contadores con `UiBadge`: "Nuevas: 12", "Ya importadas: 140", "Con error: 2", "Alumnos nuevos: 3".
   - **"Revisar de inmediato" primero:** una `CriticalAlert` por fila con respuesta crítica, con alumno, matrícula, fila, instrumento y detalle, **aunque la fila se haya rechazado** (en ese caso indica el motivo del rechazo).
   - **Errores que bloquean** (`UiAlert danger`, en rojo, antes de los avisos): columnas sin reconocer que afectan a PHQ-9A o ASQ-A (`blockingErrors`). Mientras existan, un `UiAlert danger` junto a los botones explica "No se puede confirmar: corrige los títulos de las columnas en el CSV (o en el formulario) y vuelve a revisar el archivo.".
   - Avisos del archivo (`UiAlert warning`): columnas ignoradas, instrumentos no incluidos y preguntas cuyo texto difiere del catálogo.
   - "Filas con error": fila, matrícula, nombre y motivo, y por instrumento el error con la columna.
   - "Filas nuevas": fila, alumno ("Alumno nuevo: se registrará" con `UiBadge info`), fecha, semestre y por instrumento el nivel con `UiBadge` del tono. Las importadas antes solo se cuentan.
   - Las listas largas muestran 20 filas y un botón "Mostrar más" (todo está ya en el navegador; no hay más peticiones).
   - Acciones: `UiButton primary` "Confirmar importación (12 nuevas)" y `UiButton secondary` "Elegir otro archivo".
   - "Confirmar" se deshabilita si hay 0 nuevas, si hay errores que bloquean (texto "Corrige los errores para importar") y mientras se envía. El servidor también lo impide (`400`).
   - Nada se guarda en este paso; lo dice un texto visible: "Todavía no se ha guardado nada."
3. **Paso 3, resumen:**
   - `UiAlert success` "Importación guardada".
   - Alertas críticas primero (mismas tarjetas, con enlace al resultado), luego contadores y filas con error.
   - Botones: "Ver tamizajes de esta importación" (lleva a `/screenings?lastImport=true`) e "Importar otro archivo".

Errores:
- `400` (archivo rechazado) o `413`: `UiAlert danger` con el mensaje de la API, y se vuelve al paso 1.
- `409`: `UiAlert warning` "Otra importación se guardó al mismo tiempo. Vuelve a intentarlo." y el botón "Confirmar" queda disponible otra vez.
- El archivo elegido se conserva en memoria para la confirmación y se descarta al salir de la pantalla. Nunca se guarda en `localStorage`.

### Lista de tamizajes (`/screenings`)
- `UiBasePage fluid`, título "Tamizajes", descripción "Alumnos que respondieron el formulario de tamizaje. Lo más reciente primero."
- Acciones: `UiButton primary` "Importar respuestas".
- **Filtros** (`ScreeningFilters`):
  - `UiField type="search"` "Buscar por matrícula o nombre", con espera de ~300 ms.
  - `UiChip` "Con alertas críticas".
  - `UiChip` "Agregados en mi última importación".
  - `UiField as="select"` "Instrumento" (Todos / GAD-7 / …) y, si hay instrumento, `UiField as="select"` "Nivel de riesgo" con las etiquetas de ese instrumento.
  - `UiField type="date"` "Desde" y "Hasta".
  - `UiField as="select"` "Ordenar": "Más reciente primero", "Alertas primero", "Nombre (A–Z)", "Grupo de atención (D primero)".
  - `UiChip` por grupo de atención (Fase 4, ver abajo).
  - `UiButton secondary` "Limpiar filtros".
- Los filtros y la página viven en la URL (`?q=&critical=…&page=`), para que recargar, el botón atrás y los enlaces conserven la vista.
- Cada cambio de filtro vuelve a la página 1 y hace **una** consulta. Las respuestas viejas se descartan.
- **Filas** (`ScreeningStudentRow`, lista apilada; en móvil cada fila es una tarjeta):
  - Nombre y enlace al historial.
  - Matrícula · carrera · semestre.
  - "Última respuesta: 24 de noviembre de 2026 a las 18:27" y "3 respuestas".
  - Un `UiBadge` por instrumento de la última respuesta, con el código y el nivel (por ejemplo "PHQ-9A · Depresión leve").
  - Alertas: `UiBadge danger` "Alerta crítica" si está en la última respuesta. Si solo está en respuestas anteriores, un `UiBadge warning` "Alerta crítica en el historial". Nunca se omiten.
- Paginación (`PaginationControls`): 20 por página y el texto "Mostrando 21–40 de 152".
- Vacío: `UiCallout` "Todavía no hay tamizajes importados." o, si hay filtros, "Ningún alumno coincide con los filtros."

### Historial de tamizaje (`/screenings/students/:studentId`)
- Encabezado: nombre del alumno; descripción "Matrícula · carrera · correo institucional".
- Aviso de tamizaje.
- Si alguna respuesta tiene alerta crítica, una `CriticalAlert` arriba con la fecha y el instrumento de cada una.
- Línea de tiempo (de la más reciente a la más vieja). Una `UiCard` por respuesta con:
  - Fecha, semestre y "Importado por … el …".
  - Una fila por instrumento: código, `UiBadge` del nivel, `ScoreBar` si hay puntaje, `UiBadge danger` si hay alerta y enlace "Ver detalle" a `/assessments/:id`.
- Aplicaciones manuales de la Fase 3 visibles para el psicólogo, en la misma línea de tiempo con la etiqueta "Aplicado en consulta".
- `404`: `UiAlert warning` "No encontramos tamizajes de este alumno."

## Grupo de atención A/B/C/D (Fase 4)

Contrato y reglas en `specs/classification.spec.md`. **El frontend no calcula el grupo**: muestra `group` (lista) y `classification` (detalle) tal como los devuelve la API, incluidos los textos.

### Etiqueta de grupo (`GroupBadge.vue`)
- Color **y** texto, con el `label` de la API: "Grupo A · Sin riesgo detectado en el tamizaje", "Grupo B · Riesgo leve", "Grupo C · Riesgo moderado", "Grupo D · Riesgo grave".
- Incompleto: se agrega "· incompleto". Sin grupo y batería incompleta: "Sin grupo · tamizaje incompleto". Sin grupo y sin aplicaciones: "Sin grupo".
- Colores: A `success` (verde), B `warning` (amarillo), D `danger` (rojo). **C naranja** definido solo en el módulo: clase local sobre `UiBadge` que reemplaza `--badge-bg`, `--state-text` y `--state-border` con `color-mix(in srgb, <token warning> 35%, <token danger>)` (35 % amarillo, 65 % rojo). Sin hexadecimales y sin cambiar componentes ni tokens compartidos. Contraste de texto ≥ 4.5:1 en claro y oscuro (verificado).
- "Sin grupo": `info`.

### Lista (`/screenings`)
- Cada fila muestra la etiqueta de grupo junto al nombre. Si está incompleto, una línea "Tamizaje incompleto: faltan ASQ-A, ASSIST-A.".
- Filtro "Grupo de atención" con `UiChip`: "Grupo A", "Grupo B", "Grupo C", "Grupo D", "Sin grupo"; se pueden combinar. En la URL: `?group=C,D` (`none` = sin grupo).
  - **Selección evidente (27/nov/2026):** cada botón activo lleva una palomita "✓" (decorativa, `aria-hidden`) y un borde más fuerte en `--color-border-focus` (contraste 11.4:1 en claro y 6.5:1 en oscuro; borde + sombra interior, sin cambiar el tamaño del botón), además del fondo. El estado lo anuncia el lector de pantalla con `aria-pressed` (lo pone `UiChip`). Estilos solo en el módulo; `UiChip` y los tokens no cambian.
  - Texto de ayuda debajo del título: "Puedes elegir varios grupos." (ligado al grupo de botones con `aria-describedby`).
  - Primer botón **"Todos"**: aparece activo cuando no hay ningún grupo elegido; al pulsarlo quita la selección del filtro de grupo (los demás filtros no cambian). La lógica del filtro no cambia.
- Orden nuevo "Grupo de atención (D primero)" (`sort=group`), también en la URL.
- Los chips y el selector se deshabilitan mientras carga.

### Detalle (`/screenings/students/:studentId`)
- Tarjeta "Grupo de atención" debajo de las alertas críticas del historial y antes del aviso de tamizaje:
  - Etiqueta de grupo y "Acción sugerida: …" (de la API).
  - Si hay motivos de alerta crítica, una `CriticalAlert` (roja, sin botón para cerrar) con cada alerta, su fuente y su fecha.
  - "Por qué": un punto por motivo, en el orden de la API, con el texto de la API (incluye fuente y fecha), una etiqueta de fuente ("Tamizaje" o "Aplicado en consulta"), "Decide el grupo" en los decisivos y "Ver resultado" si hay aplicación.
  - Si está incompleto: "Tamizaje incompleto: faltan … El grupo puede cambiar cuando se apliquen."
  - Nota: "El grupo se calcula con los tamizajes y con lo que tú aplicaste en consulta; otro psicólogo puede ver un grupo distinto si aplicó otros instrumentos."
- Lenguaje: "grupo de atención", "tamizaje", "nivel de riesgo"; nunca "diagnóstico" (salvo la leyenda "no constituye un diagnóstico").

## Estados de las consultas

| Caso | Comportamiento |
| --- | --- |
| Cargando | `UiAlert info` y `aria-busy`. |
| `401` | El interceptor redirige a login. |
| `403` | Redirige a `/`. |
| `404` ficha | `UiAlert warning` "Ficha no vigente" (mismo texto del panel). |
| Red o `5xx` | `UiAlert danger` y "Reintentar", deshabilitado mientras carga. |
| Envío de archivo | "Revisar archivo" y "Confirmar importación" quedan `loading` y `disabled`, con bloqueo de reentrada (`isSubmitting`). |

## Notas de implementación

- **Archivos adicionales:**
  - `components/InstrumentLevelBadges.vue`: etiquetas "GAD-7 · Leve" con color y texto, compartidas por la lista y la vista previa.
  - `components/CriticalReviewList.vue`: "Revisar de inmediato", con una `CriticalAlert` por alerta.
  - `utils/screening.ts`: nombres cortos, etiquetas de nivel para el filtro y conversión de filtros ↔ URL.
- **Aviso de tamizaje:** `ScreeningNotice` vive en `student-assessments` y se exporta desde allí, para que la pantalla de resultado de la Fase 3 lo use sin que `student-assessments` dependa de `screenings`. Se muestra en la lista, el historial, la vista previa, el resumen y el resultado de una aplicación importada.
- **Orden en el resultado importado:** primero la alerta crítica, luego el aviso de tamizaje con el origen (respondido el …, semestre, importado por …) y después la tarjeta "Resultado".
- **Historial:** las barras de puntaje usan el `maxScore` del catálogo (`GET /api/instruments`), sin calcular nada. "Volver a tamizajes" regresa a la lista con sus filtros si se llegó desde ella; si no, va a la lista sin filtros.
- **Sin diálogo:** la vista previa ya es el paso de confirmación, así que no hizo falta un diálogo ni el envoltorio `AppointmentDialog`. El espaciado entre bloques usa `UiLayout` (24 px).
- **Página fuera de rango:** si la URL pide una página mayor que la última (por ejemplo, tras un filtro), la vista se corrige a la última página.
- **Filtros:** la búsqueda espera ~300 ms y no consulta con 1 carácter. "Nivel de riesgo" se habilita solo con un instrumento elegido. "Limpiar filtros" aparece solo si hay alguno activo.

## Diseño

- Solo variables CSS del tema: azul marino, dorado y grises pizarra de `DESIGN.md`. Espaciado con `UiLayout` (24 px entre bloques) y la escala de 4/8.
- Claro, oscuro y 375 px sin desplazamiento horizontal.
- **Componentes reutilizados:** `UiBasePage`, `UiCard`, `UiBadge`, `UiAlert`, `UiCallout`, `UiButton`, `UiChip`, `UiField`, `UiLayout` y, de `student-assessments`, `CriticalAlert`, `ScoreBar` y `riskTone`. `UiTable` no se usa en las listas por la misma razón que en la Fase 3 (desborde a 375 px).
- **Componentes nuevos:** solo los de la tabla de archivos, todos del módulo.

| Elemento | Componente | Tokens |
| --- | --- | --- |
| Nivel por instrumento | `UiBadge` del tono de `riskTone` | `--color-{tono}-badge`, `--color-{tono}-text`, `--color-{tono}-border` |
| Alerta crítica | `CriticalAlert` / `UiBadge danger` | `--color-danger-*`, borde `--color-danger-strong` |
| Alerta en el historial | `UiBadge warning` | `--color-warning-*` |
| Alumno nuevo | `UiBadge info` | `--color-info-*` |
| Contadores de la vista previa | `UiBadge` | `success` nuevas, `info` ya importadas, `danger` con error |
| Filas de la lista | CSS local | separador `--color-border-light`; nombre `--color-text-primary`; datos `--color-text-secondary`/`--color-text-muted` |
| Filtro activo | `UiChip pressed` | `--color-primary-subtle` |
| Paginación | `UiButton secondary` | tokens del componente |
| Aviso de tamizaje | CSS local | `--color-text-secondary` |
| Foco | global | `--color-border-focus` |

El color nunca es la única señal: cada badge lleva el texto del nivel o de la alerta.

### Accesibilidad
- El selector de archivo tiene `label` visible y los errores de archivo se anuncian con `role="alert"`.
- Las alertas críticas usan `role="alert"`.
- Los contadores y los resultados de la lista se anuncian con `aria-live="polite"`.
- La paginación es un `nav` con `aria-label="Paginación"` y `aria-current="page"`.

## Aceptación

- Subir el CSV ficticio muestra la vista previa con las alertas críticas arriba y no guarda nada hasta confirmar.
- Confirmar muestra el resumen con las alertas primero. Reimportar el mismo archivo muestra 0 nuevas.
- La lista filtra, busca, ordena y pagina, y conserva la vista al recargar.
- El historial muestra todas las respuestas del alumno y enlaza a cada resultado.
- `alumno` y `admin` no ven "Tamizajes" y son redirigidos a `/`.
- Las pantallas de la Fase 3 siguen igual.
- `npm run build`, `check-layout.mjs`, sin colores literales, revisión en claro, oscuro, 375 px y 1280 px.

## Expediente (Fase 5, aditivo)

- Cada fila de la lista (`ScreeningStudentRow`) tiene el enlace "Ver expediente" a `/screenings/students/:studentId/record` (módulo `patient-records`). El nombre del alumno sigue llevando al historial de tamizaje.
- `index.ts` exporta además `GroupBadge`, `GroupCard`, `shortName`, `getScreeningSummary`, `getMaxScores` y los tipos que usa el expediente.
- `getScreeningSummary()` llama a `GET /screenings/summary` para los contadores del panel. Spec: [patient-records.spec.md](../../../../../specs/patient-records.spec.md).
