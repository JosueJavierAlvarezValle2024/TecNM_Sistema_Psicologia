-- Canonical PostgreSQL identity schema. Apply to an empty database. No legacy import.

BEGIN;

CREATE TABLE people (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    first_name varchar(100) NOT NULL,
    last_name varchar(100),
    second_last_name varchar(100),
    institutional_email varchar(254) NOT NULL,
    personal_email varchar(254),
    birth_date date,
    birth_place varchar(160),
    sex varchar(30),
    nationality varchar(80),
    curp varchar(18),
    rfc varchar(13),
    phone varchar(30),
    mobile_phone varchar(30),
    street varchar(120),
    address_number varchar(30),
    neighborhood varchar(100),
    postal_code varchar(10),
    city varchar(100),
    state varchar(100),
    country varchar(80),
    emergency_contact_name varchar(160),
    emergency_contact_phone varchar(30),
    emergency_contact_relationship varchar(60),
    CONSTRAINT uq_people_institutional_email UNIQUE (institutional_email),
    CONSTRAINT uq_people_curp UNIQUE (curp),
    CONSTRAINT uq_people_rfc UNIQUE (rfc),
    CONSTRAINT pk_people PRIMARY KEY (id),
    CONSTRAINT ck_people_email CHECK (institutional_email = lower(btrim(institutional_email)) AND institutional_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
    CONSTRAINT ck_people_name CHECK (length(btrim(first_name)) > 0),
    CONSTRAINT ck_people_curp CHECK (curp IS NULL OR curp ~ '^[A-Z0-9]{18}$'),
    CONSTRAINT ck_people_rfc CHECK (rfc IS NULL OR rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$')
);

CREATE TABLE programs (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(30) NOT NULL,
    name varchar(160) NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    CONSTRAINT uq_programs_code UNIQUE (code),
    CONSTRAINT pk_programs PRIMARY KEY (id),
    CONSTRAINT ck_programs_code CHECK (length(btrim(code)) > 0)
);

CREATE TABLE departments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    code varchar(30) NOT NULL,
    name varchar(160) NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    CONSTRAINT uq_departments_code UNIQUE (code),
    CONSTRAINT pk_departments PRIMARY KEY (id),
    CONSTRAINT ck_departments_code CHECK (length(btrim(code)) > 0)
);

CREATE TABLE students (
    person_id uuid NOT NULL,
    student_number varchar(20) NOT NULL,
    program_id uuid NOT NULL,
    admission_year integer NOT NULL,
    admission_term varchar(40),
    generation varchar(30),
    modality varchar(40),
    curriculum_code varchar(50),
    specialty varchar(160),
    status varchar(20) NOT NULL,
    is_enrolled boolean NOT NULL,
    CONSTRAINT uq_students_student_number UNIQUE (student_number),
    CONSTRAINT pk_students PRIMARY KEY (person_id),
    CONSTRAINT ck_students_student_number CHECK (student_number = upper(btrim(student_number)) AND length(student_number) > 0),
    CONSTRAINT ck_students_admission_year CHECK (admission_year BETWEEN 1900 AND 2200),
    CONSTRAINT ck_students_status CHECK (status IN ('Active', 'TemporaryLeave', 'Withdrawn', 'Graduated')),
    CONSTRAINT ck_students_enrollment CHECK (NOT is_enrolled OR status = 'Active'),
    CONSTRAINT fk_students_people FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE RESTRICT,
    CONSTRAINT fk_students_programs FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE RESTRICT
);

CREATE INDEX ix_students_program_id ON students (program_id);

CREATE TABLE employees (
    person_id uuid NOT NULL,
    employee_number varchar(20) NOT NULL,
    department_id uuid NOT NULL,
    job_title varchar(160) NOT NULL,
    hire_date date,
    is_active boolean NOT NULL DEFAULT true,
    is_teacher boolean NOT NULL,
    is_administrative boolean NOT NULL,
    degree varchar(160),
    professional_license varchar(30),
    CONSTRAINT uq_employees_employee_number UNIQUE (employee_number),
    CONSTRAINT pk_employees PRIMARY KEY (person_id),
    CONSTRAINT ck_employees_employee_number CHECK (employee_number = upper(btrim(employee_number)) AND length(employee_number) > 0),
    CONSTRAINT ck_employees_type CHECK (is_teacher OR is_administrative),
    CONSTRAINT fk_employees_people FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE RESTRICT,
    CONSTRAINT fk_employees_departments FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT
);

CREATE INDEX ix_employees_department_id ON employees (department_id);

CREATE TABLE psychologists (
    person_id uuid NOT NULL,
    license_number varchar(30),
    specialty varchar(160),
    is_active boolean NOT NULL DEFAULT true,
    CONSTRAINT pk_psychologists PRIMARY KEY (person_id),
    CONSTRAINT fk_psychologists_employees FOREIGN KEY (person_id) REFERENCES employees(person_id) ON DELETE RESTRICT
);

CREATE TABLE users (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    person_id uuid NOT NULL,
    username varchar(64) NOT NULL,
    password varchar(512) NOT NULL,
    role varchar(16) NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT uq_users_person_id UNIQUE (person_id),
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT ck_users_role CHECK (role IN ('Admin', 'User', 'Psychologist')),
    CONSTRAINT ck_users_username CHECK (username = lower(btrim(username)) AND length(username) > 0),
    CONSTRAINT fk_users_people FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE RESTRICT
);

CREATE TABLE appointments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    psychologist_id uuid NOT NULL,
    student_id uuid NOT NULL,
    scheduled_at timestamptz NOT NULL,
    duration_min integer NOT NULL DEFAULT 60,
    reason text NOT NULL,
    status varchar(20) NOT NULL DEFAULT 'Scheduled',
    notes text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by varchar(254) NOT NULL,
    CONSTRAINT pk_appointments PRIMARY KEY (id),
    CONSTRAINT ck_appointments_status CHECK (status IN ('Scheduled', 'Completed', 'Cancelled', 'NoShow')),
    CONSTRAINT ck_appointments_duration CHECK (duration_min BETWEEN 15 AND 180),
    CONSTRAINT ck_appointments_reason CHECK (length(btrim(reason)) > 0),
    CONSTRAINT fk_appointments_psychologists FOREIGN KEY (psychologist_id) REFERENCES psychologists(person_id) ON DELETE RESTRICT,
    CONSTRAINT fk_appointments_students FOREIGN KEY (student_id) REFERENCES students(person_id) ON DELETE RESTRICT
);

