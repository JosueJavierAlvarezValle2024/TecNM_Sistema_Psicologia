# Diccionario de datos

Sistema de Psicología, Departamento de Psicología, TecNM Campus Monclova.

> **Cómo se verificó.** Todo lo que sigue se leyó de la **base de datos real** (contenedor `tecnm-identity-postgres`, solo con consultas de catálogo de `pg_catalog` e `information_schema`, sin leer filas de alumnos). Después se contrastó con `database.sql`, `scripts/migrations/001` a `006`, las entidades y el `TecNMDbContext` de EF Core, y las specs. Las descripciones que no salen de una columna, restricción, código o spec llevan **(deducido)**.
>
> Los diagramas están en [`diagramas-er.md`](diagramas-er.md).

## 1. Introducción

| Tema | Detalle |
| --- | --- |
| Propósito | Guardar el padrón institucional (personas, alumnos, empleados), la agenda de citas, el catálogo de instrumentos clínicos, las aplicaciones y resultados de los instrumentos, y las importaciones del formulario de tamizaje. |
| Motor | PostgreSQL 15 (imagen `postgres:15`), base `tecnm_identity`. |
| Esquema | `public`. Sin extensiones adicionales (solo `plpgsql`), sin tipos enumerados, sin funciones ni *triggers*. |
| Acceso | El backend (.NET 10 + EF Core) usa LINQ; la aplicación no escribe SQL crudo. |
| Nombres | Tablas y columnas en `snake_case` y en inglés. Restricciones con prefijo: `pk_`, `fk_`, `uq_`, `ck_`; índices con `ix_`. |
| Identificadores | Claves `uuid` con `gen_random_uuid()` por defecto. En `students`, `employees` y `psychologists`, la PK es el mismo `person_id` de `people`. |
| Fechas | `timestamp with time zone` para momentos; `date` para fechas civiles. Las citas usan la zona `America/Monterrey` en el backend. |
| Borrado | Las 17 claves foráneas son `ON DELETE RESTRICT`: no se borra nada que otra tabla referencie. |

**Cómo se aplicó el esquema.**
- **Base nueva:** `database.sql` crea las 14 tablas y la vista; `seed-development.sql` agrega datos ficticios de desarrollo. Se cargan una sola vez, al crear el volumen de PostgreSQL.
- **Base existente:** migraciones aditivas, siempre con respaldo `pg_dump` previo.

| Migración | Qué agrega o cambia |
| --- | --- |
| `001-appointments.sql` | Tabla `appointments` e índices. |
| `002-second-psychologist.sql` | Datos: segundo psicólogo demo. |
| `003-instruments.sql` | `clinical_instruments`, `instrument_items`, `assist_substances`, `student_assessments`, y los datos del catálogo. |
| `004-screenings.sql` | `screening_imports`, `screening_submissions`, columnas `source` y `submission_id` de `student_assessments`, la vista `v_student_latest_screening` y las carreras del campus. |
| `005-assist-wording.sql` | Datos: ajuste de redacción en el catálogo de ASSIST-A. |
| `006-student-number-format.sql` | Datos: matrículas y correos demo, y alumnos del seed en Informática. Sin cambios de estructura. |

**Verificación contra la base real:** el esquema de una base creada desde `database.sql` es **idéntico** al de la base real, y todos los objetos de las migraciones existen en ella.

**Lo que se calcula y lo que se guarda.**
- Se **guardan**, calculados en el backend al aplicar o importar: `total_score`, `risk_level`, `critical_flag`, `critical_details` y `computed_scores` de `student_assessments`.
- Se **calculan al consultar** y no existen en la base: el **grupo de atención** A/B/C/D (`GroupClassifier`) y los contadores del panel.
- La vista `v_student_latest_screening` se evalúa en cada consulta.

## 2. Resumen de tablas

| # | Tabla | Módulo | Propósito |
| --- | --- | --- | --- |
| 1 | `people` | Plantilla | Identidad de toda persona (alumno, empleado o ambos): nombre, correo, datos personales y contacto de emergencia. |
| 2 | `users` | Plantilla | Cuenta de acceso: usuario, contraseña con hash, rol y vigencia. |
| 3 | `students` | Plantilla | Ficha de alumno: matrícula, carrera, ingreso y estatus. |
| 4 | `employees` | Plantilla | Ficha de empleado: número, departamento y puesto. |
| 5 | `programs` | Plantilla | Catálogo de carreras. |
| 6 | `departments` | Plantilla | Catálogo de departamentos. |
| 7 | `psychologists` | Psicólogos (Fase 1) | Ficha de psicólogo, ligada a un empleado. |
| 8 | `appointments` | Agenda | Citas entre un psicólogo y un alumno. |
| 9 | `clinical_instruments` | Instrumentos | Catálogo de los 5 instrumentos clínicos. |
| 10 | `instrument_items` | Instrumentos | Reactivos (preguntas) y opciones de respuesta de cada instrumento. |
| 11 | `assist_substances` | Instrumentos | Las 7 sustancias del ASSIST-A. |
| 12 | `student_assessments` | Instrumentos (y tamizaje) | Una aplicación de un instrumento a un alumno, con su resultado calculado. Puede ser manual (en consulta) o importada. |
| 13 | `screening_imports` | Tamizaje | Cada importación de un CSV del formulario, con sus contadores. |
| 14 | `screening_submissions` | Tamizaje | Cada respuesta del formulario (una fila del CSV) de un alumno. |
| — | `v_student_latest_screening` (vista) | Tamizaje | Última respuesta de cada alumno, con indicadores de alerta crítica. |

