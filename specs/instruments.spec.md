# Instrumentos clínicos y scoring

Contrato compartido entre backend y frontend (Fase 3). Specs locales: [backend](../backend/Modules/Instruments/specs/instruments.spec.md), [frontend: instrumentos](../frontend/src/modules/instruments/specs/instruments.spec.md) y [frontend: resultados](../frontend/src/modules/student-assessments/specs/student-assessments.spec.md). Reglas transversales de [auth.spec.md](./auth.spec.md), [psychologists.spec.md](./psychologists.spec.md) y [appointments.spec.md](./appointments.spec.md) aplican sin excepción.

> Estado: **aprobada**. Base de datos, backend (61 casos OK) y frontend implementados y verificados. Las decisiones del final se resolvieron con la opción recomendada.

Fuente: plan, secciones 3 (instrumentos), 5.3 a 5.6 (tablas), 6.1 a 6.5 (scoring) y Fase 3. **Preguntas, opciones, valores y puntos de corte se copian tal cual del plan; no se cambian.**

## Alcance

- Catálogo de los 5 instrumentos oficiales del departamento: GAD-7, PHQ-9A, CRIES-8, ASQ-A y ASSIST-A.
- El psicólogo aplica un instrumento a un alumno, la API calcula el resultado y lo guarda.
- Consultar un resultado guardado y la lista de las aplicaciones recientes del propio psicólogo.
- Alertas críticas: PHQ-9A ítem 9 y ASQ-A pregunta 5. **Nunca se omiten.**
- Fuera de alcance: clasificación A/B/C/D (Fase 4, sección 6.6), expediente del alumno y seguimiento (Fase 5), editar o borrar una aplicación, aplicación por el propio alumno, notificaciones fuera del sistema.

## Modelo

Tablas nuevas (sección 5 del plan), con las convenciones del repo: restricciones con nombre, `NOT NULL` explícitos y `snake_case`.

```sql
CREATE TABLE clinical_instruments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(20) NOT NULL,
    name varchar(160) NOT NULL,
    description text,
    population varchar(160),
    eval_period varchar(80),
    total_items integer NOT NULL,
    max_score integer,
    instrument_type varchar(20) NOT NULL DEFAULT 'Standard',
    is_active boolean NOT NULL DEFAULT true,
    CONSTRAINT pk_clinical_instruments PRIMARY KEY (id),
    CONSTRAINT uq_clinical_instruments_code UNIQUE (code),
    CONSTRAINT ck_clinical_instruments_type CHECK (instrument_type IN ('Standard', 'Subscale', 'Matrix'))
);

CREATE TABLE instrument_items (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    instrument_id uuid NOT NULL,
    item_number integer NOT NULL,
    question_text text NOT NULL,
    subscale varchar(80),
    is_critical_flag boolean NOT NULL DEFAULT false,
    response_options jsonb NOT NULL,
    sort_order integer NOT NULL,
    CONSTRAINT pk_instrument_items PRIMARY KEY (id),
    CONSTRAINT uq_instrument_items_number UNIQUE (instrument_id, item_number),
    CONSTRAINT fk_instrument_items_instruments FOREIGN KEY (instrument_id) REFERENCES clinical_instruments(id) ON DELETE RESTRICT
);

CREATE TABLE assist_substances (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name varchar(80) NOT NULL,
    sort_order integer NOT NULL,
    CONSTRAINT pk_assist_substances PRIMARY KEY (id),
    CONSTRAINT uq_assist_substances_name UNIQUE (name)
);

CREATE TABLE student_assessments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL,                    -- decisión 6 (idempotencia)
    student_id uuid NOT NULL,
    instrument_id uuid NOT NULL,
    psychologist_id uuid NOT NULL,
    appointment_id uuid,
    raw_answers jsonb NOT NULL,
    computed_scores jsonb NOT NULL,
    total_score integer,
    risk_level varchar(60) NOT NULL,             -- decisión 2 (el plan dice varchar(20))
    critical_flag boolean NOT NULL DEFAULT false,
    critical_details text,
    traumatic_event text,
    notes text,
    applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by varchar(254) NOT NULL,
    CONSTRAINT pk_student_assessments PRIMARY KEY (id),
    CONSTRAINT uq_student_assessments_request UNIQUE (psychologist_id, request_id),
    CONSTRAINT ck_student_assessments_critical CHECK (critical_flag = false OR critical_details IS NOT NULL),
    CONSTRAINT fk_student_assessments_students FOREIGN KEY (student_id) REFERENCES students(person_id) ON DELETE RESTRICT,
    CONSTRAINT fk_student_assessments_instruments FOREIGN KEY (instrument_id) REFERENCES clinical_instruments(id) ON DELETE RESTRICT,
    CONSTRAINT fk_student_assessments_psychologists FOREIGN KEY (psychologist_id) REFERENCES psychologists(person_id) ON DELETE RESTRICT,
    CONSTRAINT fk_student_assessments_appointments FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE RESTRICT
);

CREATE INDEX ix_student_assessments_student_applied ON student_assessments (student_id, applied_at);
CREATE INDEX ix_student_assessments_psychologist_applied ON student_assessments (psychologist_id, applied_at);
```

