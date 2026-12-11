# Diagramas del modelo de datos

Sistema de Psicología, Departamento de Psicología, TecNM Campus Monclova.

> Las tablas, columnas y relaciones salen de la **base de datos real** (solo lectura), contrastada con `database.sql` y las migraciones `001` a `006`. El detalle de cada columna está en [`diccionario-datos.md`](diccionario-datos.md).

**Cómo leer la notación de los diagramas ER** (patas de gallo de Mermaid):

| Símbolo | Significa |
| --- | --- |
| `\|\|` | Exactamente uno |
| `o\|` o `\|o` | Cero o uno |
| `o{` o `}o` | Cero o muchos |
| `\|{` o `}\|` | Uno o muchos |
| Línea continua `--` | Relación con clave foránea |
| Línea punteada `..` | Relación derivada (la vista no tiene clave foránea) |

En las columnas, `PK` es clave primaria, `FK` clave foránea y `UK` clave única. Todas las claves foráneas son `ON DELETE RESTRICT`: no se puede borrar un registro que otro referencie.

---

## 1. Diagrama general (14 tablas)

Muestra todas las tablas con solo sus claves. La tabla `assist_substances` no tiene claves foráneas, por eso aparece sin líneas.

```mermaid
erDiagram
    people {
        uuid id PK
        text institutional_email UK
        text curp UK
        text rfc UK
    }
    users {
        uuid id PK
        uuid person_id FK
        text username UK
        text role
    }
    students {
        uuid person_id PK
        text student_number UK
        uuid program_id FK
        text status
    }
    employees {
        uuid person_id PK
        text employee_number UK
        uuid department_id FK
    }
    programs {
        uuid id PK
        text code UK
    }
    departments {
        uuid id PK
        text code UK
    }
    psychologists {
        uuid person_id PK
        bool is_active
    }
    appointments {
        uuid id PK
        uuid psychologist_id FK
        uuid student_id FK
        timestamptz scheduled_at
        text status
    }
    clinical_instruments {
        uuid id PK
        text code UK
    }
    instrument_items {
        uuid id PK
        uuid instrument_id FK
        int item_number
    }
    assist_substances {
        uuid id PK
        text name UK
    }
    student_assessments {
        uuid id PK
        uuid student_id FK
        uuid instrument_id FK
        uuid psychologist_id FK
        uuid appointment_id FK
        uuid submission_id FK
        text source
    }
    screening_imports {
        uuid id PK
        uuid psychologist_id FK
    }
    screening_submissions {
        uuid id PK
        uuid import_id FK
        uuid student_id FK
        timestamptz submitted_at
    }

    people ||--o| users : "tiene cuenta"
    people ||--o| students : "es alumno"
    people ||--o| employees : "es empleado"
    programs ||--o{ students : "cursan"
    departments ||--o{ employees : "adscribe"
    employees ||--o| psychologists : "es psicologo"
    psychologists ||--o{ appointments : "atiende"
    students ||--o{ appointments : "es citado"
    clinical_instruments ||--o{ instrument_items : "tiene reactivos"
    clinical_instruments ||--o{ student_assessments : "se aplica en"
    students ||--o{ student_assessments : "es evaluado en"
    psychologists ||--o{ student_assessments : "aplica o importa"
    appointments |o--o{ student_assessments : "cita de origen"
    screening_submissions |o--o{ student_assessments : "respuesta de origen"
    psychologists ||--o{ screening_imports : "importa"
    screening_imports ||--o{ screening_submissions : "trae"
    students ||--o{ screening_submissions : "contesta"
```

**Cómo leerlo**
- **Una persona, varias fichas:** `people` es la tabla central. De cada persona cuelgan, como máximo, una cuenta (`users`), una ficha de alumno (`students`) y una de empleado (`employees`). Puede tener las dos fichas, o ninguna cuenta. `students`, `employees` y `psychologists` usan como clave primaria el mismo `person_id`.
- **Un psicólogo es un empleado:** `psychologists` extiende a `employees` con relación de cero o uno.
- **El resultado de un instrumento** (`student_assessments`) une alumno, instrumento y psicólogo. Las columnas `appointment_id` y `submission_id` son opcionales:
  - una aplicación en consulta puede nacer de una cita;
  - una importada siempre nace de una respuesta del formulario, y `source = 'Import'` si y solo si hay `submission_id`.
