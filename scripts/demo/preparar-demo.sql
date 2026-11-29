-- Deja la agenda lista para una demo: citas relativas a HOY para psicologo y psicologo2.
-- Se ejecuta con scripts/demo/preparar-demo.sh (que antes hace un respaldo con pg_dump).
--
-- Reglas:
--  * Solo toca citas con la marca created_by = 'script-demo@tecnm.example' y, para la importación en vivo, los 3 alumnos
--    ficticios de docs/templates/tamizaje-demo-en-vivo.csv (correo @demo-en-vivo.invalid). No modifica otros alumnos,
--    tamizajes, importaciones ni aplicaciones, ni las citas que se crearon desde la aplicación.
--  * Se puede repetir: cada corrida borra sus citas anteriores y las vuelve a crear con fechas relativas a hoy.
--  * Si una cita demo ya tiene una aplicación ligada (se aplicó un instrumento desde ella), NO se borra: se avisa.
--  * Una cita nueva que chocaría con otra cita programada (del mismo psicólogo o del mismo alumno) no se crea: se avisa.
--  * Días hábiles: "ayer" y "mañana" saltan sábado y domingo. Hora de Monclova (America/Monterrey).
--  * Todo va en una transacción: si algo falla, no se guarda nada.

\set ON_ERROR_STOP on
BEGIN;

-- 1. Citas demo de corridas anteriores.
DO $$
DECLARE kept integer;
BEGIN
    SELECT count(*) INTO kept
    FROM appointments AS a
    WHERE a.created_by = 'script-demo@tecnm.example'
      AND EXISTS (SELECT 1 FROM student_assessments AS s WHERE s.appointment_id = a.id);
    IF kept > 0 THEN
        RAISE NOTICE 'AVISO: % cita(s) demo tienen una aplicación ligada; se conservan sin cambios.', kept;
    END IF;
END $$;

DELETE FROM appointments AS a
WHERE a.created_by = 'script-demo@tecnm.example'
  AND NOT EXISTS (SELECT 1 FROM student_assessments AS s WHERE s.appointment_id = a.id);

-- 1b. Importación EN VIVO de la demo (docs/templates/tamizaje-demo-en-vivo.csv): se borran los 3 alumnos ficticios
--     de la corrida anterior (correo @demo-en-vivo.invalid y matrícula de la lista) con sus respuestas, aplicaciones
--     importadas y la importación que solo los contenía, para que al importarlo en vivo vuelvan a salir como NUEVOS.
--     Si alguno tiene citas o aplicaciones en consulta (se usó en un ensayo), NO se borra y se avisa.
CREATE TEMP TABLE live_students ON COMMIT DROP AS
SELECT s.person_id,
       EXISTS (SELECT 1 FROM appointments a WHERE a.student_id = s.person_id)
         OR EXISTS (SELECT 1 FROM student_assessments a WHERE a.student_id = s.person_id AND a.source = 'Manual') AS in_use
FROM students s JOIN people p ON p.id = s.person_id
WHERE s.student_number IN ('I26999101', 'N24999102', 'E25999103') AND p.institutional_email LIKE '%@demo-en-vivo.invalid';

DO $$
DECLARE kept integer; removed integer;
BEGIN
    SELECT count(*) FILTER (WHERE in_use), count(*) FILTER (WHERE NOT in_use) INTO kept, removed FROM live_students;
    IF kept > 0 THEN
        RAISE NOTICE 'AVISO: % alumno(s) de la importación en vivo tienen citas o aplicaciones en consulta; no se borran (sus filas del CSV saldrán como respuestas nuevas de un alumno existente).', kept;
    END IF;
    IF removed > 0 THEN
        RAISE NOTICE 'Importación en vivo: se borraron % alumno(s) de la corrida anterior para volver a importarlos como nuevos.', removed;
    END IF;
END $$;

CREATE TEMP TABLE live_imports ON COMMIT DROP AS
SELECT DISTINCT sub.import_id FROM screening_submissions sub
WHERE sub.student_id IN (SELECT person_id FROM live_students WHERE NOT in_use)
  AND NOT EXISTS (SELECT 1 FROM screening_submissions other
                  WHERE other.import_id = sub.import_id
                    AND other.student_id NOT IN (SELECT person_id FROM live_students WHERE NOT in_use));
