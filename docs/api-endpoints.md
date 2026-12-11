# Endpoints de la API

Tabla de **todos** los endpoints del backend al 30/nov/2026. Se obtuvo leyendo los controladores (`backend/Modules/*/…Controller.cs`), `backend/Program.cs` y los servicios que deciden cada respuesta. Las specs se usaron para confirmar. Si una spec y el código no coinciden, manda el código; ver "Rutas que solo aparecen en las specs".

- Base: `https://localhost:6120/api` (backend directo) o `/api` desde el frontend (nginx).
- 25 endpoints en total: 3 públicos, 3 para cualquier sesión y 19 solo para `Psychologist`.

## Reglas comunes

**Autenticación**
- La sesión viaja en la cookie httpOnly `auth_token`, un JWT. Ver `specs/auth.spec.md`.
- En cada petición el backend vuelve a leer la cuenta: si está desactivada o no existe, responde **401**. El rol también se toma de la base, no del token.

**Códigos que comparten todos los endpoints protegidos**

| Código | Cuándo |
| --- | --- |
| **401** | Sin cookie, con un token inválido o vencido, o con la cuenta desactivada. |
| **403** | Sesión válida, pero el rol no es el que pide el endpoint. Solo aplica a los que exigen `Psychologist`. |
| **404 «La cuenta no tiene una ficha de psicólogo vigente.»** | Rol `Psychologist`, pero sin ficha en `psychologists` o con la ficha dada de baja (`is_active = false`). Aplica a todos los endpoints de psicólogo. |

**400 automático:** en los `POST` y `PATCH` con cuerpo JSON, un JSON mal formado responde 400 antes de llegar al servicio.

**404 de ruta:** las rutas con `{id}`, `{studentId}` o `{personId}` exigen un UUID. Si no lo es, responde 404 sin cuerpo antes de llegar al servicio.

**Roles**
- `Psychologist`: solo cuentas con ese rol.
- `Cualquier sesión`: cualquier cuenta activa (`User`, `Admin` o `Psychologist`).
- `Público`: sin sesión.

**Mensajes:** todos están en español, en el campo `message` del cuerpo, salvo donde la tabla dice "sin cuerpo".

## Salud y autenticación

Fuente: `Program.cs` y `Modules/Auth/AuthController.cs` (spec `specs/auth.spec.md`).

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | Comprobar que la API está arriba; responde `{ "status": "ok" }`. | Público | 200 |
| POST | `/api/auth/login` | Iniciar sesión con usuario y contraseña. Crea las cookies `auth_token` (httpOnly) y `session_exp`, y devuelve el usuario con su rol. | Público | 200 · 400 (sin usuario o contraseña, usuario de más de 64 caracteres o contraseña de más de 256; sin cuerpo) · 401 «Usuario o contraseña incorrectos.» |
| GET | `/api/auth/me` | Datos de la cuenta en sesión y de su persona. | Cualquier sesión | 200 · 401 |
| POST | `/api/auth/logout` | Cerrar sesión: borra las dos cookies. | Público (funciona aunque no haya sesión) | 204 |

## Padrón institucional (plantilla)

Fuente: `Modules/People/PeopleController.cs` (specs `specs/people.spec.md` y `specs/student-number.spec.md`).

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/people/{personId}` | Ficha de directorio de una persona por su id (UUID): nombre, correo y datos de alumno o empleado. | Cualquier sesión | 200 · 401 · 404 (no existe, o el id no es un UUID; sin cuerpo) |
| GET | `/api/people?studentNumber=` · `?employeeNumber=` · `?username=` | Buscar a una persona por **exactamente uno** de los tres identificadores. La matrícula se normaliza (sin espacios alrededor, en mayúsculas) con la regla `StudentNumbers`. | Cualquier sesión | 200 · 400 «Indica únicamente una matrícula, número de empleado o usuario válido.» (ninguno o más de uno, vacío, más de 64 caracteres o parámetros extra) · 401 · 404 (no existe, o la matrícula no es una letra + 8 o 9 dígitos; sin cuerpo) |

## Psicólogo (Fase 1)

Fuente: `Modules/Psychologists/PsychologistsController.cs` (spec `specs/psychologists.spec.md`).

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/psychologists/me` | Ficha profesional del psicólogo en sesión: cédula, especialidad y datos de empleado. | Psychologist | 200 · 401 · 403 · 404 (sin ficha vigente) |

## Agenda y citas (Fase 2)

