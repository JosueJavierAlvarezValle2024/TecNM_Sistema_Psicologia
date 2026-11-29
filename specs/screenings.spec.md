# Tamizajes: importación de respuestas desde CSV

Contrato compartido entre backend y frontend. Specs locales: [backend](../backend/Modules/Screenings/specs/screenings.spec.md) y [frontend](../frontend/src/modules/screenings/specs/screenings.spec.md). Aplican sin excepción [auth.spec.md](./auth.spec.md), [psychologists.spec.md](./psychologists.spec.md) e [instruments.spec.md](./instruments.spec.md) (catálogo, validaciones, scoring y alertas críticas).

> Estado: **aprobada** con cambios en las decisiones 2 y 10 y en la regla de alertas críticas. Las demás decisiones, con la opción recomendada. Base de datos, backend y frontend **implementados y verificados** (`scripts/smoke/screenings-cases.mjs`: 65 OK; Fase 3: 61 OK). Formato de títulos legible y ASSIST-A por secciones desde el 26/nov/2026. Formato **sin prefijos**, secciones neutras e introducción provisional desde el 27/nov/2026. Columnas sin reconocer en PHQ-9A o ASQ-A: error que bloquea (65 OK).

## Contexto

Los alumnos contestan **fuera del sistema**, en un Google Form con sus datos de identificación y los 5 instrumentos. El psicólogo exporta las respuestas como CSV y las importa. El sistema empareja o crea al alumno, calcula los resultados con el mismo `ScoringService` de la Fase 3 y los guarda. Después el psicólogo consulta la lista de alumnos con su tamizaje más reciente y el historial de cada uno.

La importación es **continua**: el formulario sigue recibiendo respuestas y el psicólogo vuelve a importar el archivo completo cada cierto tiempo. Cada importación agrega solo lo nuevo y nunca modifica lo anterior.

Las pantallas de la Fase 3 donde el psicólogo aplica un instrumento en consulta **no cambian**.

Lenguaje: el sistema habla de **tamizaje** y **nivel de riesgo**. Ningún texto dice "diagnóstico". Cada pantalla de resultados muestra: "Resultados de tamizaje. No constituyen un diagnóstico."

## Alcance

- Plantilla CSV y guía para armar el Google Form.
- Vista previa (filas nuevas válidas, ya importadas, con error y su motivo) sin guardar nada.
- Confirmación de la importación y resumen con las alertas críticas primero.
- Historial de importaciones.
- Lista de alumnos tamizados con búsqueda, filtros, orden y paginación, y detalle con el historial del alumno.
- Servicio de importación que recibe **filas** sin importar su origen (hoy CSV).
- Fuera de alcance: sincronización con Google Sheets o la API de Google (solo se deja el diseño listo), editar o borrar importaciones, clasificación A/B/C/D (Fase 4) y expediente (Fase 5).

## Formato del CSV

Es el export de Google Forms ("Descargar respuestas (.csv)"): UTF-8, separado por comas, la primera fila son los encabezados y cada fila siguiente es una respuesta. Cada celda de pregunta trae **el texto de la opción elegida**, no su valor.

### Cómo se emparejan columnas y preguntas (decisión 1)

**Formato actual, sin prefijos (desde el 27/nov/2026).** Para que el alumno no se sienta evaluado, el título de cada pregunta del formulario es **solo el texto de la pregunta**, sin el nombre del instrumento ni número. En ASSIST-A, el texto se repite en las 7 sustancias, así que el título lleva **la sustancia antes del texto**:

| Título en el formulario | Pregunta |
| --- | --- |
| `Sentirse nervioso(a), ansioso(a) o con los nervios de punta` | GAD-7 · 1 |
| `¿Qué tan difícil ha sido realizar tus actividades?` | GAD-7 · Pregunta funcional (opcional, no suma) |
| `Pensamientos de que sería mejor estar muerto/a o de hacerte daño` | PHQ-9A · 9 |
| `Describe el evento traumático` | CRIES-8 · Evento (texto libre) |
| `Tabaco · Uso alguna vez en la vida` | ASSIST-A · Tabaco · 1 |
| `Alcohol · Deseo intenso o urgencia de consumo (últimos 3 meses)` | ASSIST-A · Alcohol · 3 |

El importador reconoce cada columna en este orden:
1. **Por prefijo**, si el título trae uno de los formatos anteriores (ver abajo). Si además el texto no coincide con el catálogo, avisa, como antes.
2. **Por texto:** el título completo, normalizado, es igual al texto de **una sola** pregunta del catálogo (en ASSIST-A, `Sustancia · Texto`). No importa el orden de las columnas. No genera aviso.
3. **Por posición, con aviso:** si el título no coincide con ninguna pregunta (por ejemplo, alguien editó el texto en Google Forms) o coincide con varias (por ejemplo, una pregunta de ASSIST-A sin sustancia), el sistema lo deduce por su lugar, solo si no hay duda:
   - Se toman las columnas no reconocidas que están juntas, y las columnas reconocidas inmediatamente antes y después (o el final del archivo).
   - Entre esas dos columnas, en el orden del formulario, deben faltar **exactamente** tantas preguntas como columnas no reconocidas haya, y ninguna de ellas puede estar ya en otra columna.
   - Cada pregunta deducida debe ser **del mismo bloque** (instrumento) que la columna reconocida de antes o la de después. Así nunca se deduce un instrumento entero por posición.
   - Si se cumple, la columna se usa y se avisa: «La columna «…» no coincide con ninguna pregunta del catálogo; se reconoció por su posición como PHQ-9A · 9. Revisa que sea la pregunta correcta.»
   - Si no se cumple, la columna se ignora (aviso de columnas ignoradas). Su instrumento queda incompleto, así que no se procesa en todo el archivo (aviso).