- **Las importaciones** (`screening_imports`) contienen muchas respuestas (`screening_submissions`), y cada respuesta pertenece a un alumno.

---

## 2. Identidad de la plantilla

Las seis tablas del padrón que trae la plantilla del docente, más `psychologists`, que agregó el proyecto sobre `employees` en la Fase 1. Se muestran las columnas principales.

```mermaid
erDiagram
    people {
        uuid id PK
        text first_name
        text last_name
        text second_last_name
        text institutional_email UK "minusculas"
        text curp UK "opcional"
        text rfc UK "opcional"
        date birth_date "opcional"
    }
    users {
        uuid id PK
        uuid person_id FK "unico"
        text username UK
        text password "hash"
        text role "Admin, User o Psychologist"
        bool is_active
    }
    students {
        uuid person_id PK "tambien FK"
        text student_number UK "letra y 8 o 9 digitos"
        uuid program_id FK
        int admission_year
        text curriculum_code "opcional"
        text status "Active, TemporaryLeave, Withdrawn o Graduated"
        bool is_enrolled "solo si Active"
    }
    employees {
        uuid person_id PK "tambien FK"
        text employee_number UK
        uuid department_id FK
        text job_title
        bool is_teacher
        bool is_administrative
        bool is_active
    }
    programs {
        uuid id PK
        text code UK
        text name
        bool is_active
    }
    departments {
        uuid id PK
        text code UK
        text name
        bool is_active
    }
    psychologists {
        uuid person_id PK "tambien FK a employees"
        text license_number "opcional"
        text specialty "opcional"
        bool is_active "independiente del empleado"
    }

    people ||--o| users : "tiene cuenta"
    people ||--o| students : "es alumno"
    people ||--o| employees : "es empleado"
    programs ||--o{ students : "cursan"
    departments ||--o{ employees : "adscribe"
    employees ||--o| psychologists : "es psicologo"
```

**Cómo leerlo**
- Una `people` tiene **cero o una** cuenta, **cero o una** ficha de alumno y **cero o una** de empleado. Las líneas `||--o|` lo indican: exactamente una persona a cero o una ficha.
- Una carrera (`programs`) tiene **muchos** alumnos, y un departamento (`departments`) tiene **muchos** empleados. Cada alumno pertenece a una sola carrera, y cada empleado a un solo departamento.
- El rol `Psychologist` de `users` solo funciona si la persona tiene una ficha vigente en `psychologists`. La base no lo impone, y la API responde 404 si falta.
- **La matrícula** (`student_number`) se valida en el backend; la base solo exige mayúsculas y sin espacios alrededor.

---

## 3. Agenda y citas

```mermaid
erDiagram
    psychologists {
        uuid person_id PK
        bool is_active
    }
    students {
        uuid person_id PK
        text student_number UK
    }
    appointments {
        uuid id PK
        uuid psychologist_id FK
        uuid student_id FK
        timestamptz scheduled_at
        int duration_min "15 a 180"
        text reason
        text status "Scheduled, Completed, Cancelled o NoShow"
        text notes "al cerrar la cita"
        text created_by
    }
    student_assessments {
        uuid id PK
        uuid appointment_id FK "opcional"
    }

    psychologists ||--o{ appointments : "atiende"
    students ||--o{ appointments : "es citado"
    appointments |o--o{ student_assessments : "cita de origen"
```

**Cómo leerlo**
- Cada cita tiene **un** psicólogo y **un** alumno. Un psicólogo o un alumno pueden tener **muchas** citas.
- Una cita puede originar **cero o muchas** aplicaciones de instrumentos. Del otro lado, una aplicación tiene **cero o una** cita de origen, porque las aplicaciones importadas no vienen de una cita.
- **No es una relación de tabla, pero es regla de negocio:** el índice único parcial `uq_appointments_psychologist_slot` impide dos citas **programadas** con el mismo inicio para el mismo psicólogo. Los demás choques de horario, incluido el del alumno, los valida el servicio.