**Funcionalidad no implementada.** El alumno **no** aplica el tamizaje dentro del sistema: contesta el Google Form y el psicólogo importa el CSV. No existen tablas de seguimiento de casos (preconsultas, sesiones, derivación, cierre) ni de clasificación guardada.

---

## 3. Tablas

### 3.1 `people`: personas

Identidad estable de cualquier persona. Una persona puede ser alumno, empleado, ambos o ninguno, y puede existir sin cuenta. La identidad no cambia aunque cambie la matrícula o la cuenta.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador estable de la persona. |
| `first_name` | varchar(100) | No | | | Nombre(s). |
| `last_name` | varchar(100) | Sí | | | Apellido paterno. |
| `second_last_name` | varchar(100) | Sí | | | Apellido materno. |
| `institutional_email` | varchar(254) | No | UQ | | Correo institucional, en minúsculas. |
| `personal_email` | varchar(254) | Sí | | | Correo personal. |
| `birth_date` | date | Sí | | | Fecha de nacimiento. |
| `birth_place` | varchar(160) | Sí | | | Lugar de nacimiento. |
| `sex` | varchar(30) | Sí | | | Sexo (texto libre; sin catálogo en la base). |
| `nationality` | varchar(80) | Sí | | | Nacionalidad. |
| `curp` | varchar(18) | Sí | UQ | | CURP. |
| `rfc` | varchar(13) | Sí | UQ | | RFC. |
| `phone` | varchar(30) | Sí | | | Teléfono. |
| `mobile_phone` | varchar(30) | Sí | | | Teléfono móvil. |
| `street` | varchar(120) | Sí | | | Calle. |
| `address_number` | varchar(30) | Sí | | | Número del domicilio. |
| `neighborhood` | varchar(100) | Sí | | | Colonia. |
| `postal_code` | varchar(10) | Sí | | | Código postal. |
| `city` | varchar(100) | Sí | | | Ciudad. |
| `state` | varchar(100) | Sí | | | Estado. |
| `country` | varchar(80) | Sí | | | País. |
| `emergency_contact_name` | varchar(160) | Sí | | | Nombre del contacto de emergencia. |
| `emergency_contact_phone` | varchar(30) | Sí | | | Teléfono del contacto de emergencia. |
| `emergency_contact_relationship` | varchar(60) | Sí | | | Parentesco del contacto de emergencia. |

**Restricciones**
- `ck_people_name`: el nombre no puede estar vacío.
- `ck_people_email`: el correo está en minúsculas, sin espacios alrededor, y tiene la forma `algo@algo.algo`.
- `ck_people_curp`: si existe, 18 caracteres `[A-Z0-9]`.
- `ck_people_rfc`: si existe, forma de RFC (`^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$`).
- `uq_people_institutional_email`, `uq_people_curp` y `uq_people_rfc`: únicos.

**Índices:** `pk_people`, y los índices únicos anteriores.
**Relaciones:** es referenciada por `users`, `students` y `employees` (`ON DELETE RESTRICT`).
**Datos sensibles:** sí, ver sección 6.

### 3.2 `users`: cuentas de acceso

Una cuenta por persona como máximo. Guarda lo necesario para iniciar sesión y el rol.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identifica la cuenta (no la matrícula). |
| `person_id` | uuid | No | FK, UQ | | Persona dueña de la cuenta. |
| `username` | varchar(64) | No | UQ | | Usuario, en minúsculas. |
| `password` | varchar(512) | No | | | **Hash** de la contraseña, generado por `PasswordHasher<User>` de ASP.NET Core. Nunca la contraseña en claro. |
| `role` | varchar(16) | No | | | Rol: `Admin`, `User` o `Psychologist`. |
| `is_active` | boolean | No | | `true` | Si la cuenta puede iniciar sesión. Se revisa en cada petición. |
| `created_at` | timestamptz | No | | `CURRENT_TIMESTAMP` | Fecha de creación. |

**Restricciones**
- `ck_users_role`: el rol es uno de los tres valores.
- `ck_users_username`: en minúsculas, sin espacios alrededor y no vacío.
- `uq_users_username` y `uq_users_person_id`: únicos.

**Relaciones:** `person_id` → `people.id` (`RESTRICT`).
**Regla:** una cuenta con rol `Psychologist` sin ficha vigente en `psychologists` es un estado inconsistente. No lo impide la base; la API responde 404 ("La cuenta no tiene una ficha de psicólogo vigente.").

### 3.3 `students`: alumnos