El orden del formulario es el de la plantilla: GAD-7 1–7 y pregunta funcional; PHQ-9A 1–9; CRIES-8 evento y 1–8; ASQ-A 1–5; ASSIST-A por sustancia (Tabaco, Alcohol, …) y, en cada una, P1–P7.

**Formatos anteriores (se siguen aceptando)**, para los CSV exportados de formularios anteriores. Un mismo archivo puede mezclar formatos.
- Con prefijo legible (26/nov/2026): `GAD-7 · 1. Texto`, `GAD-7 · Pregunta funcional. Texto`, `CRIES-8 · Evento. Texto`, `ASSIST-A · Tabaco · 2. Texto`. El separador es `·` (también `•` o `|`), y el guion y los espacios del nombre del instrumento son opcionales (`PHQ-9A`, `PHQ 9A` o `PHQ9A`).
- Con código técnico (primer formulario): `GAD7-1.`, `GAD7-F.`, `CRIES8-E.` y la cuadrícula de ASSIST-A `ASSISTA-P2. Texto [Sustancia]`.

Reglas comunes:
- Los mensajes de error y avisos nombran la pregunta en formato legible para el psicólogo: "GAD-7 · 3", "ASSIST-A · Tabaco · 2". Esos nombres solo se ven en el sistema, nunca en el formulario.
- La comparación de textos es **normalizada**: sin acentos, sin distinguir mayúsculas y solo con letras y números (espacios, signos y guiones no cuentan). En los formatos con prefijo, si el texto no coincide, la vista previa muestra un **aviso** con la columna y el texto del catálogo, y el archivo **no se rechaza** (decisión 2): el prefijo manda.
- En ASSIST-A, la sustancia (del título, del prefijo o entre corchetes) debe ser una de las 7 del catálogo (misma normalización).
- Columnas desconocidas (por ejemplo "Puntuación", que agrega Google en modo cuestionario) se ignoran y se listan como aviso.
- Si falta una columna de un instrumento, ese instrumento se considera **no incluido en el formulario** para todo el archivo, y se avisa. Si falta una columna de identificación obligatoria, se rechaza el archivo.
- Una pregunta en dos columnas rechaza el archivo.

**Columnas sin reconocer en PHQ-9A o ASQ-A: error que bloquea (27/nov/2026).** Estos dos instrumentos tienen alertas críticas (PHQ-9A ítem 9 y ASQ-A pregunta 5), así que con ellos no basta un aviso. La vista previa se muestra (con "Revisar de inmediato" arriba, como siempre), pero trae **errores que bloquean** (`blockingErrors`), y **no se puede confirmar** hasta corregir el archivo. Hay error que bloquea cuando:
1. una columna de PHQ-9A o ASQ-A **se reconoció por posición** (su texto no coincide con el catálogo). La columna sí se lee, para que una alerta crítica no se pierda en la vista previa, pero hay que corregir el título y volver a revisar;
2. a PHQ-9A o ASQ-A **le faltan columnas** (por ejemplo, porque una columna sin reconocer se ignoró o porque se borró);
3. un grupo de columnas sin reconocer ocupa el lugar de preguntas de PHQ-9A o ASQ-A, aunque no se haya reconocido ninguna columna de ese instrumento (por ejemplo, si se editaron todos sus títulos).

Si PHQ-9A o ASQ-A no están en el archivo y ninguna columna sin reconocer ocupa su lugar, es solo un aviso ("no está en el archivo; no se importará"), como con los demás instrumentos. En GAD-7, CRIES-8 y ASSIST-A, las columnas sin reconocer siguen siendo **avisos** y no bloquean.

### Columnas de identificación (decisiones 3 a 6)

| Encabezado | Obligatoria | Uso |
| --- | --- | --- |
| `Marca temporal` | sí | Fecha y hora de la respuesta. Google la exporta como `24/11/2026 18:27:05` (formato de México) en la zona de la hoja; se interpreta en `America/Monterrey` (decisión 4). También se acepta ISO 8601. |
| `Dirección de correo electrónico` | sí, si hay que crear al alumno | Correo institucional (Google lo agrega con "Recopilar direcciones de correo"). |
| `Matrícula` | sí | Clave para emparejar al alumno (se recorta y pasa a mayúsculas). |
| `Nombre(s)` | sí | |
| `Apellido paterno` | sí | |
| `Apellido materno` | no | |
| `Carrera` | sí | Debe coincidir con una carrera del catálogo `programs`, por nombre o clave (decisión 5). |
| `Semestre` | sí | Número del 1 al 15. Se guarda **con la respuesta**, no en el alumno (decisión 6). |
| `Año de ingreso` | solo para crear al alumno | Año de 4 dígitos; `students.admission_year` es obligatorio. |

Los encabezados de identificación se comparan normalizados (sin acentos y sin distinguir mayúsculas), así que `Matricula` también sirve.

### Respuestas: del texto de la opción al valor

- Se busca la etiqueta en `response_options` del ítem con la misma normalización. Por ejemplo, `Más de la mitad de los días` vale 2, y `Si` y `Sí` valen 1.
- Una etiqueta que no está en el catálogo es un **error del instrumento** en esa fila, con la columna y el texto recibido.
- El valor numérico nunca viene del CSV, solo la etiqueta. Puntajes, niveles y alertas los calcula **solo** el backend con `ScoringService`.