Fuente: `Modules/Appointments/AppointmentsController.cs` y `AppointmentsService.cs` (spec `specs/appointments.spec.md`). Cada psicólogo ve y modifica **solo sus citas**.

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/appointments/today` | Citas de hoy del psicólogo, según la hora de Monclova. | Psychologist | 200 · 401 · 403 · 404 (sin ficha) |
| GET | `/api/appointments?from=&to=&status=&studentId=` | Citas del psicólogo en un rango de fechas (`aaaa-mm-dd`, máximo 62 días). Se pueden filtrar por estado y por alumno. | Psychologist | 200 · 400 (fechas faltantes o con otro formato, inicio posterior al fin, rango de más de 62 días, estado o alumno inválido) · 401 · 403 · 404 (sin ficha) |
| GET | `/api/appointments/students?q=` | Buscar alumnos activos por matrícula o nombre, sin importar acentos ni mayúsculas, para agendar. | Psychologist | 200 · 400 «Escribe de 2 a 64 caracteres para buscar un alumno.» · 401 · 403 · 404 (sin ficha) |
| POST | `/api/appointments` | Crear una cita: alumno, fecha, hora en múltiplos de 15 min, duración y motivo. | Psychologist | 201 · 400 (alumno, fecha u hora inválidos, hora fuera de los múltiplos de 15 min, motivo vacío o de más de 500 caracteres, fecha pasada, alumno no disponible) · 401 · 403 · 404 (sin ficha) · 409 (choca con otra cita programada del psicólogo o del alumno) |
| PATCH | `/api/appointments/{id}/status` | Cerrar una cita como completada, cancelada o no asistió, con notas opcionales. | Psychologist | 200 · 400 (estado inválido, notas de más de 1000 caracteres, completar o marcar no asistió una cita que aún no comienza) · 401 · 403 · 404 (la cita no existe o no es del psicólogo; o sin ficha) · 409 «La cita ya fue cerrada y no admite ese cambio.» |

## Instrumentos y aplicaciones en consulta (Fase 3)

Fuente: `Modules/Instruments/InstrumentsController.cs`, que contiene `InstrumentsController` y `AssessmentsController`, e `InstrumentsService.cs` (specs `specs/instruments.spec.md` y `student-assessments`).

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/instruments` | Catálogo de los 5 instrumentos activos (GAD-7, PHQ-9A, CRIES-8, ASQ-A y ASSIST-A). | Psychologist | 200 · 401 · 403 · 404 (sin ficha) |
| GET | `/api/instruments/{code}/items` | Preguntas, opciones y periodo de un instrumento, para aplicarlo. | Psychologist | 200 · 401 · 403 · 404 «El instrumento no existe.» o sin ficha |
| POST | `/api/assessments/apply` | Aplicar un instrumento en consulta. El backend calcula el puntaje, el nivel de riesgo y la alerta crítica. Usa `requestId` para no duplicar: el mismo `requestId` devuelve la aplicación ya guardada. | Psychologist | 201 (guardada ahora) · 200 (reintento con el mismo `requestId`) · 400 (falta `requestId`, instrumento inexistente, alumno no disponible, cita inválida, respuestas incompletas o fuera de rango) · 401 · 403 · 404 (sin ficha) |
| GET | `/api/assessments/recent` | Aplicaciones recientes hechas **por este psicólogo**. | Psychologist | 200 · 401 · 403 · 404 (sin ficha) |
| GET | `/api/assessments/{id}` | Resultado de una aplicación. Las importadas las ve cualquier psicólogo; las hechas en consulta, solo quien las aplicó. | Psychologist | 200 · 401 · 403 · 404 «No se encontró la aplicación.» (no existe o es una aplicación en consulta de otro psicólogo) · 404 sin cuerpo si el id no es un UUID · 404 sin ficha |

## Importación de tamizajes (Fase 3B)