Ficha escolar de una persona. Comparte la clave con `people`.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `person_id` | uuid | No | PK, FK | | Persona que es alumno. |
| `student_number` | varchar(20) | No | UQ | | Matrícula. Formato en la sección siguiente. |
| `program_id` | uuid | No | FK | | Carrera. |
| `admission_year` | integer | No | | | Año de ingreso. |
| `admission_term` | varchar(40) | Sí | | | Periodo de ingreso (por ejemplo, "Agosto–diciembre"; los valores salen del seed). |
| `generation` | varchar(30) | Sí | | | Generación (texto). |
| `modality` | varchar(40) | Sí | | | Modalidad (por ejemplo, "Escolarizada" o "Mixta"; salen del seed). |
| `curriculum_code` | varchar(50) | Sí | | | Código del plan de estudios. Solo lo tienen los 3 alumnos del seed; los alumnos que crea el importador lo dejan vacío porque el formulario no lo captura. |
| `specialty` | varchar(160) | Sí | | | Especialidad. |
| `status` | varchar(20) | No | | | Estatus: `Active`, `TemporaryLeave`, `Withdrawn` o `Graduated`. |
| `is_enrolled` | boolean | No | | | Si está inscrito. Solo puede ser verdadero si `status = 'Active'`. |

**Restricciones**
- `ck_students_student_number`: la matrícula está en mayúsculas, sin espacios alrededor y no vacía.
- `ck_students_admission_year`: entre 1900 y 2200.
- `ck_students_status`: uno de los cuatro estatus.
- `ck_students_enrollment`: `NOT is_enrolled OR status = 'Active'`.
- `uq_students_student_number`: única.

**Índices:** `pk_students`, `uq_students_student_number`, `ix_students_program_id`.
**Relaciones:** `person_id` → `people.id` y `program_id` → `programs.id` (ambas `RESTRICT`). Es referenciada por `appointments`, `student_assessments` y `screening_submissions`.

> **Regla de la matrícula.** Una letra (la de la carrera) seguida de 8 o 9 dígitos: `^[A-Z][0-9]{8,9}$`, de 9 a 10 caracteres.
> - **Dónde se aplica:** solo en el **backend** (`backend/Core/Rules/StudentNumbers.cs`, única fuente de verdad). Se usa al importar tamizajes (vista previa y confirmar), al crear alumnos y en `GET /api/people`.
> - **Qué no hace:** la base **no** tiene un `CHECK` con el formato (a propósito, para que la regla viva en un solo lugar). Solo exige mayúsculas y sin espacios alrededor.
> - **Normalización:** se quitan los espacios del inicio y del final y se pasa a mayúsculas, antes de validar y de deduplicar.
> - **La letra no se compara con la carrera.** Las letras conocidas están en la sección 5.
> - **Datos anteriores a la regla:** la migración 006 llevó a esta forma a los alumnos existentes. Hoy todas las matrículas de la base la cumplen.

### 3.4 `employees`: empleados

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `person_id` | uuid | No | PK, FK | | Persona que es empleado. |
| `employee_number` | varchar(20) | No | UQ | | Número de empleado. |
| `department_id` | uuid | No | FK | | Departamento de adscripción. |
| `job_title` | varchar(160) | No | | | Puesto. |
| `hire_date` | date | Sí | | | Fecha de ingreso. |
| `is_active` | boolean | No | | `true` | Vigencia del empleado. |
| `is_teacher` | boolean | No | | | Es docente. |
| `is_administrative` | boolean | No | | | Es personal administrativo. |
| `degree` | varchar(160) | Sí | | | Grado o título. |
| `professional_license` | varchar(30) | Sí | | | Cédula profesional. |

**Restricciones**
- `ck_employees_employee_number`: mayúsculas, sin espacios alrededor y no vacío.
- `ck_employees_type`: al menos uno de `is_teacher` o `is_administrative` debe ser verdadero.
- `uq_employees_employee_number`: único.

**Índices:** `pk_employees`, `uq_employees_employee_number`, `ix_employees_department_id`.
**Relaciones:** `person_id` → `people.id` y `department_id` → `departments.id` (ambas `RESTRICT`). Es referenciada por `psychologists`.

### 3.5 `programs`: carreras

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `code` | varchar(30) | No | UQ | | Clave de la carrera (por ejemplo, `IINF`). |
| `name` | varchar(160) | No | | | Nombre oficial. |
| `is_active` | boolean | No | | `true` | Si la carrera está vigente. |

**Restricciones:** `ck_programs_code` (no vacío) y `uq_programs_code`.
**Relaciones:** referenciada por `students` (`RESTRICT`).
**Catálogo real:** 6 carreras (sección 5). El importador empareja la carrera del CSV por nombre o por clave, sin acentos ni mayúsculas.

### 3.6 `departments`: departamentos

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `code` | varchar(30) | No | UQ | | Clave del departamento. |
| `name` | varchar(160) | No | | | Nombre. |
| `is_active` | boolean | No | | `true` | Vigencia. |

**Restricciones:** `ck_departments_code` (no vacío) y `uq_departments_code`.
**Relaciones:** referenciada por `employees` (`RESTRICT`).
**Catálogo real:** `ESCOLARES`, `PSICOLOGIA` y `SISTEMAS`. Son datos del seed.

### 3.7 `psychologists`: psicólogos

Ficha de psicólogo de un empleado. Es el vínculo que habilita el rol `Psychologist`.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `person_id` | uuid | No | PK, FK | | Empleado que es psicólogo. |
| `license_number` | varchar(30) | Sí | | | Cédula profesional del psicólogo (opcional). |
| `specialty` | varchar(160) | Sí | | | Especialidad (opcional). |
| `is_active` | boolean | No | | `true` | Vigencia de la ficha, **independiente** de la del empleado. |

**Reglas**
- Un empleado tiene como máximo una ficha.
- Dar de baja al empleado no borra la ficha, y las dos vigencias son independientes.
- Todos los endpoints de psicólogo exigen ficha existente **y** vigente.

