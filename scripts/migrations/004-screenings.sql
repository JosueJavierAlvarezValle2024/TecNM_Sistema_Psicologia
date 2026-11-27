-- Additive migration for phase 3B (screenings imported from Google Forms CSV). Safe to re-run.
-- Adds screening_imports, screening_submissions, the source/submission columns of student_assessments
-- (existing rows become 'Manual'), the view v_student_latest_screening and the campus programs.
-- Does not modify or delete existing data.
BEGIN;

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

-- Campus programs (official TecNM names). ISC already exists in development data.
INSERT INTO programs (code, name) VALUES
    ('IGE', 'Ingeniería en Gestión Empresarial'),
    ('IINF', 'Ingeniería Informática'),
    ('IER', 'Ingeniería en Energías Renovables'),
    ('IIND', 'Ingeniería Industrial'),
    ('IMEC', 'Ingeniería Mecánica'),
    ('IELC', 'Ingeniería Electrónica')
ON CONFLICT (code) DO NOTHING;

COMMIT;