### Qué instrumentos se aplicaron en cada fila

- **Todas** las celdas del instrumento vacías: el alumno no lo respondió y no se crea esa aplicación. No es error.
- **Todas** las preguntas obligatorias contestadas: se valida y se calcula con las mismas reglas de la Fase 3.
- **Parcial** (unas sí, otras no): **error del instrumento**, sin calcular.
- CRIES-8: si hay respuestas, `CRIES8-E` es obligatoria (regla de la Fase 3).
- GAD-7: `GAD7-F` es opcional.
- **ASSIST-A con P1 = No** (decisión 7): el formulario actual salta a la siguiente sustancia, así que P2–P7 llegan vacías. Con el formulario anterior (cuadrícula), el alumno podía ver P2–P7 de sustancias que nunca usó. Ambos casos se aceptan así:
  - Con P1 = No, se aceptan P2–P7 vacías o con la opción de valor 0 ("Nunca" o "No") y se descartan. Cualquier otra respuesta es incoherente y es error.
  - Con P1 = Sí, P2–P7 son obligatorias.
  - La API manual de la Fase 3 no cambia: ahí P2–P7 siguen prohibidas con P1 = No.

### Alertas críticas en el CSV (nunca se omiten)

**Regla general:** cualquier fila que traiga una respuesta crítica de riesgo (PHQ9A-9 distinto de "Nunca"; ASQA-5 = "Sí") aparece **arriba de todo** en la vista previa y en el resumen como "**Revisar de inmediato**", con la fila, la matrícula y el nombre tal como vienen en el archivo. Esto vale **aunque la fila se rechace por cualquier motivo**: alumno no vigente, carrera desconocida, matrícula de otro alumno, fecha inválida, datos faltantes o instrumento con error. Se detecta leyendo solo la celda del ítem crítico. Si esa celda trae un texto que no se reconoce, también se lista ("respuesta crítica ilegible"), por precaución. Las filas **ya importadas** no se repiten en esta lista, porque su alerta ya está guardada y visible en la lista de tamizajes.


- Si un instrumento es válido, la alerta la calcula `ScoringService` como en la Fase 3.
- Caso particular: si un **instrumento con error** trae, aun así, una respuesta de riesgo legible en su ítem crítico (PHQ9A-9 distinto de "Nunca"; ASQA-5 = "Sí"), ese instrumento no se puede calcular ni guardar. Pero la fila aparece **arriba de todo** en la vista previa y en el resumen como "**Alerta crítica en una respuesta con error: revisar de inmediato**", con el alumno, la pregunta y la respuesta (decisión 8).

### Plantilla CSV

Se entrega en `docs/templates/tamizaje-plantilla.csv`. Solo trae los encabezados y **una fila de ejemplo con datos ficticios**, nunca datos reales. Encabezados en este orden (abreviados aquí; en el archivo van con el texto completo del catálogo):

```
Marca temporal,Dirección de correo electrónico,Matrícula,Nombre(s),Apellido paterno,Apellido materno,Carrera,Semestre,Año de ingreso,
Sentirse nervioso(a), ansioso(a) o con los nervios de punta, … (7 de GAD-7),¿Qué tan difícil ha sido realizar tus actividades?,
Poco interés o placer en hacer las cosas, … ,Pensamientos de que sería mejor estar muerto/a o de hacerte daño,
Describe el evento traumático,Pensé en lo ocurrido aunque no quisiera, … (8 de CRIES-8),
En las últimas semanas, ¿has deseado estar muerto(a) o no despertar?, … (5 de ASQ-A),
Tabaco · Uso alguna vez en la vida, … ,Tabaco · Intento fallido de reducir o suspender, … ,Sedantes/Hipnóticos · Intento fallido de reducir o suspender
```

En total son 9 columnas de identificación, 8 de GAD-7, 9 de PHQ-9A, 9 de CRIES-8, 5 de ASQ-A y 49 de ASSIST-A (7 preguntas × 7 sustancias, agrupadas por sustancia): **89 columnas**. Los encabezados que contienen comas van entre comillas, como hace Google.

`GET /api/screening-imports/template` genera esta plantilla desde el catálogo, así nunca queda desfasada. El archivo de `docs/templates/` es una copia de referencia. El formulario no se arma a mano: lo crea el script de Google Apps Script `scripts/google-form/crear-formulario-tamizaje.gs`, con los textos exactos del catálogo. `scripts/google-form/README.md` explica cómo ejecutarlo. El script deja:
- Una introducción (texto **provisional**, pendiente de validación del departamento): que el formulario es del Departamento de Psicología, quién lee las respuestas y que, si las respuestas indican que el alumno puede necesitar apoyo, el departamento se pondrá en contacto. Mientras no se valide, el formulario muestra una nota visible de "texto provisional".
- Cada pregunta con el texto exacto del catálogo, sin nombre de instrumento ni número (en ASSIST-A, con la sustancia antes del texto).
- Secciones con títulos neutros, sin nombres de instrumentos ("Parte 1 de 5 · Cómo te has sentido últimamente"). Cada sección conserva la instrucción del periodo del instrumento ("Periodo: Últimas 2 semanas").
- Preguntas obligatorias por sección.
- ASSIST-A con dos secciones por sustancia: P1, y P2–P7 (obligatorias). En P1, "No" salta a la siguiente sustancia (la última envía el formulario) y "Sí" sigue a sus P2–P7.
- "Recopilar correos" activado.
- **No** permitir editar respuestas (decisión 9).
- La hoja con configuración regional México y zona horaria Ciudad de México (misma hora que Monclova).