**Relaciones:** `person_id` → `employees.person_id` (`RESTRICT`). Es referenciada por `appointments`, `student_assessments` y `screening_imports`.

### 3.8 `appointments`: citas

Una cita de un psicólogo con un alumno. Cada psicólogo ve y modifica solo las suyas.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `psychologist_id` | uuid | No | FK | | Psicólogo que atiende. |
| `student_id` | uuid | No | FK | | Alumno citado. |
| `scheduled_at` | timestamptz | No | | | Inicio de la cita. |
| `duration_min` | integer | No | | `60` | Duración en minutos. |
| `reason` | text | No | | | Motivo. |
| `status` | varchar(20) | No | | `'Scheduled'` | Estado: `Scheduled`, `Completed`, `Cancelled` o `NoShow`. |
| `notes` | text | Sí | | | Notas del cierre de la cita. |
| `created_at` | timestamptz | No | | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `created_by` | varchar(254) | No | | | Correo de la cuenta que la creó. |

**Restricciones e índices**
- `ck_appointments_duration`: de 15 a 180 minutos.
- `ck_appointments_reason`: el motivo no puede estar vacío.
- `ck_appointments_status`: uno de los cuatro estados.
- `uq_appointments_psychologist_slot` (**índice único parcial**): `(psychologist_id, scheduled_at)` solo para las citas con `status = 'Scheduled'`. Impide dos citas programadas con el mismo inicio para un psicólogo.
- `ix_appointments_psychologist_scheduled` y `ix_appointments_student_id`.

**Reglas que valida el backend, no la base**
- La hora va en múltiplos de 15 minutos.
- No se agendan citas en el pasado.
- El motivo no pasa de 500 caracteres y las notas no pasan de 1000.
- **Choques de horario:** no puede haber traslapes entre citas programadas del mismo psicólogo, ni del mismo alumno con cualquier psicólogo. Se detecta en el servicio y responde 409.
- Solo se pueden cerrar como `Completed`, `Cancelled` o `NoShow`; una cita cerrada no admite otro cambio, y no se marca completada o no asistida una cita que aún no comienza.

**Relaciones:** `psychologist_id` → `psychologists.person_id` y `student_id` → `students.person_id` (ambas `RESTRICT`). Es referenciada por `student_assessments.appointment_id`.

### 3.9 `clinical_instruments`: instrumentos clínicos

Catálogo de los cinco instrumentos oficiales del departamento. Sus preguntas, escalas y puntos de corte no se cambian.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `code` | varchar(20) | No | UQ | | Código: `GAD7`, `PHQ9A`, `CRIES8`, `ASQA` o `ASSISTA`. |
| `name` | varchar(160) | No | | | Nombre completo. |
| `description` | text | Sí | | | Descripción corta del instrumento (los 5 la tienen). |
| `population` | varchar(160) | Sí | | | Población a la que va dirigido el instrumento. |
| `eval_period` | varchar(80) | Sí | | | Periodo que evalúa (por ejemplo, "Últimas 2 semanas"). |
| `total_items` | integer | No | | | Número de reactivos. |
| `max_score` | integer | Sí | | | Puntaje máximo. Vacío en ASQ-A y ASSIST-A, que no tienen un total. |
| `instrument_type` | varchar(20) | No | | `'Standard'` | Tipo: `Standard`, `Subscale` o `Matrix`. |
| `is_active` | boolean | No | | `true` | Si está disponible para aplicarse. |

**Restricciones:** `ck_clinical_instruments_type`, `uq_clinical_instruments_code`.
**Relaciones:** referenciada por `instrument_items` y `student_assessments` (`RESTRICT`).

### 3.10 `instrument_items`: reactivos

Preguntas y opciones de respuesta de cada instrumento.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `instrument_id` | uuid | No | FK | | Instrumento al que pertenece. |
| `item_number` | integer | No | UQ (con `instrument_id`) | | Número de reactivo dentro del instrumento. |
| `question_text` | text | No | | | Texto exacto de la pregunta. |
| `subscale` | varchar(80) | Sí | | | Subescala. Solo CRIES-8 la usa: `Intrusion` y `Evitacion`, 4 reactivos cada una. |
| `is_critical_flag` | boolean | No | | `false` | Si una respuesta positiva genera una **alerta crítica**. Es verdadero en PHQ-9A reactivo 9 y ASQ-A reactivo 5. |
| `response_options` | jsonb | No | | | Opciones de respuesta: lista de `{ "label": texto, "value": número }`. |
| `sort_order` | integer | No | | | Orden de presentación. |

**Restricciones:** `uq_instrument_items_number` en `(instrument_id, item_number)`.
**Relaciones:** `instrument_id` → `clinical_instruments.id` (`RESTRICT`).

### 3.11 `assist_substances`: sustancias de ASSIST-A

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `name` | varchar(80) | No | UQ | | Nombre de la sustancia. |
| `sort_order` | integer | No | | | Orden de presentación. |

**Catálogo real:** Tabaco, Alcohol, Cannabis, Cocaína, Anfetaminas/Estimulantes, Inhalantes y Sedantes/Hipnóticos.
**Relaciones:** ninguna clave foránea. Su nombre se usa como clave dentro del JSON de `student_assessments`.

### 3.12 `student_assessments`: aplicaciones de instrumentos