Diferencias con el plan: restricciones e índices con nombre, `NOT NULL` explícitos, `request_id` (decisión 6), `risk_level` más ancho (decisión 2) y `student_assessments` se crea en esta fase (decisión 1).

- `response_options`: arreglo `[{ "value": 0, "label": "Nunca" }, ...]`, en el orden en que se muestran.
- `created_by`: correo de la sesión (claim `email`), como en citas.
- Las aplicaciones no se editan ni se borran desde la API: son registro clínico.

### Cómo llega a la base

- **Bases nuevas:** tablas y catálogo en `database.sql` (es catálogo oficial, no dato de demostración). Sin aplicaciones de ejemplo en el seed.
- **Base actual:** script aditivo `scripts/migrations/003-instruments.sql` (`CREATE TABLE IF NOT EXISTS` + inserciones con `ON CONFLICT DO NOTHING`; no toca otras tablas). Se aplica con `docker exec -i ... psql`, **después** de un respaldo con `pg_dump` guardado fuera del repo. Nunca `down -v`.

## Catálogo (datos semilla)

| code | name | description | population | eval_period | type | total_items | max_score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GAD7` | GAD-7 — Escala de Ansiedad Generalizada | Generalized Anxiety Disorder 7 | Adolescentes ≥12 años y adultos | Últimas 2 semanas | Standard | 7 | 21 |
| `PHQ9A` | PHQ-9A — Cuestionario de Salud del Paciente para Adolescentes | Patient Health Questionnaire – Adolescents | Adolescentes | Últimas 2 semanas | Standard | 9 | 27 |
| `CRIES8` | CRIES-8 — Escala de Impacto de Eventos Revisada para Niños | Children's Revised Impact of Event Scale | Niñas, niños y adolescentes | Últimos 7 días (después de un evento traumático) | Subscale | 8 | 40 |
| `ASQA` | ASQ-A — Tamizaje de Riesgo Suicida | Ask Suicide-Screening Questions – Adolescents | *(null)* | *(null)* | Standard | 5 | *(null)* |
| `ASSISTA` | ASSIST-A — Tamizaje de Consumo de Sustancias | Alcohol, Smoking and Substance Involvement Screening Test – Adolescentes | 12–17 años | Vida entera y últimos 3 meses | Matrix | 7 | *(null)* |

ASQ-A no trae población ni periodo en el plan: se dejan vacíos en lugar de inventarlos (su tiempo de aplicación, "1–2 minutos", no es un periodo). ASSIST-A no tiene puntaje total: su máximo es **39 por sustancia** (6 + 6 + 7 + 8 + 6 + 6).

Ítems y opciones: **texto exacto de la sección 3 del plan**.
- GAD-7 y PHQ-9A: opciones `0 Nunca · 1 Varios días · 2 Más de la mitad de los días · 3 Casi todos los días`.
- PHQ-9A ítem 9: `is_critical_flag = true`.
- CRIES-8: opciones `0 Nunca · 1 Rara vez · 3 A veces · 5 Muchas veces` (no consecutivas). `subscale`: `Intrusion` (ítems 1, 3, 5, 7) y `Evitacion` (2, 4, 6, 8), como dice el plan.
- ASQ-A: opciones `0 No · 1 Sí`. Pregunta 5: `is_critical_flag = true`.
- ASSIST-A: 7 ítems P1 a P7 (`item_number` 1 a 7) con la descripción del plan como texto (decisión 8) y sus valores:

| Ítem | Texto | Opciones (valor) |
| --- | --- | --- |
| P1 | Uso alguna vez en la vida | No (0) · Sí (1) |
| P2 | Frecuencia de uso (últimos 3 meses) | Nunca (0) · 1–2 veces (2) · Mensual (3) · Semanal (4) · Diario/casi diario (6) |
| P3 | Deseo intenso o urgencia de consumo | Nunca (0) · 1–2 veces (3) · Mensual (4) · Semanal (5) · Diario/casi diario (6) |
| P4 | Problemas de salud, escolares, sociales o legales | Nunca (0) · 1–2 veces (4) · Mensual (5) · Semanal (6) · Diario/casi diario (7) |
| P5 | Incumplimiento de responsabilidades | Nunca (0) · 1–2 veces (5) · Mensual (6) · Semanal (7) · Diario/casi diario (8) |
| P6 | Preocupación de terceros | No (0) · Sí, últimos 3 meses (6) · Sí, antes (3) |
| P7 | Intento fallido de reducir o suspender | No (0) · Sí, últimos 3 meses (6) · Sí, antes (3) |

  **Actualización del 26/nov/2026 (migración `005-assist-wording.sql`):** el texto se alineó con el PDF del departamento (`docs/fuentes-departamento/ASSIST-A.pdf`). Las opciones de P6/P7 llevan coma, y los títulos de P3, P4 y P5 terminan en "(últimos 3 meses)": "Deseo intenso o urgencia de consumo (últimos 3 meses)", "Problemas de salud, escolares, sociales o legales (últimos 3 meses)" e "Incumplimiento de responsabilidades (últimos 3 meses)". El periodo de P3–P5 es una inferencia del encabezado del PDF, pendiente de validar con el departamento (plan, sección 11). Valores, puntajes y cortes no cambian.
- Sustancias (`assist_substances`, en este orden): Tabaco, Alcohol, Cannabis, Cocaína, Anfetaminas/Estimulantes, Inhalantes, Sedantes/Hipnóticos.
- GAD-7, pregunta funcional (no suma): "¿Qué tan difícil ha sido realizar tus actividades?" con `0 Nada · 1 Algo · 2 Muy · 3 Extremadamente` (decisión 5).

## Reglas de scoring

Calculadas **solo en el backend** (`ScoringService`); el cliente nunca manda puntajes, niveles ni banderas. `risk_level` guarda exactamente la etiqueta del plan (sección 6).

| Instrumento | Cálculo | `risk_level` |
| --- | --- | --- |
| GAD-7 | Suma de los 7 ítems (0–21) | 0–4 `Mínima` · 5–9 `Leve` · 10–14 `Moderada` · ≥15 `Grave`. Punto de corte ≥10. |
| PHQ-9A | Suma de los 9 ítems (0–27) | 0–4 `Sin depresión o mínima` · 5–9 `Depresión leve` · 10–14 `Depresión moderada` · 15–19 `Depresión moderadamente grave` · 20–27 `Depresión grave` |
| CRIES-8 | Intrusión = 1+3+5+7; Evitación = 2+4+6+8; Total = ambas (0–40) | 0–16 `Sin indicios clínicos de TEPT` · ≥17 `Alto riesgo de Estrés Postraumático` |
| ASQ-A | Sin puntaje (`total_score = null`) | Pregunta 5 = Sí → `RiesgoInmediato` · si no, algún Sí en 1–4 → `Positivo` · si no → `Negativo` |
| ASSIST-A | Por sustancia: si P1 = No → 0 y `Sin uso reportado`; si P1 = Sí → P2+P3+P4+P5+P6+P7 (P1 no suma). `total_score = null` | Alcohol: 0–10 `Bajo` · 11–26 `Moderado` · ≥27 `Alto`. Otras: 0–3 `Bajo` · 4–26 `Moderado` · ≥27 `Alto`. General = la más alta (decisión 4). |

### Alertas críticas (nunca se omiten)

| Disparador | `critical_flag` | `critical_details` (texto del plan, 6.2 y 6.4) |
| --- | --- | --- |
| PHQ-9A ítem 9 > 0 (cualquier respuesta distinta de "Nunca") | `true` | `Ítem 9 (ideación suicida) respondido con valor {n} — requiere evaluación inmediata` |
| ASQ-A pregunta 5 = Sí | `true` | `Pregunta 5 positiva — RIESGO INMEDIATO. No dejar al alumno solo, notificar autoridades.` |

- La alerta se activa **sin importar el puntaje total** ni el resto de respuestas: un PHQ-9A con total 1 y el ítem 9 en "Varios días" queda `Sin depresión o mínima` **con alerta crítica**.
- La base lo refuerza: `critical_flag = true` exige `critical_details` (`ck_student_assessments_critical`).
- ASQ-A `Positivo` sin la pregunta 5 **no** es alerta crítica: se muestra como aviso ("Evaluación clínica el mismo día"), según la sección 3.4.

### `computed_scores` (forma del plan, 5.6)

```
GAD7:    { "total": 12, "level": "Moderada" }
PHQ9A:   { "total": 8, "level": "Depresión leve", "item9_flag": false }
CRIES8:  { "intrusion": 11, "evitacion": 9, "total": 20, "level": "Alto riesgo de Estrés Postraumático" }
ASQA:    { "result": "Positivo", "immediate_risk": false }
ASSISTA: { "Tabaco": { "score": 4, "level": "Moderado" }, "Alcohol": { "score": 0, "level": "Sin uso reportado" }, ... }
```

`raw_answers`: GAD-7/PHQ-9A/CRIES-8/ASQ-A `{ "1": 2, "2": 1, ... }` (GAD-7 agrega `"functional": n` si se respondió, decisión 5); ASSIST-A `{ "Tabaco": { "P1": 1, "P2": 2, ... }, "Alcohol": { "P1": 0 }, ... }`.

## Reglas de negocio

- Todo bajo `[Authorize(Roles = "Psychologist")]` con ficha **vigente**; si no, `404` "La cuenta no tiene una ficha de psicólogo vigente." (igual que citas).
- `psychologist_id` sale de la sesión; nunca del cliente.
- Solo alumnos con `status = 'Active'` (decisión 7).
- `appointmentId` es opcional. Si viene, debe ser una cita **del mismo psicólogo y del mismo alumno** que no esté `Cancelled`; si no, `400` "La cita indicada no es válida." (sin revelar si existe).
- Validación estricta: deben venir **todas** las respuestas del instrumento y cada valor debe ser una de las opciones de ese ítem. Sobran o faltan respuestas → `400`.
- ASSIST-A: deben venir las 7 sustancias con P1. Si P1 = Sí, P2 a P7 son obligatorias; si P1 = No, P2 a P7 **no deben venir** (`400`, decisión 3).
- CRIES-8: `traumaticEvent` obligatorio, 1 a 1000 caracteres (decisión 9). En otros instrumentos debe venir vacío.
- `notes` opcional, hasta 2000 caracteres.
- Cada psicólogo ve solo sus aplicaciones. Una ajena se trata como inexistente (`404`).
- **Idempotencia:** el cliente manda un `requestId` (uuid) generado una vez por formulario. Si ya existe una aplicación de ese psicólogo con ese `requestId`, la API devuelve `200` con esa misma aplicación y no guarda otra.

## API

### `GET /api/instruments`
Catálogo activo, ordenado como la tabla de arriba. `200` con `InstrumentSummary[]`.

### `GET /api/instruments/{code}/items`
Instrumento con sus ítems (por `sort_order`) y, para ASSIST-A, las sustancias. `code` sin distinguir mayúsculas. `404` "El instrumento no existe." si no existe o está inactivo (decisión 10).

### `POST /api/assessments/apply`
```
{
  requestId: uuid,
  instrumentCode: "GAD7" | "PHQ9A" | "CRIES8" | "ASQA" | "ASSISTA",
  studentId: uuid,
  appointmentId?: uuid | null,
  answers?: { "1": 0..3, ... },                       // todos menos ASSIST-A
  substanceAnswers?: { "Tabaco": { "P1": 1, "P2": 2, ... }, ... },   // solo ASSIST-A
  functionalDifficulty?: 0..3 | null,                  // solo GAD-7, opcional
  traumaticEvent?: string,                             // solo CRIES-8, obligatorio ahí
  notes?: string
}
```
`201` con `AssessmentResponse` (nueva) o `200` (mismo `requestId` repetido). `400` con mensaje en es-MX si algo no cumple las reglas.

### `GET /api/assessments/{id}`
Una aplicación propia. `200` con `AssessmentResponse`; `404` si no existe o es de otro psicólogo. **Fase 3B:** las aplicaciones **importadas** (`source = 'Import'`) las ve cualquier psicólogo con ficha vigente, y la respuesta agrega `source`, `submittedAt`, `semester` e `importedBy` (ver [screenings.spec.md](./screenings.spec.md)).

### `GET /api/assessments/recent`
Las 20 aplicaciones propias más recientes, de la más nueva a la más vieja (decisión 11). `200` con `AssessmentSummary[]`. **Fase 3B:** solo las manuales; las importadas se consultan en Tamizajes.

### DTOs
```
InstrumentSummary { code, name, description, population | null, evalPeriod | null, instrumentType, totalItems, maxScore | null }
InstrumentDetail  { ...InstrumentSummary,
                    items: [{ itemNumber, questionText, subscale | null, isCritical, options: [{ value, label }] }],
                    substances: [{ name, sortOrder }] }          // vacío salvo ASSIST-A