## Carreras

Catálogo `programs`: las 6 carreras del campus. El campus **no** tiene Ingeniería en Sistemas Computacionales (ISC): la migración 006 pasó a sus 3 alumnos del seed a Ingeniería Informática y borró la fila (ver `specs/student-number.spec.md`).

| Clave | Nombre |
| --- | --- |
| `IGE` | Ingeniería en Gestión Empresarial |
| `IINF` | Ingeniería Informática |
| `IER` | Ingeniería en Energías Renovables |
| `IIND` | Ingeniería Industrial |
| `IMEC` | Ingeniería Mecánica |
| `IELC` | Ingeniería Electrónica |

En el CSV, la carrera se empareja por nombre o por clave, sin acentos ni mayúsculas, y sin importar los espacios. "Ingenieria Informatica" e "IINF" también sirven.

## Alumnos

- **Emparejar por matrícula.** Si existe, la respuesta se asigna a ese alumno. **Nunca** se modifican sus datos (nombre, carrera, correo) desde el CSV.
- **Nombre distinto:** si la matrícula existe pero el nombre no coincide, la fila es **error**. La comparación ignora acentos, mayúsculas y espacios: se comparan Nombre(s) y Apellido paterno, y también Apellido materno si viene en el archivo. Mensaje: "La matrícula M… pertenece a otro alumno." Así se evita asignar respuestas a la persona equivocada por una matrícula mal escrita (decisión 10).
- **Alumno no vigente** (`status` distinto de `Active`): la fila es error, como en la Fase 3 (decisión 11).
- **Alumno nuevo** (la matrícula no existe), decisión 12:
  - Se crea `people` (nombre, apellidos, correo institucional) y `students`: matrícula, carrera del catálogo, año de ingreso, `status = 'Active'`, `is_enrolled = true`.
  - **No** se crea cuenta de usuario.
  - Faltan correo, año de ingreso o carrera válida → error de la fila.
  - El correo ya pertenece a otra persona → error de la fila.
  - En la vista previa estas filas dicen "Alumno nuevo: se registrará".
  - Las tablas `people` y `students` **no cambian**. Que el alumno lo creó una importación queda en `screening_submissions.student_created`.
- **Semestre:** no existe en `students` y cambia cada periodo, así que se guarda en cada respuesta.

## Duplicados e importaciones incrementales

- La clave de una respuesta es **matrícula + marca temporal**, guardada como `(student_id, submitted_at)` con índice único global. Se aplica a cualquier psicólogo que importe.
- Siempre se sube el **archivo completo**. Las filas cuya clave ya existe se marcan "Ya importada" y no se tocan. Solo se guardan las nuevas.
- La misma clave repetida dentro del archivo: la segunda fila es error ("Fila duplicada en el archivo"). Al reimportar ese archivo, esa segunda fila sale "Ya importada", porque su clave ya está guardada (se importó la primera).
- Una fila que se borró del formulario después de importarla **sigue** en el sistema: nunca se borra nada por reimportar.
- Una fila con error **no se guarda**. Cuando se corrige (en una copia del CSV) y se reimporta, entra como nueva porque su clave no existía.
- **Varias respuestas del mismo alumno** (distinta marca temporal) son respuestas distintas, cada una con sus aplicaciones y su fecha. La lista muestra la más reciente y el detalle conserva todo el historial.

## Modelo

Dos tablas nuevas y tres columnas nuevas en `student_assessments`. Las tablas de identidad no cambian.

```sql
CREATE TABLE screening_imports (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    psychologist_id uuid NOT NULL,          -- quién importó
    source varchar(20) NOT NULL,            -- 'Csv' (futuro: 'GoogleSheets')
    file_name varchar(260),
    file_sha256 char(64),
    total_rows integer NOT NULL,
    new_rows integer NOT NULL,
    duplicate_rows integer NOT NULL,
    error_rows integer NOT NULL,
    created_students integer NOT NULL,
    assessments_created integer NOT NULL,
    critical_count integer NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by varchar(254) NOT NULL,
    CONSTRAINT pk_screening_imports PRIMARY KEY (id),
    CONSTRAINT ck_screening_imports_source CHECK (source IN ('Csv', 'GoogleSheets')),
    CONSTRAINT fk_screening_imports_psychologists FOREIGN KEY (psychologist_id) REFERENCES psychologists(person_id) ON DELETE RESTRICT
);

CREATE TABLE screening_submissions (       -- una por fila importada = una respuesta del formulario
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    import_id uuid NOT NULL,
    student_id uuid NOT NULL,
    submitted_at timestamptz NOT NULL,      -- marca temporal del formulario
    semester smallint,
    source_row integer NOT NULL,            -- número de fila en el archivo (para soporte)
    student_created boolean NOT NULL DEFAULT false,
    CONSTRAINT pk_screening_submissions PRIMARY KEY (id),
    CONSTRAINT uq_screening_submissions_key UNIQUE (student_id, submitted_at),
    CONSTRAINT ck_screening_submissions_semester CHECK (semester IS NULL OR semester BETWEEN 1 AND 15),
    CONSTRAINT fk_screening_submissions_imports FOREIGN KEY (import_id) REFERENCES screening_imports(id) ON DELETE RESTRICT,
    CONSTRAINT fk_screening_submissions_students FOREIGN KEY (student_id) REFERENCES students(person_id) ON DELETE RESTRICT
);
CREATE INDEX ix_screening_submissions_import ON screening_submissions (import_id);
CREATE INDEX ix_screening_submissions_submitted ON screening_submissions (submitted_at);

ALTER TABLE student_assessments
    ADD COLUMN source varchar(20) NOT NULL DEFAULT 'Manual',   -- las filas de la Fase 3 quedan 'Manual'
    ADD COLUMN submission_id uuid,
    ADD CONSTRAINT ck_student_assessments_source CHECK (source IN ('Manual', 'Import')),
    ADD CONSTRAINT ck_student_assessments_submission CHECK ((source = 'Import') = (submission_id IS NOT NULL)),
    ADD CONSTRAINT fk_student_assessments_submissions FOREIGN KEY (submission_id) REFERENCES screening_submissions(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX uq_student_assessments_submission_instrument
    ON student_assessments (submission_id, instrument_id) WHERE submission_id IS NOT NULL;
```