Una aplicación de un instrumento a un alumno, con su resultado. **Un mismo registro sirve para dos orígenes:**
- `Manual`: la aplicó el psicólogo en consulta. Solo la ve quien la aplicó.
- `Import`: viene de una fila importada del formulario. La ve cualquier psicólogo con ficha vigente.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `request_id` | uuid | No | UQ (con `psychologist_id`) | | Identificador de la solicitud, para que un reintento no duplique la aplicación. En las importadas es un valor aleatorio generado por el sistema. |
| `student_id` | uuid | No | FK | | Alumno evaluado. |
| `instrument_id` | uuid | No | FK | | Instrumento aplicado. |
| `psychologist_id` | uuid | No | FK | | Psicólogo que la aplicó o que importó el archivo. |
| `appointment_id` | uuid | Sí | FK | | Cita desde la cual se aplicó (opcional; solo en las manuales). |
| `raw_answers` | jsonb | No | | | Respuestas tal como se recibieron (forma abajo). |
| `computed_scores` | jsonb | No | | | Subtotales y detalle del cálculo (forma abajo). |
| `total_score` | integer | Sí | | | Puntaje total. Vacío en ASSIST-A, que se califica por sustancia. |
| `risk_level` | varchar(60) | No | | | Nivel de riesgo calculado, como texto. Valores en la sección 5. |
| `critical_flag` | boolean | No | | `false` | Si la aplicación tiene **alerta crítica**. |
| `critical_details` | text | Sí | | | Texto de la alerta. Obligatorio cuando `critical_flag` es verdadero. |
| `traumatic_event` | text | Sí | | | Descripción del evento traumático. Solo CRIES-8. |
| `notes` | text | Sí | | | Notas del psicólogo (solo en las manuales; hasta 2000 caracteres). |
| `applied_at` | timestamptz | No | | `CURRENT_TIMESTAMP` | Cuándo se aplicó. En las importadas es la **marca temporal del formulario**. |
| `created_by` | varchar(254) | No | | | Correo de la cuenta que la creó: quien aplicó, o quien importó. |
| `source` | varchar(20) | No | | `'Manual'` | Origen: `Manual` o `Import`. |
| `submission_id` | uuid | Sí | FK | | Respuesta del formulario de la que proviene. Solo en las importadas. |

**Forma de los campos JSON** (según `AssessmentAnswerValidator` y `ScoringService`)

| Campo | Instrumentos | Forma |
| --- | --- | --- |
| `raw_answers` | GAD-7, PHQ-9A, CRIES-8, ASQ-A | `{ "1": 2, "2": 0, … }`: número de reactivo → valor. GAD-7 agrega `"functional"` con la pregunta funcional. |
| `raw_answers` | ASSIST-A | `{ "Tabaco": { "P1": 1, "P2": 3, … }, "Alcohol": { … } }`: sustancia → pregunta → valor. |
| `computed_scores` | GAD-7 | `{ "total", "level" }` |
| `computed_scores` | PHQ-9A | `{ "total", "level", "item9_flag" }` |
| `computed_scores` | CRIES-8 | `{ "intrusion", "evitacion", "total", "level" }` |
| `computed_scores` | ASQ-A | `{ "result", "immediate_risk" }` |
| `computed_scores` | ASSIST-A | `{ "Tabaco": { "score", "level" }, … }` |

**Restricciones e índices**
- `ck_student_assessments_critical`: si `critical_flag` es verdadero, `critical_details` no puede ser nulo.
- `ck_student_assessments_source`: `Manual` o `Import`.
- `ck_student_assessments_submission`: `source = 'Import'` **si y solo si** `submission_id` no es nulo.
- `uq_student_assessments_request` en `(psychologist_id, request_id)`: idempotencia.
- `uq_student_assessments_submission_instrument` (**único parcial**) en `(submission_id, instrument_id)`, solo cuando `submission_id` no es nulo: una respuesta del formulario tiene como máximo una aplicación por instrumento.
- `ix_student_assessments_student_applied` y `ix_student_assessments_psychologist_applied`.

**Relaciones (todas `RESTRICT`):** `student_id` → `students`, `instrument_id` → `clinical_instruments`, `psychologist_id` → `psychologists`, `appointment_id` → `appointments`, `submission_id` → `screening_submissions`.

**Resultados guardados y resultados calculados**
- **Guardados** al crear la aplicación, por el backend: `total_score`, `risk_level`, `critical_flag`, `critical_details` y `computed_scores`. El frontend nunca calcula puntajes ni niveles.
- **No guardado, calculado al consultar:** el **grupo de atención**. `GroupClassifier` lo deriva de la aplicación **más reciente** de cada instrumento. Una alerta crítica, aunque sea de una respuesta antigua, lleva al grupo D.
- Los niveles que no cubre ningún instrumento (por ejemplo, las alertas de filas rechazadas al importar) **no** se guardan; solo se cuentan en `screening_imports.critical_count`.

### 3.13 `screening_imports`: importaciones de tamizaje

