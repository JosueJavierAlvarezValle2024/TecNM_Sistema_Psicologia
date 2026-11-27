-- Additive migration for databases created before phase 3. Safe to re-run.
-- Creates the clinical instruments catalog (clinical_instruments, instrument_items, assist_substances)
-- and student_assessments (same definition as database.sql), then inserts the official catalog of the
-- 5 instruments. Questions, options, values and cut-off points come verbatim from the plan (section 3).
-- Does not modify existing tables or data.
BEGIN;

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

COMMIT;