En las aplicaciones importadas:
- `psychologist_id` es **el psicólogo que importó**, y `created_by` su correo.
- `applied_at` es la marca temporal del formulario, no la hora de importar, para que el historial quede en orden real.
- `request_id` es un uuid nuevo (la idempotencia la da `uq_screening_submissions_key`).
- `appointment_id = null`.
- `raw_answers`, `computed_scores`, `risk_level`, `critical_flag` y `critical_details` tienen la misma forma que en la Fase 3.

**No se guarda el archivo** ni las filas con error (decisión 13). Solo se guarda lo importado y los contadores.

## Servicio independiente del origen

```
CSV (archivo) ──► CsvSubmissionReader ──┐
                                        ├──► ScreeningImportService.Preview / Import (IReadOnlyList<SubmissionRow>)
(futuro) Google Sheets ──► SheetsReader ┘        └─► mismas validaciones de la Fase 3 + ScoringService
```

`SubmissionRow { rowNumber, cells: IReadOnlyDictionary<string encabezado, string valor> }`. El servicio no sabe de dónde vino la fila. El lector de CSV solo convierte el archivo en encabezados y filas (RFC 4180: comillas, comas y saltos de línea dentro de comillas, BOM UTF-8). Un lector futuro de Google Sheets entregaría las mismas filas, con `source = 'GoogleSheets'`.

## API

Todo bajo `[Authorize(Roles = "Psychologist")]` con ficha vigente (`404` si no hay). DTOs sin entidades EF. Mensajes en es-MX.

### `GET /api/screening-imports/template`
Descarga la plantilla CSV generada desde el catálogo (`text/csv; charset=utf-8`, con BOM para que Excel respete los acentos).

### `POST /api/screening-imports/preview` (multipart, campo `file`)
Lee, valida y calcula **sin guardar nada**. `200` con `ImportPreview`:
```
{
  fileName, fileSha256, totalRows, newRows, duplicateRows, errorRows, newStudents,
  fileWarnings: [string],                         // columnas ignoradas, instrumentos no incluidos
  blockingErrors: [string],                       // columnas sin reconocer en PHQ-9A o ASQ-A: impiden confirmar
  criticalAlerts: [ { row, studentNumber, studentName, instrumentCode, details, inErrorRow } ],   // primero
  rows: [ {
    row, status: "New" | "Duplicate" | "Error",
    studentNumber, studentName, studentIsNew, submittedAt, semester,
    instruments: [ { code, status: "Valid" | "NotAnswered" | "Error", totalScore, riskLevel, criticalFlag, error } ],
    errors: [string]                              // de la fila (identidad, fecha, duplicado)
  } ]
}
```
`400` si el archivo se rechaza completo: tipo o tamaño, columnas de identificación obligatorias faltantes, columna repetida, archivo vacío o con más filas que el límite. El mensaje indica la causa y la columna.

### `POST /api/screening-imports` (multipart, campo `file`)
Confirma la importación. **Se vuelve a enviar el mismo archivo** y el servidor repite toda la validación, así no se guarda nada en el servidor entre la vista previa y la confirmación (decisión 14). Guarda en **una transacción**: la importación, las respuestas nuevas, los alumnos nuevos y sus aplicaciones. `201` con `ImportSummary`, que es igual a la vista previa más `importId` e `importedAt`, con `criticalAlerts` primero. Las filas `Error` y `Duplicate` se informan pero no se guardan.
- Si el archivo tiene errores que bloquean (`blockingErrors`), `400` con el primero de ellos y no se guarda nada.
- Si otra importación guardó las mismas claves mientras tanto, esas filas pasan a `Duplicate`. Si choca una restricción única, `409` "Otra importación se guardó al mismo tiempo. Vuelve a intentarlo." y no se guarda nada. Repetir es seguro.
- Si no hay filas nuevas válidas: `200` con el resumen y `importId = null`. No se registra una importación vacía.

### `GET /api/screening-imports?page=&limit=`
Historial de importaciones (más reciente primero): fecha, psicólogo, archivo y contadores.

### `GET /api/screenings/students`
Lista de alumnos con al menos una respuesta importada. Una fila por alumno con su **respuesta más reciente**. Parámetros:

