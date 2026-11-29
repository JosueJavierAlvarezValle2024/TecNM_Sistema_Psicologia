# Fase 5 reducida — Panel con contadores y expediente del alumno

> **Estado: APROBADA el 27/nov/2026.** P-1 a P-9 aprobadas como se recomendaron (tabla al final), con los añadidos del usuario: texto "con alerta crítica en el tamizaje" (P-4), nota en el expediente sobre alertas de consulta, pie y nombre del PDF, y corrección del plan sobre jsPDF (P-5).

## Objetivo

1. **Panel del psicólogo**: contadores de citas de hoy, alumnos con alerta crítica (incluida la del historial) y alumnos por grupo de atención. Cada contador lleva a la lista de Tamizajes ya filtrada o a la Agenda de hoy.
2. **Expediente del alumno**: una pantalla con sus datos, grupo de atención y "por qué", y el historial de tamizajes, aplicaciones en consulta y citas en orden cronológico. Se abre desde la lista de Tamizajes.
3. **Exportar el expediente a PDF** con jsPDF, **solo si 1 y 2 quedaron probados**; si no, queda anotado como pendiente.

## Reglas que no cambian

- **Sin tablas nuevas ni migraciones.** No se toca la base. Todo se calcula al consultar.
- **Se reutiliza la lógica existente; no se duplica:**
  - El grupo sale de `GroupClassifier` y del `ClassifyAsync` de `ScreeningsQueryService`.
  - Los filtros de la lista se reutilizan tal cual.
  - Las citas salen de `AppointmentsService` (`WithStudent`/`ToResponse`).
- **Visibilidad igual que en las fases 2 a 4:**
  - Tamizajes importados: los ve cualquier psicólogo con ficha vigente (decisión 17).
  - Aplicaciones en consulta: solo las ve quien las aplicó (D-2). Por eso el grupo puede variar entre psicólogos.
  - Citas: cada psicólogo ve solo las suyas.
- **Seguridad:** solo el rol `Psychologist` con ficha vigente. Sin sesión → 401. Otro rol → 403. Sin ficha vigente → 404 con "La cuenta no tiene una ficha de psicólogo vigente.".
- **Lenguaje:** "tamizaje", "nivel de riesgo" y "grupo de atención". Nunca "diagnóstico" ni "padece".
- **Alertas críticas** (PHQ-9A ítem 9, ASQ-A pregunta 5): siempre visibles y en rojo, con `CriticalAlert`, sin botón de cerrar. Nunca se omiten, ni en pantalla ni en el PDF.
- **Diseño:**
  - Solo tokens de `DESIGN.md`/`global.css`; nada de hex ni `rgb()`.
  - Componentes `Ui*` existentes, sin modificar componentes compartidos ni tokens globales.
  - Revisar claro, oscuro, 375 px (sin scroll horizontal) y 1280 px.
- **Fases anteriores:** solo cambios aditivos en el panel (contadores) y en la lista de Tamizajes (enlace al expediente). No cambia ningún endpoint existente.

## Backend

### 1. `GET /api/screenings/summary` — contadores del panel

En `ScreeningsController`/`ScreeningsQueryService` (aditivo). Usa **la misma población que la lista** (`student_latest_screenings`) y el mismo `ClassifyAsync`, así cada número coincide con el `total` de la lista filtrada.

```json
{
  "totalStudents": 14,
  "criticalStudents": 3,
  "groups": { "A": 4, "B": 2, "C": 2, "D": 5, "none": 1 },
  "incompleteStudents": 2
}
```

| Campo | Igual a | Enlace en el panel |
| --- | --- | --- |
| `criticalStudents` | `total` de `GET /screenings/students?critical=true` | `/screenings?critical=true` |
| `groups.X` | `total` de `GET /screenings/students?group=X` | `/screenings?group=X` |
| `groups.none` | `total` de `GET /screenings/students?group=none` | `/screenings?group=none` |
| `incompleteStudents` | alumnos con grupo marcado "incompleto" o sin grupo | (solo informativo, ver P-4) |

Errores: 401, 403, 404 (sin ficha vigente).

### 2. `GET /api/patients/{studentId}/record` — expediente

Nuevo módulo `backend/Modules/PatientRecords/` (`PatientRecordsController`, `PatientRecordsService`, `PatientRecordsDTOs`).

El servicio **compone** consultas que ya existen:
- `ScreeningsQueryService`: datos del alumno, clasificación con "por qué", respuestas importadas y aplicaciones en consulta del psicólogo. Se expone un método público que hoy es parte de `GetStudentAsync`, sin cambiar su resultado.
- `AppointmentsService.ListForStudentAsync(psychologistId, studentId)` (nuevo, aditivo): todas las citas **del psicólogo en sesión** con ese alumno, sin rango de fechas. Reutiliza `WithStudent()` y `ToResponse()`.

