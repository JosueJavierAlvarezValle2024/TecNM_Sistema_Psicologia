# Tamizajes (backend)

Contrato: [tamizajes: importación de respuestas desde CSV](../../../../specs/screenings.spec.md). Reutiliza el módulo [Instruments](../../Instruments/specs/instruments.spec.md).

> Estado: **aprobada e implementada** (65 casos OK; Fase 3 sigue en 61 OK).

## Estructura (`Modules/Screenings/`)

| Pieza | Función |
| --- | --- |
| `ScreeningImportsController` | Delgado. `GET template`, `POST preview`, `POST` (confirmar) y `GET` (historial). `[RequestSizeLimit(5 MB)]` en los dos `POST`. |
| `ScreeningsController` | Delgado. `GET students` (lista) y `GET students/{studentId}` (detalle). |
| `CsvSubmissionReader` | Convierte el archivo en `SubmissionTable { headers, rows }`. RFC 4180 (comillas dobles, `""`, comas y saltos de línea dentro de comillas), quita el BOM, detecta `,` o `;` por la línea de encabezados, rechaza bytes que no son UTF-8 válido. No sabe nada de instrumentos. |
| `ScreeningImportService` | Recibe `IReadOnlyList<SubmissionRow>` y el origen (`Csv`). Empareja columnas con el catálogo, valida cada fila, empareja o prepara al alumno y calcula con `ScoringService`. `PreviewAsync` no escribe nada; `ImportAsync` repite todo y guarda en una transacción. |
| `ScreeningColumnMap` | Resultado de leer los encabezados: columna → (instrumento, ítem, sustancia) o campo de identificación. Se arma una vez por archivo; los errores de encabezado rechazan el archivo completo. |
| `ScreeningsQueryService` | Lista con filtros, orden y paginación sobre la vista `v_student_latest_screening`, y detalle con el historial. Solo LINQ. |
| `ScreeningsDTOs` | `ImportPreview`, `ImportSummary`, `ImportRowResult`, `ImportInstrumentResult`, `CriticalAlertItem`, `ImportHistoryItem`, `ScreeningStudentItem`, `PagedResult<T>`, `ScreeningStudentDetail`. Nunca entidades EF. |
| Entidades | `ScreeningImport`, `ScreeningSubmission` y la vista `StudentLatestScreening` (sin clave, solo lectura). `StudentAssessment` agrega `Source` y `SubmissionId`. |

### Reutilización de la Fase 3 (sin duplicar reglas)

- Las validaciones de respuestas de `InstrumentsService` (`ValidateStandard`, `ValidateAssist`, opciones permitidas, evento de CRIES-8 y pregunta funcional de GAD-7) se **extraen** a una clase compartida, `AssessmentAnswerValidator`, que usan los dos servicios. Para la API manual no cambia ningún comportamiento: el script de la Fase 3 debe seguir con 61 OK.
- La única diferencia de la importación es la regla de ASSIST-A con P1 = No (decisión 7 del contrato): el lector descarta antes de validar las celdas P2–P7 vacías o con valor 0. Una respuesta distinta de 0 se deja pasar, y el validador la rechaza con su mensaje de siempre.
- `ScoringService` se usa tal cual.
- `GET /api/assessments/{id}` (Fase 3) cambia **solo** su regla de acceso: una aplicación `Import` la ve cualquier psicólogo vigente, y una `Manual` solo su dueño. La respuesta agrega `source`, `submittedAt`, `semester` e `importedBy` (campos nuevos, nada se quita).

## Orden de validación

1. Ficha vigente del psicólogo.
2. Archivo: tamaño ≤ 5 MB (también por `RequestSizeLimit`, que responde `413`), extensión `.csv`, UTF-8, al menos una fila y ≤ 5 000 filas.
3. Encabezados: identificación obligatoria presente y cada código conocido sin repetir; si no, `400` y no se procesan filas. Un texto de pregunta distinto del catálogo (normalizado) solo genera un aviso.
4. Por fila:
   1. Marca temporal válida.
   2. Matrícula y nombre.
   3. Alumno existente (vigente y mismo nombre, comparado sin acentos, mayúsculas ni espacios) o datos completos para crearlo (correo con formato válido y libre, carrera del catálogo, año de ingreso 1900–2200).
   4. Semestre 1–15.
   5. Clave repetida en el archivo.
   6. Clave ya importada → `Duplicate`.