| Parámetro | Valores | Efecto |
| --- | --- | --- |
| `q` | 2–64 caracteres | Busca por matrícula o nombre (sin acentos, igual que el buscador de citas). |
| `critical` | `true` | Solo alumnos con alerta crítica en su respuesta más reciente **o en cualquier anterior** (decisión 15). |
| `instrument` | `GAD7` … `ASSISTA` | Solo alumnos cuya respuesta más reciente incluye ese instrumento. |
| `level` | etiqueta de nivel | Con `instrument`: solo ese nivel de riesgo (por ejemplo `Grave`). |
| `from`, `to` | `yyyy-MM-dd` | Fecha de la respuesta más reciente (zona de la clínica). |
| `lastImport` | `true` | Solo alumnos con respuestas agregadas en **mi última importación** (decisión 16). |
| `sort` | `recent` (por defecto) · `name` · `critical` | Más reciente primero · por nombre · alertas primero y luego más reciente. |
| `page`, `limit` | `page ≥ 1`, `limit` 10–50 (por defecto 20) | Paginación del servidor, con la convención `page`/`limit` de la plantilla. |

`200` con `{ items, page, limit, total }`. Cada elemento trae: `studentId`, `studentNumber`, `name`, `programName`, `semester` (de la respuesta más reciente), `lastSubmittedAt`, `submissionsCount`, `latestCritical`, `historyCritical` y `instruments` (por instrumento de la respuesta más reciente: `code`, `riskLevel`, `totalScore`, `criticalFlag`, `assessmentId`).

### Regla de matrícula en la importación

Vista previa y confirmación usan `StudentNumbers` (`backend/Core/Rules/StudentNumbers.cs`, spec `student-number.spec.md`):

- La matrícula se normaliza (sin espacios alrededor, en mayúsculas) antes de validar, buscar y detectar duplicados.
- Si no es una letra seguida de 8 o 9 dígitos, la fila es Error con el mensaje «Matrícula inválida: «…». Debe ser una letra (la de la carrera) seguida de 8 o 9 dígitos, por ejemplo I21500123.».
- Su alerta crítica sigue en "Revisar de inmediato".
- Ningún alumno se crea con una matrícula inválida.

### `GET /api/screenings/summary` (Fase 5)

Contadores del panel: `{ totalStudents, criticalStudents, groups: { A, B, C, D, none } }`.

- Usa la misma población y el mismo `ClassifyAsync` que la lista. Por eso cada cifra es igual al `total` de `GET /api/screenings/students` con `critical=true` o `group=X`.
- `criticalStudents` cuenta solo las alertas de tamizajes importados (`history_critical`), igual que el filtro "Con alertas".

Detalle en [patient-records.spec.md](patient-records.spec.md).

### `GET /api/screenings/students/{studentId}`
Datos del alumno (nombre, matrícula, carrera, correo institucional) y **todas** sus respuestas, de la más reciente a la más vieja. Cada respuesta trae su fecha, semestre, importación y aplicaciones con nivel, puntaje y alerta. Además lista las aplicaciones manuales de la Fase 3 que el psicólogo tiene permiso de ver, marcadas como "Aplicado en consulta". `404` si el alumno no existe o no tiene tamizajes visibles.

### Cambios en la API de la Fase 3
- `GET /api/assessments/recent` ("Aplicaciones recientes" del catálogo) lista **solo las aplicaciones manuales**, para que las importaciones no la llenen. Las importadas tienen su propia lista en Tamizajes.
- `POST /api/assessments/apply` guarda `source = 'Manual'`. Fuera de eso, no cambia nada.

### Ver una aplicación importada
Se reutiliza `GET /api/assessments/{id}` y la pantalla de resultado de la Fase 3. Cambia solo la regla de acceso para las importadas (decisión 17): las **importadas** las ve cualquier psicólogo con ficha vigente, y las **manuales** siguen siendo solo de quien las aplicó. La respuesta agrega `source` y, si es importada, `submittedAt`, `semester` e `importedBy`.

### Límites y seguridad (decisión 18)
- Archivo de **hasta 5 MB** y **5 000 filas**. Extensión `.csv`, contenido de texto UTF-8 (se acepta BOM). Separador `,`; también `;` si el archivo se volvió a guardar en Excel, detectado por los encabezados.
- `[RequestSizeLimit]` en los dos endpoints que reciben archivos. El límite se revisa antes de leer.
- No se escribe en logs el contenido de las filas.
- Datos reales **nunca** en el repo: `.gitignore` ignora `*.csv` salvo `docs/templates/*.csv`. Las pruebas usan un CSV con datos ficticios generado por el script de humo en una carpeta temporal.
- Cada pantalla de resultados de tamizaje muestra: "Resultados de tamizaje. No constituyen un diagnóstico."

### Códigos
`200` / `201` éxito · `400` archivo o parámetros inválidos · `401` sin sesión · `403` rol distinto de `Psychologist` · `404` sin ficha vigente o alumno sin tamizajes visibles · `409` choque con otra importación simultánea · `413` archivo demasiado grande.

## Casos de prueba (para comprobar a mano)

Se usa un CSV ficticio con alumnos de prueba.