```json
{
  "student": { "studentId": "…", "studentNumber": "E25999005", "fullName": "…", "programName": "…", "institutionalEmail": "…", "latestSemester": "2026-2" },
  "classification": { "...": "el mismo StudentClassification de la Fase 4" },
  "hasCriticalAlert": true,
  "timeline": [
    { "kind": "Appointment", "at": "2026-11-27T16:00:00Z", "appointment": { "...": "AppointmentResponse" } },
    { "kind": "ManualAssessment", "at": "…", "assessment": { "...": "ManualAssessmentItem" } },
    { "kind": "Screening", "at": "…", "screening": { "...": "ScreeningSubmissionItem (con instrumentos, niveles y alertas)" } }
  ],
  "generatedAt": "2026-11-27T18:00:00Z"
}
```

- `timeline` va ordenado por `at` (ver P-2) y, en un empate, por tipo y luego por id. Así el orden es estable y el PDF sale igual que la pantalla.
- Para las citas, `at` es la fecha programada. Para las aplicaciones en consulta, la fecha de aplicación. Para los tamizajes, la fecha de respuesta del formulario.
- 404 "No se encontró el alumno." si el alumno no existe o si este psicólogo no tiene nada visible de él (ver P-3).

### Pruebas por script (`scripts/smoke/patient-records-cases.mjs`)

| Caso | Esperado |
| --- | --- |
| Panel y expediente con `psicologo` | 200 |
| Sin cookie | 401 |
| Con `alumno` y con `admin` | 403 |
| Psicólogo sin ficha vigente (se desactiva y **se revierte**, con consulta de confirmación) | 404 |
| Expediente de un id inexistente | 404 |
| `criticalStudents` y cada `groups.X` | igual al `total` de la lista con ese filtro |
| `psicologo2` en el expediente de un alumno con aplicaciones de `psicologo` | no ve esas aplicaciones ni sus citas |
| Alumno con alerta crítica en el historial | `hasCriticalAlert = true` y la alerta aparece en `classification.reasons` |
| Orden de `timeline` | estable y cronológico |

Además se vuelven a correr `screenings-cases.mjs` (65) y `classification-cases.mjs` (46) para confirmar que no hay regresiones.

## Frontend

### Panel (`psychologist-dashboard`, aditivo)

- **Ubicación:** nueva fila "Resumen" arriba de la tarjeta "Citas de hoy". No cambian la ficha ni los estados existentes.
- **Tarjetas de contadores:** cada una es un enlace (`RouterLink`) con estilo de tarjeta KPI de `DESIGN.md` (borde superior de 4 px, cifra grande en `--color-text-primary`).

| Tarjeta | Contenido | Destino |
| --- | --- | --- |
| Citas de hoy | Total de citas de hoy y "N pendientes". Usa los datos que ya trae `GET /appointments/today`, sin petición nueva. | `/agenda` (abre en el día de hoy) |
| Alertas críticas | Cifra y el texto "con alerta crítica en el tamizaje" (incluida la del historial). Borde y texto en tono danger. | `/screenings?critical=true` |
| Grupo A, B, C, D | `GroupBadge` con el color y el texto del grupo, más la cifra. | `/screenings?group=X` |
| Sin grupo | `GroupBadge` "Sin grupo · tamizaje incompleto", más la cifra. | `/screenings?group=none` |

- **Accesibilidad:** cada tarjeta tiene un nombre accesible completo, por ejemplo "3 alumnos con alerta crítica. Ver en Tamizajes".
- **Carga independiente:** el resumen se consulta aparte. Si falla, se ve un `UiAlert danger` solo en esa sección y el resto del panel sigue funcionando. "Actualizar información" recarga las tres consultas y se deshabilita mientras alguna carga.
- **Cero alumnos:** la tarjeta muestra 0 y sigue siendo enlace.
- **Responsive:** las tarjetas usan un grid con `auto-fill` (mínimo 9rem); en 375 px quedan en dos columnas y el texto no se corta.
- **Enlaces nuevos** ("Ver expediente" y "Ver resultado" del historial): usan el color `--color-border-focus`, que es azul marino en claro (11.4:1) y azul claro en oscuro (6.5:1). `--color-primary` en oscuro da ~2.5:1 sobre la tarjeta.

### Expediente (nuevo módulo `frontend/src/modules/patient-records/`)