Cada vez que un psicólogo confirma una importación que guarda algo, se registra una fila.

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `psychologist_id` | uuid | No | FK | | Psicólogo que importó. |
| `source` | varchar(20) | No | | | Tipo de fuente: `Csv` o `GoogleSheets`. El código **solo escribe `Csv`**. |
| `file_name` | varchar(260) | Sí | | | Nombre del archivo subido. |
| `file_sha256` | char(64) | Sí | | | Huella SHA-256 del archivo. Se guarda y se muestra en la vista previa; **no se usa para rechazar archivos repetidos** (la deduplicación es por alumno y marca temporal). |
| `total_rows` | integer | No | | | Filas del archivo. |
| `new_rows` | integer | No | | | Filas nuevas, guardadas. |
| `duplicate_rows` | integer | No | | | Filas "Ya importada". |
| `error_rows` | integer | No | | | Filas con error, no guardadas. |
| `created_students` | integer | No | | | Alumnos nuevos creados. |
| `assessments_created` | integer | No | | | Aplicaciones creadas. |
| `critical_count` | integer | No | | | Alertas críticas encontradas en el archivo (incluye las de filas rechazadas). |
| `imported_at` | timestamptz | No | | `CURRENT_TIMESTAMP` | Cuándo se importó. |
| `created_by` | varchar(254) | No | | | Correo de la cuenta que importó. |

**Restricciones e índices:** `ck_screening_imports_source`, `ix_screening_imports_psychologist_imported`.
**Relaciones:** `psychologist_id` → `psychologists.person_id` (`RESTRICT`). Es referenciada por `screening_submissions`.
**Regla:** una importación sin filas nuevas no se registra. El historial lo ven todos los psicólogos con ficha vigente.

### 3.14 `screening_submissions`: respuestas del formulario

Una fila por cada respuesta del formulario guardada (una fila nueva del CSV).

| Columna | Tipo | ¿Nulo? | Clave | Por defecto | Descripción |
| --- | --- | --- | --- | --- | --- |
| `id` | uuid | No | PK | `gen_random_uuid()` | Identificador. |
| `import_id` | uuid | No | FK | | Importación que la trajo. |
| `student_id` | uuid | No | FK, UQ (con `submitted_at`) | | Alumno que contestó. |
| `submitted_at` | timestamptz | No | UQ (con `student_id`) | | **Marca temporal** de Google Forms. |
| `semester` | smallint | Sí | | | Semestre que declaró el alumno. |
| `source_row` | integer | No | | | Número de fila en el CSV de origen. |
| `student_created` | boolean | No | | `false` | Si el alumno se creó con esta importación. |

**Restricciones e índices**
- `uq_screening_submissions_key` en `(student_id, submitted_at)`: es la **regla de no duplicar**. La misma matrícula con la misma marca temporal es "Ya importada".
- `ck_screening_submissions_semester`: de 1 a 15 si existe.
- `ix_screening_submissions_import` y `ix_screening_submissions_submitted`.

**Relaciones:** `import_id` → `screening_imports.id` y `student_id` → `students.person_id` (ambas `RESTRICT`). Es referenciada por `student_assessments.submission_id`.

---

## 4. La vista `v_student_latest_screening`

**Qué devuelve:** una fila por cada alumno que tiene al menos una respuesta del formulario, con su **respuesta más reciente** y dos indicadores de alerta crítica.

**De qué tablas sale:** `screening_submissions` (la respuesta más reciente) y `student_assessments` (las alertas).

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `student_id` | uuid | Alumno. |
| `latest_submission_id` | uuid | Su respuesta más reciente. |
| `latest_submitted_at` | timestamptz | Marca temporal de esa respuesta. |
| `latest_semester` | smallint | Semestre declarado en ella. |
| `latest_import_id` | uuid | Importación que la trajo. |
| `submissions_count` | integer | Cuántas respuestas tiene el alumno en total. |
| `latest_critical` | boolean | Si la respuesta más reciente tiene alguna aplicación con alerta crítica. |
| `history_critical` | boolean | Si **cualquier** aplicación **importada** del alumno (de esa respuesta o de una anterior) tiene alerta crítica. |

**Reglas**
- "Más reciente" significa mayor `submitted_at`; en un empate, mayor `id` (desempate estable).
- `history_critical` solo mira aplicaciones con `source = 'Import'`. Las alertas detectadas en consulta (`Manual`) **no** cuentan aquí, pero sí llevan al alumno al grupo D en la clasificación.
- Un alumno que solo tiene aplicaciones manuales **no** aparece en la vista, y por eso no aparece en la lista de Tamizajes.
- La lista de Tamizajes, el filtro "Con alertas" y los contadores del panel se apoyan en esta vista. EF Core la mapea como entidad sin clave (`StudentLatestScreening`).

**Definición** (tal como está en la base real, `pg_get_viewdef`):

```sql
WITH ranked AS (
  SELECT submission.id, submission.student_id, submission.submitted_at,
         submission.semester, submission.import_id,
         row_number() OVER (PARTITION BY submission.student_id
                            ORDER BY submission.submitted_at DESC, submission.id DESC) AS "position",
         count(*)     OVER (PARTITION BY submission.student_id) AS submissions_count
  FROM screening_submissions submission
)
SELECT ranked.student_id,
       ranked.id           AS latest_submission_id,
       ranked.submitted_at AS latest_submitted_at,
       ranked.semester     AS latest_semester,
       ranked.import_id    AS latest_import_id,
       ranked.submissions_count::integer AS submissions_count,
       (EXISTS (SELECT 1 FROM student_assessments assessment
                WHERE assessment.submission_id = ranked.id
                  AND assessment.critical_flag)) AS latest_critical,
       (EXISTS (SELECT 1 FROM student_assessments assessment
                WHERE assessment.student_id = ranked.student_id
                  AND assessment.source::text = 'Import'::text
                  AND assessment.critical_flag)) AS history_critical
FROM ranked
WHERE ranked."position" = 1;
```