| # | Situación | Esperado |
| --- | --- | --- |
| I1 | Fila completa de un alumno existente, todo en nivel bajo | Vista previa `New`; al confirmar, 1 respuesta + 5 aplicaciones `source = 'Import'`, sin alerta |
| I2 | PHQ9A-9 = "Varios días", resto "Nunca" | Alerta crítica primero en la vista previa y en el resumen; nivel "Sin depresión o mínima" |
| I3 | ASQA-5 = "Sí" | Alerta crítica "Riesgo inmediato" primero |
| I4 | Mismo archivo importado dos veces | 2.ª vez: todas `Duplicate`, 0 nuevas, nada guardado |
| I5 | Archivo completo con 2 filas nuevas al final | Solo esas 2 son `New` |
| I6 | Alumno contesta dos veces (otra marca temporal) | 2 respuestas; la lista muestra la más reciente; el detalle, ambas |
| I7 | Matrícula nueva con correo, carrera y año válidos | "Alumno nuevo: se registrará"; al confirmar se crea `people` + `students`, sin cuenta |
| I8 | Matrícula nueva sin correo o con una carrera que no existe | Fila `Error` con el motivo |
| I9 | Matrícula existente con otro nombre | Fila `Error`: "La matrícula … pertenece a otro alumno." |
| I10 | Alumno con baja temporal | Fila `Error` (no vigente) |
| I11 | Etiqueta no reconocida ("A veces mucho") | Error del instrumento con columna y texto; los otros instrumentos de la fila sí se importan |
| I12 | PHQ-9A parcial con PHQ9A-9 = "Casi todos los días" | Error del instrumento **y** "Alerta crítica en una respuesta con error" arriba de todo |
| I13 | CRIES-8 sin respuestas ni evento | `NotAnswered`, sin error |
| I14 | CRIES-8 respondido sin `CRIES8-E` | Error del instrumento |
| I15 | ASSIST-A: Tabaco P1 = No y P2–P7 en "Nunca" | Se aceptan y descartan; Tabaco "Sin uso reportado" |
| I16 | ASSIST-A: Tabaco P1 = No y P2 = "Semanal" | Error del instrumento (incoherente) |
| I17 | Título de GAD-7 · 3 con el texto alterado (formato sin prefijo) | Se reconoce por posición, con aviso que nombra "GAD-7 · 3"; el archivo **sí** se procesa |
| I18 | Falta la columna `Matrícula` | `400` |
| I19 | Archivo de 6 MB o con 5 001 filas | `413` / `400` |
| I20 | Misma clave dos veces dentro del archivo | La 2.ª fila es `Error` (duplicada en el archivo) |
| I21 | `alumno` y `admin` en cualquier endpoint | `403`; sin sesión, `401` |
| I22 | Lista: `critical=true`, `instrument=PHQ9A&level=…`, `from/to`, `lastImport=true`, `q`, `sort`, `page` | Cada filtro devuelve solo lo que corresponde; `total` y páginas correctos |
| I23 | Aplicación manual de la Fase 3 de otro psicólogo | Sigue dando `404` (no cambia) |
| I25 | Fila rechazada (carrera desconocida o alumno de baja) con PHQ9A-9 = "Más de la mitad de los días" | Aparece arriba en "Revisar de inmediato" aunque la fila sea `Error` |
| I26 | CSV con comas, comillas dobles y saltos de línea dentro de campos, BOM y fin de línea CRLF | Se lee bien: mismos valores que la versión sencilla |
| I27 | Matrícula existente con el nombre en otras mayúsculas, sin acentos y con espacios extra ("ana sofia  LOPEZ garcia") | Empareja con el alumno; no es error |
| K3 | Formulario simulado: navegación de ASSIST-A | Sin cuadrículas; P1 "No" → siguiente sustancia (la última envía), "Sí" → su P2–P7 obligatorias |
| K4 | Formulario simulado: títulos | 80 preguntas con el texto exacto del catálogo (ASSIST-A con sustancia), ninguna con nombre de instrumento ni código |
| K5 | Formulario simulado: secciones e introducción | Ningún título, descripción ni introducción nombra un instrumento; cada sección conserva "Periodo: …" del catálogo; la introducción menciona al Departamento de Psicología, quién lee las respuestas, el contacto si se necesita apoyo y la nota de texto provisional |
| I28a | Mismas respuestas con títulos del formato anterior | Mismo resultado que con el formato nuevo, sin avisos |
| I28b | Exportación vieja (P3–P5 sin periodo, opciones "Sí antes" sin coma) | Se importa; solo avisa que el texto de P3–P5 no coincide |
| I28c | Mismas respuestas con títulos con prefijo legible ("PHQ-9A · 1.") | Mismo resultado que sin prefijos, sin avisos |
| I29a | Sin prefijos, con las columnas en otro orden (GAD-7 al revés y Alcohol antes que Tabaco) | Mismo resultado y sin avisos: se reconoce por el texto y la sustancia, no por la posición |
| I29b | Sin prefijos, con el texto de PHQ-9A · 9 editado | Se reconoce por posición, con aviso; la **alerta crítica sigue apareciendo** |
| I29c | Sin prefijos, sin la columna de GAD-7 · 2 y con el texto de GAD-7 · 3 editado | No se adivina (falta una columna y sobra otra): la columna se ignora y GAD-7 no se procesa, con avisos; los demás instrumentos sí |
| I29d | Sin prefijos, la P1 de Tabaco sin sustancia ("Uso alguna vez en la vida") | Coincide con 7 preguntas; se reconoce por posición como ASSIST-A · Tabaco · 1, con aviso |
| I30a | Sin prefijos, con el texto de ASQ-A · 5 editado | Error que bloquea con "ASQ-A · 5"; la alerta crítica sigue en la vista previa; confirmar da `400` y no se guarda nada |
| I30b | Sin la columna de PHQ-9A · 9 y con PHQ-9A · 8 editado | Error que bloquea: faltan columnas de PHQ-9A; confirmar da `400` |
| I30c | Todos los títulos de PHQ-9A editados | Error que bloquea: las columnas sin reconocer ocupan el lugar de PHQ-9A |
| I30d | Columnas sin reconocer solo en GAD-7 o ASSIST-A (I17, I29c, I29d) | Sin errores que bloquean: solo avisos |
| I24 | Lo hecho en la Fase 3 | El script `scripts/smoke/assessments-cases.mjs` sigue con 61 OK |