- **Ruta:** `/screenings/students/:studentId/record`, nombre `student-record`, `meta: { requiresAuth, roles: ['Psychologist'] }`.
- **Cómo se abre:** enlace "Ver expediente" en cada fila de la lista de Tamizajes (`ScreeningStudentRow`, aditivo). Es navegación, por eso es un `RouterLink` y no un botón; mide 44 px de alto y su `aria-label` es "Ver expediente de {nombre}". La fila conserva su enlace actual al historial de tamizaje.
- **Contenido**, en este orden:
  1. **Encabezado:** nombre, matrícula y carrera. Acciones: "Volver a Tamizajes" (regresa a la lista con sus filtros) y "Exportar PDF" (solo en la etapa 3).
  2. **Alerta crítica:** `CriticalAlert` arriba si hay alguna alerta, aunque sea del historial. No se puede cerrar. Nota breve: "Este expediente incluye también las alertas críticas detectadas en las aplicaciones que hiciste en consulta." (P-4: el contador del panel solo cuenta las del tamizaje importado).
  3. **"Datos del alumno":** matrícula, nombre, carrera, correo institucional y semestre del último tamizaje.
  4. **"Grupo de atención":** el `GroupCard` de la Fase 4 reutilizado tal cual, con acción sugerida, "por qué", origen y fecha de cada motivo, y la nota de que otro psicólogo puede ver otro grupo.
  5. **"Historial":** una sola línea de tiempo (ver P-1) con tres tipos de entrada, cada una con su badge:
     - **Tamizaje:** fecha, semestre, instrumentos con su nivel de riesgo y alerta, y "Ver resultado".
     - **Aplicado en consulta:** fecha, instrumento, nivel, puntaje, alerta y "Ver resultado".
     - **Cita:** fecha y hora, duración, estado con el mismo badge de la Agenda, motivo y notas.
  6. **Pie:** "Este expediente reúne tamizajes y citas; no es un diagnóstico."
- **Estados:**
  - Cargando: `aria-busy`, botones deshabilitados.
  - 404 del alumno: `UiAlert warning` "No se encontró el alumno o no tienes información visible de él."
  - 404 por ficha no vigente: el mensaje del panel.
  - 403: redirige a `/`.
  - 401: lo atiende el interceptor de `http.ts`.
  - Red o 5xx: `UiAlert danger` con "Reintentar".
- **Componentes:** `UiBasePage`, `UiCard`, `UiBadge`, `UiButton`, `UiAlert`, `UiLayout` y `UiText`. De tamizajes, se exportan desde su `index.ts` (cambio aditivo): `GroupCard`, `GroupBadge` y `CriticalAlert`. El badge de estado de cita sale de `appointments`.

### PDF (etapa 3, solo si lo anterior pasó)

- **Botón "Exportar PDF"** en el expediente. Genera el archivo en el navegador con jsPDF a partir de los mismos datos de la pantalla, sin otra petición. El botón se deshabilita mientras genera.
- **Contenido:**
  - Encabezado "Departamento de Psicología · TecNM Campus Monclova", la leyenda "Documento confidencial" y la fecha y el psicólogo que lo generó.
  - Datos del alumno.
  - Grupo de atención y "por qué".
  - Alertas críticas en un recuadro rojo al inicio.
  - Historial cronológico.
  - Pie en cada página: "Documento confidencial. Resultado de tamizaje, no diagnóstico" y "Página N de M".
- **Nombre del archivo:** `expediente-{matricula}-{aaaa-mm-dd}.pdf` (matrícula, nunca el nombre del alumno).
- jsPDF se instala en esta fase (`npm install jspdf`); la imagen Docker del frontend lo instala con `npm install`/`npm ci` en su build.
- **Colores:** jsPDF no lee variables CSS. Para que el PDF no use hex, se leen los tokens con `getComputedStyle` en tema claro. Ver P-6.

## Archivos previstos

| Archivo | Estado |
| --- | --- |
| `specs/patient-records.spec.md` | nuevo (esta spec) |
| `backend/Modules/PatientRecords/PatientRecordsController.cs`, `PatientRecordsService.cs`, `PatientRecordsDTOs.cs` | nuevos |
| `backend/Modules/Screenings/ScreeningsQueryService.cs`, `ScreeningsController.cs`, `ScreeningsDTOs.cs` | aditivos (`summary` y un método público reutilizable) |
| `backend/Modules/Appointments/AppointmentsService.cs` | aditivo (`ListForStudentAsync`) |
| `backend/Program.cs` | registra `PatientRecordsService` |
| `frontend/src/modules/patient-records/**` (spec, types, api, views, components, routes, index) | nuevos |
| `frontend/src/modules/psychologist-dashboard/views/PsychologistDashboardView.vue` y su spec | aditivos (contadores) |
| `frontend/src/modules/screenings/components/ScreeningStudentRow.vue`, `index.ts`, `api`, `types` y su spec | aditivos |
| `frontend/src/app/router/index.ts` | registra la ruta y su título |
| `frontend/package.json` y `package-lock.json` | solo en la etapa 3, si se aprueba jsPDF (P-5) |
| `scripts/smoke/patient-records-cases.mjs` | nuevo |
| `docs/plan-sistema-psicologia.md` y `CLAUDE.md` | nota de la Fase 5 reducida |