---

## 4. Instrumentos y evaluaciones

```mermaid
erDiagram
    clinical_instruments {
        uuid id PK
        text code UK "GAD7, PHQ9A, CRIES8, ASQA o ASSISTA"
        text name
        int total_items
        int max_score "vacio en ASQA y ASSISTA"
        text instrument_type "Standard, Subscale o Matrix"
        bool is_active
    }
    instrument_items {
        uuid id PK
        uuid instrument_id FK
        int item_number "unico por instrumento"
        text question_text
        text subscale "solo CRIES8"
        bool is_critical_flag "PHQ9A 9 y ASQA 5"
        jsonb response_options
    }
    assist_substances {
        uuid id PK
        text name UK
        int sort_order
    }
    student_assessments {
        uuid id PK
        uuid request_id "unico con el psicologo"
        uuid student_id FK
        uuid instrument_id FK
        uuid psychologist_id FK
        uuid appointment_id FK "opcional"
        uuid submission_id FK "opcional"
        jsonb raw_answers
        jsonb computed_scores
        int total_score "vacio en ASSISTA"
        text risk_level
        bool critical_flag
        text critical_details
        text source "Manual o Import"
        timestamptz applied_at
    }
    students {
        uuid person_id PK
        text student_number UK
    }
    psychologists {
        uuid person_id PK
    }
    appointments {
        uuid id PK
    }
    screening_submissions {
        uuid id PK
    }

    clinical_instruments ||--o{ instrument_items : "tiene reactivos"
    clinical_instruments ||--o{ student_assessments : "se aplica en"
    students ||--o{ student_assessments : "es evaluado en"
    psychologists ||--o{ student_assessments : "aplica o importa"
    appointments |o--o{ student_assessments : "cita de origen"
    screening_submissions |o--o{ student_assessments : "respuesta de origen"
```

**Cómo leerlo**
- Un instrumento tiene **muchos** reactivos (`instrument_items`) y se aplica **muchas** veces. Cada aplicación (`student_assessments`) es de **un** instrumento, **un** alumno y **un** psicólogo.
- `assist_substances` es un catálogo suelto: no tiene clave foránea. Sus nombres se usan como claves dentro del JSON de `raw_answers` y `computed_scores` de ASSIST-A.
- Los resultados (`risk_level`, `critical_flag`, `total_score` y `computed_scores`) **se guardan** al aplicar o importar, y los calcula el backend. El **grupo de atención A/B/C/D no se guarda**: se calcula al consultar.
- `critical_flag` es verdadero cuando se contesta de forma positiva el reactivo marcado con `is_critical_flag` (PHQ-9A reactivo 9 o ASQ-A pregunta 5). En ese caso `critical_details` es obligatorio.
- Una misma tabla guarda las aplicaciones manuales (`source = 'Manual'`, `submission_id` vacío) y las importadas (`source = 'Import'`, con `submission_id`).

---

## 5. Importación y tamizaje

```mermaid
erDiagram
    psychologists {
        uuid person_id PK
    }
    students {
        uuid person_id PK
        text student_number UK
    }
    screening_imports {
        uuid id PK
        uuid psychologist_id FK
        text source "Csv o GoogleSheets, hoy solo Csv"
        text file_name
        text file_sha256 "se guarda, no bloquea"
        int total_rows
        int new_rows
        int duplicate_rows
        int error_rows
        int created_students
        int assessments_created
        int critical_count
        timestamptz imported_at
    }
    screening_submissions {
        uuid id PK
        uuid import_id FK
        uuid student_id FK "unico con submitted_at"
        timestamptz submitted_at "marca temporal del formulario"
        smallint semester "1 a 15"
        int source_row
        bool student_created
    }
    student_assessments {
        uuid id PK
        uuid submission_id FK "opcional"
        uuid student_id FK
        text source "Import en las importadas"
        bool critical_flag
    }
    v_student_latest_screening {
        uuid student_id "una fila por alumno"
        uuid latest_submission_id
        timestamptz latest_submitted_at
        int submissions_count
        bool latest_critical
        bool history_critical "solo aplicaciones importadas"
    }

    psychologists ||--o{ screening_imports : "importa"
    screening_imports ||--o{ screening_submissions : "trae"
    students ||--o{ screening_submissions : "contesta"
    screening_submissions |o--o{ student_assessments : "respuesta de origen"
    screening_submissions ||..o| v_student_latest_screening : "la ultima por alumno"
```