DELETE FROM student_assessments WHERE student_id IN (SELECT person_id FROM live_students WHERE NOT in_use);
DELETE FROM screening_submissions WHERE student_id IN (SELECT person_id FROM live_students WHERE NOT in_use);
DELETE FROM screening_imports WHERE id IN (SELECT import_id FROM live_imports);
DELETE FROM students WHERE person_id IN (SELECT person_id FROM live_students WHERE NOT in_use);
DELETE FROM people WHERE id IN (SELECT person_id FROM live_students WHERE NOT in_use);

-- 2. Plan de citas. dia: 0 = hoy, -1 = día hábil anterior, 1 = siguiente día hábil, etc.
--    Hoy se usa "relativo" (horas antes o después de la hora actual); los demás días, "hora" fija.
CREATE TEMP TABLE demo_plan (
    psychologist text, student_number text, dia integer, hora time, relativo interval,
    duration_min integer, reason text, status text, notes text
) ON COMMIT DROP;

INSERT INTO demo_plan VALUES
    ('psicologo',  'I20260001', -2, '10:00', NULL,        60, 'Evaluación inicial',                             'Completed', 'Se acordó seguimiento semanal.'),
    ('psicologo',  'N24999002',  -1, '09:00', NULL,        60, 'Entrevista inicial',                             'Cancelled', 'Cancelada por el alumno.'),
    ('psicologo',  'I20240006', -1, '12:00', NULL,        60, 'Seguimiento académico',                          'NoShow',    'No se presentó a la cita.'),
    ('psicologo',  'E25999005',   0, NULL,    '-2 hours',  60, 'Valoración por alerta crítica en el tamizaje',   'Scheduled', NULL),
    ('psicologo',  'M23999004',   0, NULL,    '1 hour',    60, 'Valoración profesional',                         'Scheduled', NULL),
    ('psicologo',  'I22999007',   1, '10:00', NULL,        60, 'Valoración profesional',                         'Scheduled', NULL),
    ('psicologo',  'G26999003',   2, '11:00', NULL,        60, 'Seguimiento',                                    'Scheduled', NULL),
    ('psicologo',  'I20260001',  3, '09:00', NULL,        60, 'Seguimiento',                                    'Scheduled', NULL),
    ('psicologo2', 'M24999010',  -1, '11:00', NULL,        60, 'Psicoeducación y fortalecimiento',               'Completed', NULL),
    ('psicologo2', 'G25999009',   0, NULL,    '-1 hour',   60, 'Valoración por riesgo inmediato en el tamizaje', 'Scheduled', NULL),
    ('psicologo2', 'H24999006',   0, NULL,    '2 hours',   60, 'Primera entrevista',                             'Scheduled', NULL),
    ('psicologo2', 'E23999011',   1, '12:00', NULL,        60, 'Valoración profesional',                         'Scheduled', NULL),
    ('psicologo2', 'N24999013',   2, '10:00', NULL,        60, 'Completar el tamizaje (falta ASQ-A)',            'Scheduled', NULL);

-- 3. Fecha y hora de cada cita del plan.
CREATE TEMP TABLE demo_rows ON COMMIT DROP AS
WITH clock AS (
    SELECT (now() AT TIME ZONE 'America/Monterrey')::date AS today, date_trunc('hour', now()) AS this_hour
),
weekdays AS (
    SELECT day::date AS day FROM clock, generate_series(clock.today - 21, clock.today + 21, interval '1 day') AS day
    WHERE extract(isodow FROM day) < 6
),
numbered AS (
    -- Días hábiles antes de hoy: -1, -2, … ; después de hoy: 1, 2, …
    SELECT day, -row_number() OVER (ORDER BY day DESC) AS n FROM weekdays, clock WHERE day < clock.today
    UNION ALL
    SELECT day, row_number() OVER (ORDER BY day) AS n FROM weekdays, clock WHERE day > clock.today
)
SELECT u.person_id AS psychologist_id, s.person_id AS student_id, p.student_number,
       CASE WHEN p.dia = 0 THEN clock.this_hour + p.relativo
            ELSE (numbered.day + p.hora) AT TIME ZONE 'America/Monterrey' END AS scheduled_at,
       p.duration_min, p.reason, p.status, p.notes