## Fuera de alcance (pendiente)

- Tabla `patient_follow_ups` y notas de seguimiento.
- Cómo y quién da por **atendida** una alerta crítica (D-3).
- Bitácora de cambios de grupo.
- Reportes `/api/reports/*` y estadísticas por fecha.

## Decisiones (aprobadas tal como se recomendaron)

| # | Pregunta | Recomendación |
| --- | --- | --- |
| P-1 | ¿Historial en **una sola línea de tiempo** (tamizajes, aplicaciones y citas mezclados) o en dos secciones separadas? | Una sola línea de tiempo, con un badge por tipo. |
| P-2 | ¿Orden del historial? | Lo más reciente primero, igual que el resto del sistema. |
| P-3 | ¿Cuándo se puede abrir el expediente? | Si el alumno tiene al menos un tamizaje importado, una aplicación tuya o una cita contigo. Si no, 404. Como solo se abre desde la lista, siempre tendrá tamizaje. |
| P-4 | El contador de alertas usa el filtro "Con alertas" de la lista, que **solo cuenta alertas de tamizajes importados**. Una alerta que tú detectaste en consulta ya pone al alumno en el grupo D (cuenta en esa tarjeta), pero no en "Alertas críticas". | Dejarlo igual para que el número coincida con la lista, sin cambiar la Fase 3B. La tarjeta dirá "con alerta crítica en el tamizaje". En el expediente sí se muestran todas las alertas visibles. |
| P-5 | jsPDF **no está instalado** (el plan dice que sí, pero `package.json` no lo tiene). | Agregar `jspdf` como dependencia en la etapa 3, sin plugins (sin autotable), con `npm install`. Cambia `package.json` y `package-lock.json`. |
| P-6 | Colores del PDF. | Blanco y negro más el rojo de alerta, leído de los tokens con `getComputedStyle`. Imprime bien y no usa hex en el código. |
| P-7 | Datos del alumno en el expediente. | Solo los que ya expone el sistema: matrícula, nombre, carrera, correo institucional y semestre. Sin teléfono ni domicilio (mínimo necesario). |
| P-8 | ¿El panel muestra también "incompletos"? | No como tarjeta aparte: "Sin grupo" ya se ve, y la lista marca "incompleto" en cada fila. `incompleteStudents` no se devuelve. |
| P-9 | ¿Ruta del endpoint del expediente? | `GET /api/patients/{studentId}/record`, como dice el plan, y `GET /api/screenings/summary` en lugar de `/api/reports/*`, porque reutiliza la lista. |

## Resultados (27/nov/2026)

- **API:** `node scripts/smoke/patient-records-cases.mjs` → **14 OK de 14** (R1–R14).
  - Respuestas: 200, 401, 403, y 404 tanto sin ficha vigente como con un alumno inexistente.
  - Los contadores coinciden con el total de la lista en los 6 filtros.
  - `psicologo2` no ve las aplicaciones ni las citas de `psicologo`.
  - El orden del historial es estable.
  - Sin regresiones: `screenings-cases.mjs` 65 OK y `classification-cases.mjs` 46 OK. La base quedó igual antes y después.
- **Pantallas** (Chrome sin ventana, app real):
  - Panel, expediente y lista en 1280 y 375 px, claro y oscuro: sin scroll horizontal y sin errores de consola.
  - Cada contador lleva a la lista con el mismo número de alumnos (alertas 2/2, grupo D 6/6, sin grupo 1/1) o a `/agenda`.
  - "Volver a Tamizajes" conserva los filtros.
  - La alerta crítica tiene `role="alert"` y no tiene botón de cerrar.
- **PDF:** jsPDF 4.2.1, que se descarga solo al exportar (archivo aparte).
  - Archivos de prueba: `expediente-E25999005-2026-11-27.pdf` (1 página) y `expediente-I20260001-2026-11-27.pdf` (2 páginas).
  - Cada página lleva el pie y "Página N de M".
  - Las alertas van al inicio, en un recuadro rojo. El texto queda dentro del recuadro y no se encima con el pie.
  - El rojo es el `--color-danger-strong` del tema claro, aunque la pantalla esté en oscuro.
  - El contenedor instala jsPDF con `npm ci` sin errores.
- **Deuda de la Fase 3B (no se cambió):** los nombres de alumno de la lista y los enlaces "Ver detalle" del historial de tamizaje usan `--color-primary`, que en oscuro da ~2.5:1. Si se aprueba, se cambian a `--color-border-focus`, como en esta fase.
