# Instrumentos clínicos (backend)

Contrato: [instrumentos clínicos y scoring](../../../../specs/instruments.spec.md).

> Estado: **aprobada e implementada** (61 casos OK).

## Estructura (`Modules/Instruments/`)

- `InstrumentsController` y `AssessmentsController` viven en `InstrumentsController.cs`. Reutilizan `ServiceResult` y `ServiceOutcome` del módulo de citas (tipos genéricos de resultado, sin cambiarlos).
- `InstrumentsController`: delgado. Ruta `api/instruments`, `[Authorize(Roles = "Psychologist")]`. `GET /` y `GET /{code}/items`.
- `AssessmentsController`: delgado. Ruta `api/assessments`, `[Authorize(Roles = "Psychologist")]`. `POST apply`, `GET {id:guid}`, `GET recent`.
- `InstrumentsService`: lee el catálogo, verifica alumno, cita y ficha, guarda la aplicación y arma los DTOs.
- `AssessmentAnswerValidator` (Fase 3B): las validaciones de respuestas (opciones de cada ítem, reglas de ASSIST-A, evento de CRIES-8, pregunta funcional y notas), compartidas con la importación de tamizajes. Mismos mensajes y mismo orden que antes.
- `ScoringService`: **solo cálculo**. No toca la base ni HTTP. Una función por instrumento (`ScoreGad7`, `ScorePhq9A`, `ScoreCries8`, `ScoreAsqA`, `ScoreAssistA`) con la lógica de la sección 6 del plan, más las correcciones de las decisiones 2 y 4 del contrato. Recibe respuestas ya validadas y devuelve un `ScoringResult` tipado (`TotalScore`, `RiskLevel`, `CriticalFlag`, `CriticalDetails`, `ComputedScores`, subescalas y sustancias). Sin `dynamic`.
- `InstrumentsDTOs`: `InstrumentSummary`, `InstrumentDetail`, `ApplyAssessmentRequest`, `AssessmentResponse`, `AssessmentSummary`. Nunca se expone una entidad EF.
- Entidades en `Core/Entities/`: `ClinicalInstrument`, `InstrumentItem`, `AssistSubstance` y `StudentAssessment`. Mapeo en `TecNMDbContext` con los nombres `snake_case`, constraints e índices del contrato; `jsonb` para `response_options`, `raw_answers` y `computed_scores`.
- `Program.cs`: registrar `InstrumentsService` (scoped) y `ScoringService` (singleton, no guarda estado). Es el único archivo de fases anteriores que se toca, igual que en la Fase 2.

## Reglas de implementación

- Ficha vigente en cada llamada (existe e `is_active`), igual que `AppointmentsService`; si no, `404`.
- `psychologist_id` del claim `person_id`; `created_by` del claim `email`.
- **Orden en `POST apply`:**
  1. Ficha vigente.
  2. `requestId` ya usado por este psicólogo → devolver esa aplicación con `200` (antes de validar el resto, para que un reintento idéntico no falle).
  3. Instrumento activo por `instrumentCode`, si no `400`.
  4. Alumno `Active`, si no `400`.
  5. Cita opcional: mismo psicólogo, mismo alumno y no `Cancelled`, si no `400`.
  6. Respuestas: conjunto exacto de ítems y cada valor dentro de las opciones del ítem (leídas de `response_options`); reglas de ASSIST-A (7 sustancias, P1 obligatorio, P2–P7 obligatorias solo con P1 = 1 y prohibidas con P1 = 0); `functionalDifficulty` solo en GAD-7 (0–3); `traumaticEvent` obligatorio solo en CRIES-8; `notes` hasta 2000.
  7. `ScoringService` calcula; el service guarda con `SaveChangesAsync`.
  8. Si el guardado choca con `uq_student_assessments_request` (dos envíos simultáneos), se lee la aplicación existente y se devuelve con `200`.
- Las alertas críticas se calculan en `ScoringService` por número de ítem (PHQ-9A ítem 9, ASQ-A pregunta 5) y **siempre** se guardan; ninguna validación posterior las puede apagar. El cliente no manda banderas.
- `is_critical_flag` del seed sirve para que el formulario resalte los ítems; la regla del cálculo no depende de ese dato.
- Respuestas de error con `{ message }` en es-MX. Nunca el texto de una excepción.
- LINQ async con EF Core; sin SQL crudo y sin Repository. Las consultas de lectura usan `AsNoTracking`.
- `GET recent`: 20 más recientes del psicólogo, `OrderByDescending(applied_at)`, proyección directa al DTO.
- `GET {id}`: busca por `id` **y** `psychologist_id` (ajena = `404`).
- `AssessmentResponse.answers` se arma uniendo `raw_answers` con los ítems del instrumento para devolver texto y etiqueta (el frontend no recalcula nada).

## Datos

- `database.sql`: las 4 tablas y el catálogo completo (5 instrumentos, 36 ítems, 7 sustancias).
- `scripts/migrations/003-instruments.sql`: lo mismo con `IF NOT EXISTS` / `ON CONFLICT DO NOTHING`. Se puede repetir sin efectos. Se aplica a la base actual tras un `pg_dump` fuera del repo.
- Las inserciones de ítems buscan el instrumento por `code` (subconsulta), sin uuid fijos.

## Verificación

- `dotnet build backend/TecNM.Api.csproj`.
- Consultas de comprobación tras la migración: 5 instrumentos, ítems por instrumento (7, 9, 8, 5, 7), 7 sustancias, ítems críticos = PHQ9A·9 y ASQA·5, y los conteos de las tablas anteriores sin cambios.
- `node scripts/smoke/assessments-cases.mjs`: cada caso de la tabla del contrato (K1, G1–G8, P1–P11, C1–C5, A1–A5, S1–S5, J1–J5, E1–E18, R1) contra la API real con cookies de sesión; imprime esperado contra obtenido y "OK/FALLA" por caso. Borra solo sus filas (por id y por `notes = 'PRUEBA AUTOMÁTICA <corrida>'`) y muestra el conteo antes y después. E17 restaura la ficha aunque algo falle.