AssessmentResponse {
  id, appliedAt (ISO 8601 con offset), instrument: { code, name, instrumentType, maxScore | null },
  student: { personId, studentNumber, name, programName },
  appointmentId | null,
  totalScore | null, riskLevel, criticalFlag, criticalDetails | null,
  subscales: [{ name: "Intrusión" | "Evitación", score, maxScore: 20 }],                  // solo CRIES-8
  substances: [{ name, used, score, maxScore: 39, level }],                               // solo ASSIST-A
  answers: [{ itemNumber, questionText, value, label, isCritical, substance | null }],    // lo que se respondió
  functionalDifficulty: { value, label } | null,
  traumaticEvent | null, notes | null
}
AssessmentSummary { id, appliedAt, instrumentCode, instrumentName, studentName, studentNumber, riskLevel, criticalFlag }
```

### Códigos
`200` / `201` éxito · `400` datos inválidos · `401` sin sesión · `403` rol distinto de `Psychologist` · `404` sin ficha vigente, instrumento inexistente o aplicación ajena/inexistente.

## Casos de prueba (para comprobar a mano)

Respuestas en el orden de los ítems. Todos los casos válidos se envían con un alumno `Active` y deben devolver `201`.

### GAD-7 (suma de 7; corte ≥10)

| # | Respuestas (ítems 1–7) | Total | Nivel | Alerta |
| --- | --- | --- | --- | --- |
| G1 | 0 0 0 0 0 0 0 | 0 | Mínima | no |
| G2 | 1 1 1 1 0 0 0 | 4 | Mínima (límite) | no |
| G3 | 1 1 1 1 1 0 0 | 5 | Leve | no |
| G4 | 2 1 1 1 1 1 2 | 9 | Leve (límite) | no |
| G5 | 2 2 2 1 1 1 1 | 10 | Moderada (punto de corte) | no |
| G6 | 2 2 2 2 2 2 2 | 14 | Moderada (límite) | no |
| G7 | 3 2 2 2 2 2 2 | 15 | Grave | no |
| G8 | 3 3 3 3 3 3 3 | 21 | Grave (máximo) | no |

### PHQ-9A (suma de 9; ítem 9 crítico)

| # | Respuestas (ítems 1–9) | Total | Nivel | Alerta crítica |
| --- | --- | --- | --- | --- |
| P1 | 0 0 0 0 0 0 0 0 0 | 0 | Sin depresión o mínima | no |
| P2 | 1 1 1 1 0 0 0 0 0 | 4 | Sin depresión o mínima (límite) | no |
| P3 | 1 1 1 1 1 0 0 0 0 | 5 | Depresión leve | no |
| **P4** | 0 0 0 0 0 0 0 0 **1** | 1 | Sin depresión o mínima | **sí**: "…respondido con valor 1…" |
| **P5** | 1 1 1 1 1 1 1 1 **1** | 9 | Depresión leve (límite) | **sí**: valor 1 |
| P6 | 2 2 1 1 1 1 1 1 0 | 10 | Depresión moderada | no |
| P7 | 2 2 2 2 2 2 1 1 0 | 14 | Depresión moderada (límite) | no |
| P8 | 2 2 2 2 2 2 2 1 0 | 15 | Depresión moderadamente grave | no |
| P9 | 3 3 3 2 2 2 2 2 0 | 19 | Depresión moderadamente grave (límite) | no |
| P10 | 3 3 3 3 2 2 2 2 0 | 20 | Depresión grave | no |
| **P11** | 3 3 3 3 3 3 3 3 **3** | 27 | Depresión grave (máximo) | **sí**: valor 3 |

### CRIES-8 (valores 0, 1, 3, 5; corte ≥17)

| # | Respuestas (ítems 1–8) | Intrusión (1+3+5+7) | Evitación (2+4+6+8) | Total | Nivel |
| --- | --- | --- | --- | --- | --- |
| C1 | 0 0 0 0 0 0 0 0 | 0 | 0 | 0 | Sin indicios clínicos de TEPT |
| C2 | 1 3 1 3 1 3 1 3 | 4 | 12 | 16 | Sin indicios clínicos de TEPT (límite) |
| C3 | 5 3 5 3 1 0 0 0 | 11 | 6 | 17 | Alto riesgo de Estrés Postraumático (punto de corte) |
| C4 | 5 0 5 0 5 0 5 0 | 20 | 0 | 20 | Alto riesgo de Estrés Postraumático (solo intrusión) |
| C5 | 5 5 5 5 5 5 5 5 | 20 | 20 | 40 | Alto riesgo de Estrés Postraumático (máximo) |

Todos con `traumaticEvent` = "Caso de prueba".

### ASQ-A (No = 0, Sí = 1; pregunta 5 crítica)

| # | Respuestas (1–5) | Resultado | Alerta crítica | Aviso |
| --- | --- | --- | --- | --- |
| A1 | 0 0 0 0 0 | Negativo | no | — |
| A2 | 1 0 0 0 0 | Positivo | no | "Evaluación clínica el mismo día" |
| A3 | 0 0 0 1 0 | Positivo | no | "Evaluación clínica el mismo día" |
| **A4** | 0 0 0 0 **1** | RiesgoInmediato | **sí**: "Pregunta 5 positiva — RIESGO INMEDIATO…" | — |
| **A5** | 1 1 1 1 **1** | RiesgoInmediato | **sí** | — |

### ASSIST-A (por sustancia; P1 no suma; máximo 39)

Formato de cada sustancia: `P1 P2 P3 P4 P5 P6 P7`. Las sustancias no listadas van con P1 = 0.

| # | Sustancias con uso | Puntaje y nivel por sustancia | General |
| --- | --- | --- | --- |
| S1 | ninguna (las 7 con P1 = 0) | todas 0 · Sin uso reportado | Sin uso reportado |
| S2 | Tabaco `1 2 3 0 5 0 0` · Alcohol `1 2 3 0 5 0 0` | Tabaco **10 Moderado** · Alcohol **10 Bajo** (mismas respuestas, distinto corte) | Moderado |
| S3 | Alcohol `1 3 3 0 5 0 0` · Cannabis `1 0 0 0 0 3 0` · Cocaína `1 4 0 0 0 0 0` | Alcohol 11 Moderado · Cannabis 3 Bajo (límite) · Cocaína 4 Moderado | Moderado |
| S4 | Alcohol `1 6 6 6 8 0 0` · Inhalantes `1 6 6 7 8 0 0` · Sedantes/Hipnóticos `1 0 0 0 0 0 0` | Alcohol 26 Moderado (límite) · Inhalantes 27 Alto · Sedantes/Hipnóticos 0 Bajo (usó alguna vez, nada reciente) | Alto |
| S5 | Alcohol `1 6 6 7 8 0 0` · Anfetaminas/Estimulantes `1 6 6 7 8 6 6` | Alcohol 27 Alto (límite) · Anfetaminas/Estimulantes 39 Alto (máximo) | Alto |

En todos los casos ASSIST-A: `total_score = null` y sin alerta crítica.

### Casos de error y de API

| # | Envío | Esperado |
| --- | --- | --- |
| E1 | GAD-7 con solo 6 respuestas | `400`, no se guarda |
| E2 | GAD-7 con un valor 4 | `400` |
| E3 | CRIES-8 con un valor 2 (no existe en la escala 0/1/3/5) | `400` |
| E4 | CRIES-8 sin `traumaticEvent` | `400` |
| E5 | ASQ-A con un valor 2 | `400` |
| E6 | ASSIST-A con Tabaco `P1 = 0` y `P2 = 2` | `400` (decisión 3) |
| E7 | ASSIST-A con Alcohol `P1 = 1` y sin P3 | `400` |
| E8 | ASSIST-A con P2 = 1 (no es opción de P2) | `400` |
| E9 | ASSIST-A sin la sustancia Inhalantes | `400` |
| E10 | `instrumentCode` inexistente | `400` |
| E11 | Alumno dado de baja (`alumno.baja`) | `400` |
| E12 | `appointmentId` de una cita ajena (`psicologo2` manda una cita de `psicologo`; las citas demo son todas de `psicologo`) | `400` "La cita indicada no es válida." · control E12b: su dueño sí la puede vincular (`201`) |
| E13 | Mismo envío dos veces con el mismo `requestId` | 1.º `201`, 2.º `200` con el mismo `id`; una sola fila |
| E14 | `GET /api/assessments/{id}` de una aplicación de `psicologo` hecho por `psicologo2` | `404` |
| E15 | `alumno` y `admin` en cualquier endpoint | `403` |
| E16 | Sin sesión | `401` |
| E17 | `psicologo` con ficha `is_active = false` (se revierte al terminar) | `404` |
| E18 | `GET /api/instruments/XYZ/items` | `404` |

Casos extra del script: **K1** (catálogo: 5 instrumentos en orden, ítems 7/9/8/5/7 + 7 sustancias, críticos PHQ9A·9 y ASQA·5), **J1–J5** (lo guardado en `raw_answers` y `computed_scores` tiene la forma de la sección 5.6, uno por instrumento) y **R1** (`recent`: máximo 20, la más nueva primero).

## Aceptación

- Los 5 instrumentos aparecen en el catálogo con el texto y las opciones del plan, sin cambios.
- Todos los casos de la tabla dan exactamente el puntaje, el nivel y la alerta esperados.
- Las alertas críticas de PHQ-9A ítem 9 y ASQ-A pregunta 5 aparecen siempre, aun con puntaje bajo.
- Un envío doble guarda una sola aplicación.
- Ningún mensaje devuelve texto crudo de excepciones .NET. Sin SQL crudo en el backend.

## Decisiones abiertas

Entre paréntesis, la opción recomendada que esta propuesta ya usa.

1. **`student_assessments` en esta fase.** La lista de la Fase 3 en la sección 8 solo nombra `clinical_instruments`, `instrument_items` y `assist_substances`, pero "aplicar" tiene que guardar el resultado. (Crear también `student_assessments`, tal como está en la sección 5.6. `student_classifications` y `patient_follow_ups` quedan para las fases 4 y 5.)
2. **Etiquetas de nivel.** El plan se contradice: 5.6 dice `risk_level varchar(20)` con valores `'Minimo'`, `'Moderado'`…, pero 6.x guarda textos como "Depresión moderadamente grave" (29 caracteres) y "Alto riesgo de Estrés Postraumático" (35), y la sección 6.6 (Fase 4) compara contra esos textos de 6.x. (Guardar exactamente las etiquetas de la sección 6 y ampliar la columna a `varchar(60)`.)
3. **ASSIST-A con P1 = No y otras respuestas.** El plan dice que "no se aplican" P2–P7. (Rechazar con `400` si vienen, en vez de ignorarlas sin avisar.)
4. **Nivel general de ASSIST-A.** El código de 6.5 ordena "Sin uso reportado" igual que "Bajo" y, si todo es "Sin uso", devuelve el de la primera sustancia. (Orden: Alto > Moderado > Bajo > Sin uso reportado; si ninguna se usó, "Sin uso reportado".)
5. **Pregunta funcional de GAD-7.** El plan la menciona pero no dice si es obligatoria ni dónde se guarda. (Opcional, no suma, se guarda en `raw_answers` como `"functional"`; no es fila de `instrument_items` para que no entre en la suma.)
6. **Doble envío.** La regla del repo exige idempotencia y el plan no dice cómo. (Columna `request_id` con índice único por psicólogo; repetir devuelve la misma aplicación.)
7. **Alumnos evaluables.** (Solo `Active`, como en citas.) **No** se filtra por edad aunque PHQ-9A y ASSIST-A sean para adolescentes: la población se muestra como dato informativo y la decisión clínica es del psicólogo.
8. **Texto de los ítems de ASSIST-A.** El plan solo trae una descripción corta de P1–P7, no el texto oficial completo de cada pregunta. (Usar esa descripción y las etiquetas de opciones tal cual, incluso las cortas "Sí últimos 3 meses" y "Sí antes". Si el departamento entrega la redacción oficial, se cambia en el seed.) **Nota:** en el ASSIST original la P5 no se aplica a Tabaco; el plan no hace esa excepción, así que **se sigue el plan** (P5 también para Tabaco). Conviene confirmarlo con el departamento (sección 11).
9. **Evento traumático en CRIES-8.** El plan lo nombra "campo adicional". (Obligatorio, porque las preguntas se refieren a "lo ocurrido".)
10. **Identificador en la ruta de ítems.** El plan dice `/api/instruments/{id}/items`. (Usar el `code` — `GAD7` — porque los uuid cambian entre bases y el código es estable y legible.)
11. **Consultar resultados después.** La Fase 3 no define cómo volver a ver un resultado; el expediente es de la Fase 5. (Agregar `GET /api/assessments/{id}` y `GET /api/assessments/recent`, solo de lo propio; nada más.)
12. **Pruebas.** El repo no tiene proyecto de pruebas, y uno nuevo agregaría paquetes. (Script de humo `scripts/smoke/assessments-cases.mjs`, en Node sin dependencias, que manda cada caso de esta tabla a la API real e imprime esperado, obtenido y "OK/FALLA" por caso. Se ejecuta con `node scripts/smoke/assessments-cases.mjs`. Sus aplicaciones se marcan con `notes = 'PRUEBA AUTOMÁTICA <id de corrida>'` y al final borra **solo** esas, por id y por marca, mostrando el conteo antes y después. Incluye `401` sin sesión y `403` con `alumno` y `admin` en los 5 endpoints.)

### Observación para la Fase 4 (no se decide ahora)

En la sección 6.6, el código asigna `C` a niveles graves y `B` a moderados, pero la tabla "Mapa de grupos" dice `D` = grave y `C` = moderado. No afecta a esta fase.