---

## 5. Catálogos y valores enumerados

Ninguno es un tipo `enum` de PostgreSQL. Se aplican con `CHECK` en la base (cuando se indica), o por código del backend.

### 5.1 Roles (`users.role`, con `CHECK`)

| Valor | Qué puede hacer hoy |
| --- | --- |
| `Psychologist` | Todos los módulos del sistema: agenda, instrumentos, tamizajes, panel y expediente. Además requiere una ficha vigente en `psychologists`. |
| `User` | Iniciar sesión, ver su propia ficha ("Mi información") y consultar el padrón institucional. No tiene pantallas de instrumentos ni de tamizaje. |
| `Admin` | Lo mismo que `User`. **No** hay pantalla de administración. |

### 5.2 Estatus de alumno (`students.status`, con `CHECK`)

`Active`, `TemporaryLeave` (baja temporal), `Withdrawn` (baja) y `Graduated` (egresado). Solo `Active` puede tener `is_enrolled = true`.

### 5.3 Estados de cita (`appointments.status`, con `CHECK`)

| Valor | Significado | ¿Cierra la cita? |
| --- | --- | --- |
| `Scheduled` | Programada. Es el estado inicial. | No |
| `Completed` | Completada. | Sí |
| `Cancelled` | Cancelada. | Sí |
| `NoShow` | El alumno no asistió. | Sí |

### 5.4 Origen de una aplicación (`student_assessments.source`, con `CHECK`) y de una importación (`screening_imports.source`, con `CHECK`)

| Columna | Valores | Nota |
| --- | --- | --- |
| `student_assessments.source` | `Manual`, `Import` | `Import` si y solo si hay `submission_id`. |
| `screening_imports.source` | `Csv`, `GoogleSheets` | El código solo escribe `Csv`. `GoogleSheets` está permitido en la base pero **no se usa**. |

### 5.5 Instrumentos (`clinical_instruments`)

| Código | Nombre | Reactivos | Puntaje máximo | Tipo | Alerta crítica |
| --- | --- | --- | --- | --- | --- |
| `GAD7` | GAD-7, Escala de Ansiedad Generalizada | 7 | 21 | `Standard` | No |
| `PHQ9A` | PHQ-9A, Cuestionario de Salud del Paciente para Adolescentes | 9 | 27 | `Standard` | **Reactivo 9** |
| `CRIES8` | CRIES-8, Escala de Impacto de Eventos Revisada | 8 | 40 | `Subscale` | No |
| `ASQA` | ASQ-A, Tamizaje de Riesgo Suicida | 5 | (sin total) | `Standard` | **Pregunta 5** |
| `ASSISTA` | ASSIST-A, Tamizaje de Consumo de Sustancias | 7 por sustancia | (sin total) | `Matrix` | No |

### 5.6 Niveles de riesgo (`student_assessments.risk_level`)

Texto sin `CHECK`: el backend escribe estos valores exactos (`ScoringService`).

| Instrumento | Valores |
| --- | --- |
| GAD-7 | `Mínima` (0 a 4), `Leve` (5 a 9), `Moderada` (10 a 14), `Grave` (15 o más) |
| PHQ-9A | `Sin depresión o mínima` (0 a 4), `Depresión leve` (5 a 9), `Depresión moderada` (10 a 14), `Depresión moderadamente grave` (15 a 19), `Depresión grave` (20 o más) |
| CRIES-8 | `Sin indicios clínicos de TEPT`, `Alto riesgo de Estrés Postraumático` (17 puntos o más) |
| ASQ-A | `Negativo`, `Positivo`, `RiesgoInmediato` (pregunta 5 positiva) |
| ASSIST-A | `Sin uso reportado`, `Bajo`, `Moderado`, `Alto`. El nivel general es el más alto entre las sustancias. Cortes por sustancia: Alcohol, Bajo 0 a 10, Moderado 11 a 26, Alto 27 o más; las demás, Bajo 0 a 3, Moderado 4 a 26, Alto 27 o más. |

### 5.7 Grupos de atención (se calculan al consultar; no se guardan)

| Grupo | Etiqueta | Acción sugerida |
| --- | --- | --- |
| A | Sin riesgo detectado en el tamizaje | Psicoeducación y fortalecimiento |
| B | Riesgo leve | Vigilancia clínica, preconsulta |
| C | Riesgo moderado | Valoración profesional, posible derivación |
| D | Riesgo grave | Protocolo institucional + derivación urgente |
| Sin grupo | (no hay grupo) | Falta alguna aplicación de la batería base y el resultado sería A |

Reglas de `GroupClassifier` (spec `specs/classification.spec.md`; las reglas D-3 a D-9 son **provisionales**, pendientes de validar por el departamento):
- Cuenta la aplicación más reciente de cada instrumento visible para el psicólogo. En un empate de fecha, gana la de mayor riesgo.
- **Regla 1:** cualquier alerta crítica, aunque sea antigua, lleva al grupo **D**.
- **Regla 3:** gana el grupo más alto entre los instrumentos.
- CRIES-8 es opcional. Si falta GAD-7, PHQ-9A, ASQ-A o ASSIST-A, el resultado B, C o D se marca "incompleto" y nunca se asigna A ("Sin grupo · tamizaje incompleto").