CREATE INDEX ix_appointments_psychologist_scheduled ON appointments (psychologist_id, scheduled_at);
CREATE INDEX ix_appointments_student_id ON appointments (student_id);
CREATE UNIQUE INDEX uq_appointments_psychologist_slot ON appointments (psychologist_id, scheduled_at) WHERE status = 'Scheduled';

-- Phase 3: clinical instruments catalog and assessments (same as scripts/migrations/003-instruments.sql).
CREATE TABLE IF NOT EXISTS clinical_instruments (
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

CREATE TABLE IF NOT EXISTS instrument_items (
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

CREATE TABLE IF NOT EXISTS assist_substances (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name varchar(80) NOT NULL,
    sort_order integer NOT NULL,
    CONSTRAINT pk_assist_substances PRIMARY KEY (id),
    CONSTRAINT uq_assist_substances_name UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS student_assessments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL,
    student_id uuid NOT NULL,
    instrument_id uuid NOT NULL,
    psychologist_id uuid NOT NULL,
    appointment_id uuid,
    raw_answers jsonb NOT NULL,
    computed_scores jsonb NOT NULL,
    total_score integer,
    risk_level varchar(60) NOT NULL,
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

CREATE INDEX IF NOT EXISTS ix_student_assessments_student_applied ON student_assessments (student_id, applied_at);
CREATE INDEX IF NOT EXISTS ix_student_assessments_psychologist_applied ON student_assessments (psychologist_id, applied_at);

-- Catalog of the 5 official instruments (plan, section 3).
INSERT INTO clinical_instruments (code, name, description, population, eval_period, total_items, max_score, instrument_type) VALUES
    ('GAD7', 'GAD-7 — Escala de Ansiedad Generalizada', 'Generalized Anxiety Disorder 7', 'Adolescentes ≥12 años y adultos', 'Últimas 2 semanas', 7, 21, 'Standard'),
    ('PHQ9A', 'PHQ-9A — Cuestionario de Salud del Paciente para Adolescentes', 'Patient Health Questionnaire – Adolescents', 'Adolescentes', 'Últimas 2 semanas', 9, 27, 'Standard'),
    ('CRIES8', 'CRIES-8 — Escala de Impacto de Eventos Revisada para Niños', 'Children''s Revised Impact of Event Scale', 'Niñas, niños y adolescentes', 'Últimos 7 días (después de un evento traumático)', 8, 40, 'Subscale'),
    ('ASQA', 'ASQ-A — Tamizaje de Riesgo Suicida', 'Ask Suicide-Screening Questions – Adolescents', NULL, NULL, 5, NULL, 'Standard'),
    ('ASSISTA', 'ASSIST-A — Tamizaje de Consumo de Sustancias', 'Alcohol, Smoking and Substance Involvement Screening Test – Adolescentes', '12–17 años', 'Vida entera y últimos 3 meses', 7, NULL, 'Matrix')
ON CONFLICT (code) DO NOTHING;

-- Items. response_options is ordered as shown to the user.
WITH frequency AS (
    SELECT '[{"value":0,"label":"Nunca"},{"value":1,"label":"Varios días"},{"value":2,"label":"Más de la mitad de los días"},{"value":3,"label":"Casi todos los días"}]'::jsonb AS options
), cries AS (
    SELECT '[{"value":0,"label":"Nunca"},{"value":1,"label":"Rara vez"},{"value":3,"label":"A veces"},{"value":5,"label":"Muchas veces"}]'::jsonb AS options
), yes_no AS (
    SELECT '[{"value":0,"label":"No"},{"value":1,"label":"Sí"}]'::jsonb AS options
), items (code, item_number, question_text, subscale, is_critical_flag, response_options) AS (
    SELECT 'GAD7', 1, 'Sentirse nervioso(a), ansioso(a) o con los nervios de punta', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'GAD7', 2, 'No poder dejar de preocuparse o no poder controlar la preocupación', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'GAD7', 3, 'Preocuparse demasiado por diferentes cosas', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'GAD7', 4, 'Dificultad para relajarse', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'GAD7', 5, 'Estar tan inquieto(a) que es difícil quedarse quieto(a)', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'GAD7', 6, 'Molestarse o irritarse fácilmente', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'GAD7', 7, 'Sentir miedo como si algo terrible fuera a pasar', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 1, 'Poco interés o placer en hacer las cosas', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 2, 'Sentirte triste, deprimido/a, irritable o sin esperanza', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 3, 'Dificultad para dormir o dormir demasiado', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 4, 'Poco apetito o comer en exceso', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 5, 'Sentirte cansado/a o con poca energía', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 6, 'Sentirte mal contigo mismo/a — sentir que eres un fracaso o que has decepcionado a tu familia', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 7, 'Dificultad para concentrarte (en la escuela, tareas, lectura)', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 8, 'Moverte o hablar tan lento que otros lo notan, o estar muy inquieto/a', NULL, false, frequency.options FROM frequency
    UNION ALL SELECT 'PHQ9A', 9, 'Pensamientos de que sería mejor estar muerto/a o de hacerte daño', NULL, true, frequency.options FROM frequency
    UNION ALL SELECT 'CRIES8', 1, 'Pensé en lo ocurrido aunque no quisiera', 'Intrusion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 2, 'Traté de no pensar en lo ocurrido', 'Evitacion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 3, 'Me vinieron imágenes o recuerdos sin querer', 'Intrusion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 4, 'Me alejé de cosas que me recuerdan lo ocurrido', 'Evitacion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 5, 'Tuve sueños o pesadillas sobre lo ocurrido', 'Intrusion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 6, 'Intenté borrar lo ocurrido de mi mente', 'Evitacion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 7, 'Me sentí mal cuando algo me recordó lo ocurrido', 'Intrusion', false, cries.options FROM cries
    UNION ALL SELECT 'CRIES8', 8, 'Evité hablar de lo ocurrido', 'Evitacion', false, cries.options FROM cries
    UNION ALL SELECT 'ASQA', 1, 'En las últimas semanas, ¿has deseado estar muerto(a) o no despertar?', NULL, false, yes_no.options FROM yes_no
    UNION ALL SELECT 'ASQA', 2, 'En las últimas semanas, ¿has sentido que tú o tu familia estarían mejor si no estuvieras vivo(a)?', NULL, false, yes_no.options FROM yes_no
    UNION ALL SELECT 'ASQA', 3, 'En las últimas semanas, ¿has tenido pensamientos sobre hacerte daño o quitarte la vida?', NULL, false, yes_no.options FROM yes_no
    UNION ALL SELECT 'ASQA', 4, '¿Alguna vez en tu vida has intentado quitarte la vida?', NULL, false, yes_no.options FROM yes_no
    UNION ALL SELECT 'ASQA', 5, 'En este momento, ¿estás pensando en hacerte daño o en quitarte la vida?', NULL, true, yes_no.options FROM yes_no
    UNION ALL SELECT 'ASSISTA', 1, 'Uso alguna vez en la vida', NULL, false, yes_no.options FROM yes_no
    UNION ALL SELECT 'ASSISTA', 2, 'Frecuencia de uso (últimos 3 meses)', NULL, false,
        '[{"value":0,"label":"Nunca"},{"value":2,"label":"1–2 veces"},{"value":3,"label":"Mensual"},{"value":4,"label":"Semanal"},{"value":6,"label":"Diario/casi diario"}]'::jsonb
    UNION ALL SELECT 'ASSISTA', 3, 'Deseo intenso o urgencia de consumo (últimos 3 meses)', NULL, false,
        '[{"value":0,"label":"Nunca"},{"value":3,"label":"1–2 veces"},{"value":4,"label":"Mensual"},{"value":5,"label":"Semanal"},{"value":6,"label":"Diario/casi diario"}]'::jsonb
    UNION ALL SELECT 'ASSISTA', 4, 'Problemas de salud, escolares, sociales o legales (últimos 3 meses)', NULL, false,
        '[{"value":0,"label":"Nunca"},{"value":4,"label":"1–2 veces"},{"value":5,"label":"Mensual"},{"value":6,"label":"Semanal"},{"value":7,"label":"Diario/casi diario"}]'::jsonb
    UNION ALL SELECT 'ASSISTA', 5, 'Incumplimiento de responsabilidades (últimos 3 meses)', NULL, false,
        '[{"value":0,"label":"Nunca"},{"value":5,"label":"1–2 veces"},{"value":6,"label":"Mensual"},{"value":7,"label":"Semanal"},{"value":8,"label":"Diario/casi diario"}]'::jsonb
    UNION ALL SELECT 'ASSISTA', 6, 'Preocupación de terceros', NULL, false,
        '[{"value":0,"label":"No"},{"value":6,"label":"Sí, últimos 3 meses"},{"value":3,"label":"Sí, antes"}]'::jsonb
    UNION ALL SELECT 'ASSISTA', 7, 'Intento fallido de reducir o suspender', NULL, false,
        '[{"value":0,"label":"No"},{"value":6,"label":"Sí, últimos 3 meses"},{"value":3,"label":"Sí, antes"}]'::jsonb
)
INSERT INTO instrument_items (instrument_id, item_number, question_text, subscale, is_critical_flag, response_options, sort_order)
SELECT instrument.id, items.item_number, items.question_text, items.subscale, items.is_critical_flag, items.response_options, items.item_number
FROM items
JOIN clinical_instruments AS instrument ON instrument.code = items.code
ON CONFLICT (instrument_id, item_number) DO NOTHING;

INSERT INTO assist_substances (name, sort_order) VALUES
    ('Tabaco', 1),
    ('Alcohol', 2),
    ('Cannabis', 3),
    ('Cocaína', 4),
    ('Anfetaminas/Estimulantes', 5),
    ('Inhalantes', 6),
    ('Sedantes/Hipnóticos', 7)
ON CONFLICT (name) DO NOTHING;

-- Phase 3B: screenings imported from Google Forms CSV (same as scripts/migrations/004-screenings.sql).
CREATE TABLE IF NOT EXISTS screening_imports (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    psychologist_id uuid NOT NULL,
    source varchar(20) NOT NULL,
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

CREATE INDEX IF NOT EXISTS ix_screening_imports_psychologist_imported ON screening_imports (psychologist_id, imported_at);

CREATE TABLE IF NOT EXISTS screening_submissions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    import_id uuid NOT NULL,
    student_id uuid NOT NULL,
    submitted_at timestamptz NOT NULL,
    semester smallint,
    source_row integer NOT NULL,
    student_created boolean NOT NULL DEFAULT false,
    CONSTRAINT pk_screening_submissions PRIMARY KEY (id),
    CONSTRAINT uq_screening_submissions_key UNIQUE (student_id, submitted_at),
    CONSTRAINT ck_screening_submissions_semester CHECK (semester IS NULL OR semester BETWEEN 1 AND 15),
    CONSTRAINT fk_screening_submissions_imports FOREIGN KEY (import_id) REFERENCES screening_imports(id) ON DELETE RESTRICT,
    CONSTRAINT fk_screening_submissions_students FOREIGN KEY (student_id) REFERENCES students(person_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_screening_submissions_import ON screening_submissions (import_id);
CREATE INDEX IF NOT EXISTS ix_screening_submissions_submitted ON screening_submissions (submitted_at);

-- Origin of each assessment. Rows created before this migration (phase 3) become 'Manual'.
ALTER TABLE student_assessments ADD COLUMN IF NOT EXISTS source varchar(20) NOT NULL DEFAULT 'Manual';
ALTER TABLE student_assessments ADD COLUMN IF NOT EXISTS submission_id uuid;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_student_assessments_source') THEN
        ALTER TABLE student_assessments ADD CONSTRAINT ck_student_assessments_source CHECK (source IN ('Manual', 'Import'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_student_assessments_submission') THEN
        ALTER TABLE student_assessments ADD CONSTRAINT ck_student_assessments_submission CHECK ((source = 'Import') = (submission_id IS NOT NULL));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_student_assessments_submissions') THEN
        ALTER TABLE student_assessments ADD CONSTRAINT fk_student_assessments_submissions
            FOREIGN KEY (submission_id) REFERENCES screening_submissions(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_assessments_submission_instrument
    ON student_assessments (submission_id, instrument_id) WHERE submission_id IS NOT NULL;

-- One row per student with at least one imported submission: the latest one, plus alert flags.
CREATE OR REPLACE VIEW v_student_latest_screening AS
WITH ranked AS (
    SELECT submission.id, submission.student_id, submission.submitted_at, submission.semester, submission.import_id,
           row_number() OVER (PARTITION BY submission.student_id ORDER BY submission.submitted_at DESC, submission.id DESC) AS position,
           count(*) OVER (PARTITION BY submission.student_id) AS submissions_count
    FROM screening_submissions AS submission
)
SELECT ranked.student_id,
       ranked.id AS latest_submission_id,
       ranked.submitted_at AS latest_submitted_at,
       ranked.semester AS latest_semester,
       ranked.import_id AS latest_import_id,
       ranked.submissions_count::integer AS submissions_count,
       EXISTS (SELECT 1 FROM student_assessments AS assessment
               WHERE assessment.submission_id = ranked.id AND assessment.critical_flag) AS latest_critical,
       EXISTS (SELECT 1 FROM student_assessments AS assessment
               WHERE assessment.student_id = ranked.student_id AND assessment.source = 'Import' AND assessment.critical_flag) AS history_critical
FROM ranked
WHERE ranked.position = 1;

-- Campus programs (official TecNM names). The campus has no Sistemas Computacionales (ISC).
INSERT INTO programs (code, name) VALUES
    ('IGE', 'Ingeniería en Gestión Empresarial'),
    ('IINF', 'Ingeniería Informática'),
    ('IER', 'Ingeniería en Energías Renovables'),
    ('IIND', 'Ingeniería Industrial'),
    ('IMEC', 'Ingeniería Mecánica'),
    ('IELC', 'Ingeniería Electrónica')
ON CONFLICT (code) DO NOTHING;

COMMIT;