FROM demo_plan AS p
CROSS JOIN clock
JOIN users AS u ON u.username = p.psychologist
JOIN psychologists AS ps ON ps.person_id = u.person_id AND ps.is_active
LEFT JOIN numbered ON numbered.n = p.dia
JOIN students AS s ON s.student_number = p.student_number;

DO $$
DECLARE planned integer; found integer;
BEGIN
    SELECT count(*) INTO planned FROM demo_plan;
    SELECT count(*) INTO found FROM demo_rows;
    IF found < planned THEN
        RAISE NOTICE 'AVISO: % cita(s) del plan no se crean porque falta el alumno o el psicólogo (¿se importó el CSV demo?).', planned - found;
    END IF;
END $$;

-- 4. Insertar, salvo si chocaría con otra cita PROGRAMADA del mismo psicólogo o del mismo alumno
--    (las mismas reglas que valida la Agenda).
WITH inserted AS (
    INSERT INTO appointments (psychologist_id, student_id, scheduled_at, duration_min, reason, status, notes, created_by)
    SELECT r.psychologist_id, r.student_id, r.scheduled_at, r.duration_min, r.reason, r.status, r.notes, 'script-demo@tecnm.example'
    FROM demo_rows AS r
    WHERE NOT EXISTS (
        SELECT 1 FROM appointments AS a
        WHERE a.status = 'Scheduled'
          AND (a.psychologist_id = r.psychologist_id OR a.student_id = r.student_id)
          AND a.scheduled_at < r.scheduled_at + make_interval(mins => r.duration_min)
          AND r.scheduled_at < a.scheduled_at + make_interval(mins => a.duration_min))
    RETURNING 1
)
SELECT count(*) AS citas_demo_creadas FROM inserted \gset
SELECT count(*) AS citas_en_plan FROM demo_rows \gset

-- 5. Comprobación final: ningún choque entre citas programadas (si hay, se deshace todo).
DO $$
DECLARE psych_clashes integer; student_clashes integer;
BEGIN
    SELECT count(*) INTO psych_clashes
    FROM appointments AS a JOIN appointments AS b ON a.id < b.id AND a.psychologist_id = b.psychologist_id
    WHERE a.status = 'Scheduled' AND b.status = 'Scheduled'
      AND a.scheduled_at < b.scheduled_at + make_interval(mins => b.duration_min)
      AND b.scheduled_at < a.scheduled_at + make_interval(mins => a.duration_min);
    SELECT count(*) INTO student_clashes
    FROM appointments AS a JOIN appointments AS b ON a.id < b.id AND a.student_id = b.student_id
    WHERE a.status = 'Scheduled' AND b.status = 'Scheduled'
      AND a.scheduled_at < b.scheduled_at + make_interval(mins => b.duration_min)
      AND b.scheduled_at < a.scheduled_at + make_interval(mins => a.duration_min);
    IF psych_clashes > 0 OR student_clashes > 0 THEN
        RAISE EXCEPTION 'Hay choques de citas programadas (psicólogo: %, alumno: %). No se guardó nada.', psych_clashes, student_clashes;
    END IF;
END $$;

COMMIT;

-- 6. Resumen.
\echo
\echo 'Citas demo creadas en esta corrida:' :citas_demo_creadas 'de' :citas_en_plan
SELECT 'AVISO: ' || (:citas_en_plan - :citas_demo_creadas) || ' cita(s) del plan no se crearon porque chocaban con otra cita programada.' AS aviso
WHERE :citas_en_plan > :citas_demo_creadas;
SELECT u.username AS psicologo,
       to_char(a.scheduled_at AT TIME ZONE 'America/Monterrey', 'Dy DD/MM HH24:MI') AS cuando,
       a.status AS estado, s.student_number AS matricula, a.reason AS motivo
FROM appointments AS a
JOIN users AS u ON u.person_id = a.psychologist_id
JOIN students AS s ON s.person_id = a.student_id
WHERE a.created_by = 'script-demo@tecnm.example'
ORDER BY u.username, a.scheduled_at;