| Instrumento | Nivel → grupo |
| --- | --- |
| GAD-7 | Mínima = A · Leve = B · Moderada = C · Grave = D |
| PHQ-9A | Sin depresión o mínima = A · leve = B · moderada = C · moderadamente grave = D · grave = D |
| CRIES-8 | Sin indicios = A · Alto riesgo = C |
| ASQ-A | Negativo = A · Positivo = C · RiesgoInmediato = D |
| ASSIST-A | Sin uso reportado = A · Bajo = A · Moderado = C · Alto = D (por sustancia) |

### 5.8 Letras de carrera de la matrícula

Solo **referencia** (datos de prueba y documentación). La validación **no** las usa: acepta cualquier letra de la A a la Z.

| Letra | Carrera | Clave en `programs` |
| --- | --- | --- |
| N | Ingeniería Industrial | `IIND` |
| I | Ingeniería Informática | `IINF` |
| G | Ingeniería en Gestión Empresarial | `IGE` |
| M | Ingeniería Mecánica | `IMEC` |
| H | Ingeniería en Energías Renovables | `IER` |
| E | Ingeniería Electrónica | `IELC` |

El departamento no ha confirmado que esta lista esté completa. El campus no tiene Ingeniería en Sistemas Computacionales.

### 5.9 Otros catálogos

- **Sustancias de ASSIST-A:** `assist_substances` (7), ver 3.11.
- **Carreras:** `programs` (6), ver 5.8.
- **Departamentos:** `departments` (3), ver 3.6.

---

## 6. Datos sensibles y cómo se protegen

### 6.1 Dónde están

| Tabla.columna | Qué es | Sensibilidad |
| --- | --- | --- |
| `student_assessments` (`raw_answers`, `computed_scores`, `total_score`, `risk_level`, `critical_flag`, `critical_details`, `traumatic_event`, `notes`) | Respuestas a instrumentos de salud mental, resultados, alertas de riesgo suicida y notas clínicas. | **Salud: la más sensible.** |
| `screening_submissions`, `screening_imports` | Qué alumno contestó el tamizaje y cuándo; quién importó. | Alta (revela que un alumno fue evaluado). |
| `appointments` (`reason`, `notes`) | Motivo y notas de una cita psicológica. | **Salud: alta.** |
| `people` (`curp`, `rfc`, `birth_date`, `birth_place`, `sex`, domicilio, teléfonos, `personal_email`, contacto de emergencia) | Identidad y contacto privados. | Alta (datos personales). |
| `people` (`first_name`, `last_name`, `second_last_name`, `institutional_email`), `students.student_number` | Identificación institucional. | Media. |
| `users.password` | Hash de la contraseña. | Alta (credencial). |

### 6.2 Cómo se protegen (implementado hoy)

- **Acceso por rol.**
  - Todos los endpoints de citas, instrumentos, tamizajes, importaciones y expedientes exigen el rol `Psychologist` **con ficha vigente**; con otro rol responde 403, sin sesión 401, y sin ficha 404.
  - `GET /api/people` y `GET /api/auth/me` aceptan cualquier sesión.
  - Las cuentas comunes pueden consultar la identidad institucional de otras personas, **nunca** CURP, RFC, nacimiento, domicilio ni contacto privado.
- **Identidad desde la sesión y no desde la URL.** El psicólogo se obtiene del claim `person_id` del JWT y se valida en la base en cada petición. No se acepta un identificador de psicólogo en la ruta ni en el cuerpo, y el rol y la vigencia de la cuenta se vuelven a leer de la base. Lo que sí viene de la URL es el alumno consultado, y se valida contra lo que ese psicólogo puede ver.
- **Visibilidad entre psicólogos:**
  - Las citas son solo del psicólogo que las agendó.
  - Las aplicaciones en consulta (`source = 'Manual'`) las ve solo quien las aplicó.
  - Los tamizajes importados los ve cualquier psicólogo con ficha vigente (decisión 17 de la spec). Por eso el grupo puede diferir entre psicólogos.
- **Sesión:** JWT en la cookie `auth_token` (`HttpOnly`, `Secure`, `SameSite=Lax`) con vigencia de 8 horas. Respuestas de autenticación con `Cache-Control: no-store`, y `index.html` también.
- **Contraseñas:** guardadas solo con hash (`PasswordHasher<User>`).
- **Red:** PostgreSQL no publica puerto (red interna de Docker). Backend y frontend publican solo en `127.0.0.1`.
- **Pruebas:** los scripts de `scripts/smoke/` comprueban 401, 403, 404 y que un psicólogo no vea lo de otro.
- **Datos de ejemplo:** los alumnos del repositorio y de la demo son **ficticios**. Los CSV con respuestas reales nunca van al repositorio (`.gitignore` excluye `*.csv`, salvo `docs/templates/`).

### 6.3 Lo que no existe hoy

- Cifrado a nivel de columna o de base de datos (la protección es por red, rol y sesión).
- Bitácora de auditoría de quién consultó o cambió un registro (solo `created_by` en aplicaciones, citas e importaciones).
- Respaldos automáticos (los respaldos `pg_dump` son manuales).