## Aceptación

- Importar el export de Google Forms crea las respuestas y aplicaciones correctas sin duplicar al reimportar.
- Ninguna alerta crítica queda oculta: ni en filas válidas ni en filas con error.
- La lista y el detalle reflejan siempre la respuesta más reciente y el historial completo.
- Las pantallas de la Fase 3 funcionan igual.

## Decisiones abiertas

Entre paréntesis, la opción recomendada que esta propuesta ya usa.

1. **Cómo emparejar columnas con preguntas.** Opciones: por el texto exacto de la pregunta (se rompe si alguien cambia una coma), por el orden de las columnas (se rompe si se mueve una pregunta) o por un código al inicio del título. (**Código al inicio**, `GAD7-1.`. Los alumnos lo ven en el formulario, pero es robusto y fácil de revisar.)
2. **Texto de pregunta alterado.** **Resuelto:** si el código coincide, el texto distinto es un **aviso** en la vista previa (columna, texto recibido y texto del catálogo) y el archivo no se rechaza.
3. **Nombre del alumno.** Tu descripción dice "nombre completo", pero partir un nombre completo en nombre y apellidos sería adivinar. (Tres preguntas en el formulario: Nombre(s), Apellido paterno, Apellido materno.)
4. **Zona y formato de la marca temporal.** (`dd/MM/yyyy HH:mm:ss` en `America/Monterrey`, que es como exporta Google con la configuración regional de México; también ISO 8601. Otro formato hace error de la fila.)
5. **Carrera desconocida.** (Error de la fila; no se crean carreras desde el CSV. En el formulario, la carrera es una lista desplegable con los nombres exactos del catálogo.) **Resuelto el catálogo:** la migración agrega las carreras del campus (ver "Carreras").
6. **Semestre.** (Se guarda en cada respuesta, 1 a 15, no en el alumno, porque cambia cada periodo.)
7. **ASSIST-A con P1 = No.** Con el formulario anterior (cuadrícula) no se podían ocultar filas, así que la regla estricta de la Fase 3 rechazaría casi todas las respuestas. El formulario actual salta a la siguiente sustancia; la regla se conserva para las exportaciones viejas. (Solo en la importación: aceptar P2–P7 vacías o en valor 0 y descartarlas; cualquier otra respuesta es error. La API manual no cambia.)
8. **Alerta crítica en un instrumento con error.** (No se calcula ni se guarda, pero se muestra arriba de todo en la vista previa y en el resumen como "revisar de inmediato".) Alternativa: bloquear toda la importación hasta corregir; la descarto porque retrasaría también las alertas de las filas válidas.
9. **Respuestas editadas en Google Forms.** Si un alumno edita su respuesta, cambia la marca temporal y llegaría como una respuesta nueva. (Desactivar "Permitir editar respuestas" en el formulario y explicarlo en la guía.)
10. **Matrícula existente con otro nombre.** **Resuelto:** error de la fila; la comparación ignora acentos, mayúsculas y espacios.
11. **Alumno no vigente.** (Error de la fila, igual que en la Fase 3.)
12. **Crear alumnos nuevos.** (Sí: `people` + `students` con `Active` / `is_enrolled = true`, sin cuenta de usuario. El correo y el año de ingreso son obligatorios solo para crear. Las tablas de identidad no cambian; el origen queda en `screening_submissions.student_created`.) Alternativa: rechazar las matrículas desconocidas y pedir el alta al administrador.
13. **Guardar el archivo.** (No: solo nombre, hash SHA-256 y contadores. Menos datos sensibles guardados.)
14. **Vista previa y confirmación.** (Sin estado: se vuelve a subir el mismo archivo al confirmar y el servidor revalida. Nada sensible queda en memoria o en disco entre los dos pasos.) Alternativa: guardar la vista previa con un token temporal.
15. **Filtro "con alertas".** (Incluye alertas de la respuesta más reciente **y** de las anteriores. La fila distingue "alerta en la última respuesta" de "alerta en el historial", para que ninguna quede oculta aunque la última respuesta salga bien.)
16. **"Nuevas desde mi última importación".** Nada entra al sistema sin importar, así que lo interpreto como **las respuestas que agregó mi importación más reciente**. (Filtro `lastImport=true` por el `import_id` más reciente del psicólogo.)
17. **Quién ve las respuestas importadas.** El formulario es del departamento, no de un psicólogo. (Las importadas las ve **cualquier psicólogo** con ficha vigente; las manuales de la Fase 3 siguen siendo solo de quien las aplicó.) Alternativa: solo el psicólogo que importó. Se relaciona con la pregunta de roles de la sección 11 del plan.
18. **Límites.** (5 MB y 5 000 filas, `.csv` UTF-8, separador `,` o `;`.)
19. **Lector de CSV.** (Propio, pequeño y probado, sin paquete nuevo: la regla del repo limita las dependencias.) Alternativa: `CsvHelper`.
20. **Consulta de la lista.** Elegir la respuesta más reciente por alumno con filtros es una consulta compleja. (Una vista `v_student_latest_screening` creada en la migración y leída con LINQ, como pide `backend/AGENTS.md` para reportes de varias tablas.)
