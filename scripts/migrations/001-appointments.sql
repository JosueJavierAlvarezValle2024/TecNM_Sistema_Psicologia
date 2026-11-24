-- Additive migration for databases created before phase 2. Safe to re-run.
-- Creates `appointments` (same definition as database.sql) and, only if the table is empty,
-- inserts the demo appointments of seed-development.sql. Does not modify existing tables or data.
BEGIN;

CREATE TABLE IF NOT EXISTS appointments (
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

CREATE INDEX IF NOT EXISTS ix_appointments_psychologist_scheduled ON appointments (psychologist_id, scheduled_at);
CREATE INDEX IF NOT EXISTS ix_appointments_student_id ON appointments (student_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_psychologist_slot ON appointments (psychologist_id, scheduled_at) WHERE status = 'Scheduled';

-- Demo appointments, relative to the day this seed runs (clinic time zone America/Monterrey).
-- Today: two earlier than the current hour (to try Completed / NoShow) and two later.
-- Also past days (Completed, NoShow, Cancelled) and upcoming days. Inserted only if the table is empty.
WITH clinic AS (
    SELECT date_trunc('day', now() AT TIME ZONE 'America/Monterrey') AT TIME ZONE 'America/Monterrey' AS day_start,
           date_trunc('hour', now()) AS this_hour
)
INSERT INTO appointments (psychologist_id, student_id, scheduled_at, duration_min, reason, status, notes, created_by)
SELECT '20000000-0000-4000-8000-000000000007'::uuid, v.student_id::uuid, v.scheduled_at, v.duration_min, v.reason, v.status, v.notes,
       'psicologo@tecnm.example'
FROM clinic, LATERAL (VALUES
    ('20000000-0000-4000-8000-000000000001', clinic.this_hour - interval '3 hours', 60, 'Seguimiento por ansiedad ante exámenes', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000006', clinic.this_hour - interval '1 hour', 60, 'Orientación sobre carga académica', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000001', clinic.this_hour + interval '1 hour', 30, 'Revisión del plan de apoyo emocional', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000006', clinic.this_hour + interval '90 minutes', 30, 'Manejo del estrés en proyectos finales', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000001', clinic.day_start - interval '1 day' + interval '10 hours', 60, 'Primera sesión de acompañamiento', 'Completed', 'Se acordó seguimiento semanal.'),
    ('20000000-0000-4000-8000-000000000006', clinic.day_start - interval '1 day' + interval '12 hours', 60, 'Seguimiento académico', 'NoShow', 'No se presentó a la cita.'),
    ('20000000-0000-4000-8000-000000000006', clinic.day_start - interval '2 days' + interval '9 hours', 60, 'Entrevista inicial', 'Cancelled', 'Cancelada por el alumno.'),
    ('20000000-0000-4000-8000-000000000001', clinic.day_start - interval '3 days' + interval '9 hours', 60, 'Evaluación inicial', 'Completed', NULL),
    ('20000000-0000-4000-8000-000000000006', clinic.day_start + interval '1 day' + interval '10 hours', 60, 'Seguimiento de adaptación', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000001', clinic.day_start + interval '2 days' + interval '11 hours', 60, 'Técnicas de relajación', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000006', clinic.day_start + interval '4 days' + interval '9 hours', 60, 'Revisión de avances', 'Scheduled', NULL),
    ('20000000-0000-4000-8000-000000000001', clinic.day_start + interval '6 days' + interval '10 hours', 60, 'Cierre de proceso', 'Scheduled', NULL)
) AS v(student_id, scheduled_at, duration_min, reason, status, notes)
WHERE NOT EXISTS (SELECT 1 FROM appointments);

COMMIT;