5. Por instrumento de cada fila nueva: no respondido, válido (se calcula) o error. Si una fila nueva no tiene ningún instrumento válido, la fila es error ("Sin instrumentos válidos en la respuesta"). Las alertas críticas en instrumentos con error se detectan leyendo solo la celda del ítem crítico.
6. `criticalAlerts` ("Revisar de inmediato"): toda fila **no duplicada** con respuesta crítica de riesgo en PHQ9A-9 o ASQA-5, **aunque la fila o el instrumento sean error**, leyendo solo esa celda. Una celda crítica ilegible también entra. Ordenadas por fila.

## Guardado (`ImportAsync`)

- Una transacción EF Core (`BeginTransactionAsync`) con:
  - la importación con sus contadores,
  - los alumnos nuevos (`Person` + `Student`),
  - las respuestas (`ScreeningSubmission`),
  - las aplicaciones (`StudentAssessment`, `source = 'Import'`, `applied_at = submitted_at`).
- Antes de guardar se vuelven a buscar las claves en la base para pasar a `Duplicate` las que otra importación guardó mientras tanto.
- Si de todos modos choca una restricción única (`uq_screening_submissions_key`, `uq_people_institutional_email`, `uq_students_student_number`), se revierte todo y se responde `409`.
- Las búsquedas se hacen en bloque, sin una consulta por fila: claves existentes, alumnos por matrícula, correos y carreras.

## Vista `v_student_latest_screening`

Creada en la migración (DDL permitido; el código C# no lleva SQL). Una fila por alumno con al menos una respuesta importada:
- `student_id`, `latest_submission_id`, `latest_submitted_at` y `latest_semester`.
- `submissions_count`.
- `latest_critical`: alguna aplicación de la última respuesta con alerta.
- `history_critical`: alguna aplicación importada del alumno con alerta.
- `latest_import_id`: importación de la que vino la última respuesta.

Se mapea con `HasNoKey().ToView(...)`. Los filtros `instrument`, `level` y `lastImport` se resuelven con LINQ sobre la vista unida a `student_assessments` y a `screening_submissions`. Para `lastImport`, un alumno entra si **cualquiera** de sus respuestas vino de la última importación del psicólogo, no solo la más reciente.

## Migración

`scripts/migrations/004-screenings.sql` (aditiva, se puede repetir; además inserta las 6 carreras del campus con `ON CONFLICT (code) DO NOTHING`):
- `CREATE TABLE IF NOT EXISTS` para las dos tablas.
- `ALTER TABLE student_assessments ADD COLUMN IF NOT EXISTS …` con `DEFAULT 'Manual'`, así las filas existentes quedan `Manual`.
- Restricciones condicionadas con `DO $$ … IF NOT EXISTS … $$`.
- `CREATE OR REPLACE VIEW`.

Lo mismo se agrega a `database.sql`. Se aplica tras un `pg_dump` fuera del repo; nunca `down -v`.

## Verificación

- `dotnet build`.
- Las consultas posteriores a la migración confirman que las tablas anteriores conservan sus conteos y que las aplicaciones existentes quedaron `Manual`.
- `scripts/smoke/screenings-cases.mjs`:
  - Genera CSV **ficticios** en una carpeta temporal, nunca en el repo, y reproduce los casos I1–I30 y K1–K5 contra la API real (K3–K5: formulario simulado; I28a–I28c: formatos anteriores de títulos; I29a–I29d: formato sin prefijos, por texto y por posición; I30a–I30d: errores que bloquean en PHQ-9A y ASQ-A).
  - Incluye un CSV "difícil": comas, comillas y saltos de línea dentro de campos, BOM y CRLF.
  - Borra solo sus propios datos: alumnos ficticios con matrícula válida de prueba `{letra}99{corrida}{nn}` (ver `specs/student-number.spec.md`), sus respuestas, aplicaciones e importaciones.
- `scripts/smoke/assessments-cases.mjs` (Fase 3) sigue con 61 OK.