Fuente: `Modules/Screenings/ScreeningsController.cs` (`ScreeningImportsController`) y `ScreeningImportService.cs` (specs `specs/screenings.spec.md` y `specs/student-number.spec.md`).

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/screening-imports/template` | Descargar la plantilla CSV con las 89 columnas del formulario, en UTF-8 con BOM. | Psychologist | 200 (archivo `text/csv`) · 401 · 403 · 404 (sin ficha) |
| POST | `/api/screening-imports/preview` | Revisar un CSV del Google Form **sin guardar nada**. Da el estado de cada fila (nueva, ya importada o con error), las alertas de "Revisar de inmediato", los avisos y los errores que bloquean. | Psychologist | 200 (también cuando hay errores que bloquean: van en `blockingErrors`) · 400 (sin archivo, no es `.csv`, CSV ilegible o sin encabezados reconocibles) · 401 · 403 · 404 (sin ficha) · 413 «El archivo excede 5 MB.» |
| POST | `/api/screening-imports` | Confirmar la importación del **mismo** archivo; se revalida todo. Guarda solo las filas nuevas, crea a los alumnos nuevos (sin cuenta) y sus aplicaciones. | Psychologist | 201 (se guardó una importación) · 200 (no había filas nuevas; no se registra nada) · 400 (los mismos de la vista previa, más «No se puede importar el archivo: …» si una columna de PHQ-9A o ASQ-A no se reconoció, y matrícula inválida como defensa) · 401 · 403 · 404 (sin ficha) · 409 «Otra importación se guardó al mismo tiempo. Vuelve a intentarlo.» · 413 |
| GET | `/api/screening-imports?page=&limit=` | Historial de importaciones de todos los psicólogos: quién importó y los contadores. | Psychologist | 200 · 400 (página menor que 1 o tamaño fuera de 10 a 50) · 401 · 403 · 404 (sin ficha) |

## Tamizajes y grupo de atención (Fases 3B y 4)

Fuente: `Modules/Screenings/ScreeningsController.cs` (`ScreeningsController`) y `ScreeningsQueryService.cs` (specs `specs/screenings.spec.md` y `specs/classification.spec.md`). El grupo A/B/C/D **se calcula al consultar**. Cuenta todo lo importado más las aplicaciones en consulta del propio psicólogo.

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/screenings/students?q=&critical=&instrument=&level=&from=&to=&lastImport=&group=&sort=&page=&limit=` | Lista paginada de alumnos con tamizaje, con su respuesta más reciente y su grupo de atención. Filtros: búsqueda, alertas (también las del historial), instrumento y nivel, fechas, última importación propia y grupo (`A`, `B`, `C`, `D` o `none`, varios separados por coma). Orden: `recent`, `name`, `critical` o `group`. | Psychologist | 200 · 400 (página o tamaño inválidos, orden inválido, búsqueda fuera de 2 a 64 caracteres, instrumento inexistente, nivel sin instrumento, fechas con otro formato o invertidas, grupo inválido) · 401 · 403 · 404 (sin ficha) |
| GET | `/api/screenings/students/{studentId}` | Historial de tamizaje de un alumno: respuestas importadas, aplicaciones en consulta propias, y grupo con su "por qué". | Psychologist | 200 · 401 · 403 · 404 «No encontramos tamizajes de este alumno.» (no existe, o no tiene tamizajes ni aplicaciones propias) o sin ficha |
| GET | `/api/screenings/summary` | Contadores del panel: total de alumnos, alumnos con alerta crítica en el tamizaje y alumnos por grupo (A, B, C, D y sin grupo). Cada cifra es igual al total de la lista con ese filtro. | Psychologist | 200 · 401 · 403 · 404 (sin ficha) |

## Expediente del alumno (Fase 5)

Fuente: `Modules/PatientRecords/PatientRecordsController.cs` y `PatientRecordsService.cs` (spec `specs/patient-records.spec.md`).

| Verbo | Ruta | Para qué sirve | Rol requerido | Códigos posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/patients/{studentId}/record` | Expediente: datos del alumno, grupo con su "por qué", indicador de alerta crítica e historial cronológico. El historial reúne tamizajes, aplicaciones en consulta propias y citas propias. También trae quién lo generó, para el PDF. | Psychologist | 200 · 401 · 403 · 404 «No se encontró el alumno.» (no existe, o este psicólogo no tiene nada visible de él) · 404 sin cuerpo si el id no es un UUID · 404 sin ficha |

## Rutas que solo aparecen en las specs (no existen)

| Ruta | Dónde aparece | Por qué no existe |
| --- | --- | --- |
| `POST /api/students/{id}/classify` | `specs/classification.spec.md` (decisión D-10) y el plan original | Se descartó: el grupo se calcula al consultar y viene en `GET /api/screenings/students` y en su detalle. |
| `GET /api/students/{id}/classification` | `specs/classification.spec.md` (D-10) | Mismo motivo. |
| `GET /api/reports/groups-distribution`, `GET /api/reports/alerts` | Plan, Fase 5 original | Se reemplazaron por `GET /api/screenings/summary` (Fase 5 reducida). Siguen pendientes como reportes. |

## Resumen por rol

| Rol | Endpoints |
| --- | --- |
| Público | `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/logout` |
| Cualquier sesión | `GET /api/auth/me`, `GET /api/people/{personId}`, `GET /api/people?…` |
| Psychologist (con ficha vigente) | Los 19 restantes: psicólogo (1), citas (5), instrumentos (2), aplicaciones (3), importaciones (4), tamizajes (3) y expediente (1) |