**Cómo leerlo**
- Un psicólogo hace **muchas** importaciones. Cada importación trae **muchas** respuestas del formulario, y cada respuesta pertenece a **un** alumno. Un alumno puede tener muchas respuestas.
- **No se duplica:** la clave única `(student_id, submitted_at)` hace que la misma matrícula con la misma marca temporal se reconozca como "Ya importada".
- Cada respuesta origina **cero o más** aplicaciones, una por instrumento contestado. Si un instrumento no se pudo calificar, la fila se guarda sin esa aplicación.
- `v_student_latest_screening` **no es una tabla**: es una vista que, por cada alumno, devuelve su respuesta más reciente y dos indicadores de alerta crítica. La línea punteada indica que se deriva de `screening_submissions`; también consulta `student_assessments` para las alertas.
- Las alertas críticas de filas **rechazadas** al importar solo se cuentan en `critical_count`; no se guardan como aplicaciones.
- Las respuestas **no** las contesta el alumno dentro del sistema: llegan del Google Form por CSV.

---

## 6. Arquitectura de contenedores

Solo lo que existe en `compose.yaml`. Los puertos `6110` y `6120` son los de esta instalación, fijados en `.env`; por defecto serían `5173` y `7001`.

```mermaid
flowchart LR
    NAV["Navegador del usuario"]

    subgraph HOST["Equipo local - solo 127.0.0.1"]
        CERTS[".docker/certs - certificado HTTPS local"]
        subgraph FE["Contenedor frontend - tecnm-identity-frontend"]
            FEAPP["nginx - aplicacion Vue compilada - puerto interno 443"]
        end
        subgraph BE["Contenedor backend - tecnm-identity-backend"]
            BEAPP["API ASP.NET Core .NET 10 - puerto interno 8081"]
        end
        subgraph DB["Contenedor db - tecnm-identity-postgres"]
            DBAPP["PostgreSQL 15 - base tecnm_identity - puerto 5432 sin publicar"]
        end
        VOL[("Volumen identity_data")]
    end

    NAV -->|"HTTPS 127.0.0.1:6110"| FEAPP
    FEAPP -->|"proxy de /api hacia https://backend:8081"| BEAPP
    NAV -.->|"HTTPS 127.0.0.1:6120 acceso directo, por ejemplo /api/health"| BEAPP
    BEAPP -->|"Npgsql hacia db:5432 por la red data"| DBAPP
    DBAPP --- VOL
    CERTS -.->|"solo lectura"| FEAPP
    CERTS -.->|"solo lectura"| BEAPP
```

**Cómo leerlo**
- **Camino normal:** el navegador solo habla con el frontend (`https://localhost:6110`). El nginx del frontend sirve la aplicación y reenvía lo que empieza con `/api` al backend.
- **Acceso directo:** el backend también publica `127.0.0.1:6120` (línea punteada), que sirve para las pruebas de `scripts/smoke/` y para `GET /api/health`. El frontend y el backend publican **solo** en `127.0.0.1`: no se ven desde otros equipos.
- **Redes de Docker:** `web` conecta frontend y backend. `data` conecta backend y `db` y es **interna**, así que PostgreSQL no se puede alcanzar desde fuera. La base **no publica puerto**: solo el backend la consulta.
- **Orden de arranque y salud:** `db` arranca primero (`pg_isready`); `backend` espera a que `db` esté sano (`/api/health`), y `frontend` espera a `backend`. Los tres tienen `restart: unless-stopped`.
- **Datos:** viven en el volumen `identity_data`. `database.sql` y `seed-development.sql` solo se cargan al crear la base por primera vez. Nunca se usa `docker compose down -v`, porque borra el volumen.
