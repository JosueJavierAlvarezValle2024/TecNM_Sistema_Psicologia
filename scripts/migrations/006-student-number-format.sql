-- 006: regla de matrícula (specs/student-number.spec.md): una letra (la de la carrera) + 8 o 9 dígitos.
-- Para una base EXISTENTE. Las bases nuevas ya nacen bien (database.sql + seed-development.sql + CSV demo nuevos).
--
-- ANTES: respaldo con pg_dump fuera del repo (C:\Users\<usuario>\tecnm-backups\). Nunca `docker compose down -v`.
-- Uso (Git Bash):
--   docker exec -i tecnm-identity-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < scripts/migrations/006-student-number-format.sql
--
-- Qué hace (una sola transacción; solo datos, no cambia tablas ni columnas):
--  1. 14 alumnos demo D26000NN -> {letra}{año de ingreso}999{nnn}, y su correo demo a {matrícula}@demo-tamizaje.invalid.
--  2. 3 alumnos del seed (Sistemas Computacionales no existe en el campus) -> Ingeniería Informática, I + mismos dígitos.
--  3. Borra la carrera ISC solo si ya nada la referencia; si algo la referencia, la deja y lo dice.
--     El título profesional de Alex Moreno (seed, employees.degree) pasa de "Ingeniería en Sistemas Computacionales"
--     a "Ingeniería Informática" (se identifica por su persona y el texto viejo).
--  4. Lista las matrículas que sigan sin cumplir la regla (no las cambia).
-- Cada alumno se identifica por su matrícula VIEJA y su NOMBRE (y el demo, además, por su correo demo).
-- Es repetible: si ya se aplicó, no cambia nada. Si encuentra algo inesperado, aborta sin guardar nada.

\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE number_changes (
    old_number text, new_number text, first_name text, last_name text,
    old_email text, new_email text, to_informatica boolean
) ON COMMIT DROP;

INSERT INTO number_changes VALUES
    ('D2600001', 'I25999001', 'Valeria',   'Cantú',       'd2600001@demo-tamizaje.invalid', 'i25999001@demo-tamizaje.invalid', false),
    ('D2600002', 'N24999002', 'Mateo',     'Garza',       'd2600002@demo-tamizaje.invalid', 'n24999002@demo-tamizaje.invalid', false),
    ('D2600003', 'G26999003', 'Camila',    'Treviño',     'd2600003@demo-tamizaje.invalid', 'g26999003@demo-tamizaje.invalid', false),
    ('D2600004', 'M23999004', 'Santiago',  'Villarreal',  'd2600004@demo-tamizaje.invalid', 'm23999004@demo-tamizaje.invalid', false),
    ('D2600005', 'E25999005', 'Regina',    'Elizondo',    'd2600005@demo-tamizaje.invalid', 'e25999005@demo-tamizaje.invalid', false),
    ('D2600006', 'H24999006', 'Emiliano',  'Zertuche',    'd2600006@demo-tamizaje.invalid', 'h24999006@demo-tamizaje.invalid', false),
    ('D2600007', 'I22999007', 'Ximena',    'Siller',      'd2600007@demo-tamizaje.invalid', 'i22999007@demo-tamizaje.invalid', false),
    ('D2600008', 'N26999008', 'Diego',     'Rodríguez',   'd2600008@demo-tamizaje.invalid', 'n26999008@demo-tamizaje.invalid', false),
    ('D2600009', 'G25999009', 'Sofía',     'Martínez',    'd2600009@demo-tamizaje.invalid', 'g25999009@demo-tamizaje.invalid', false),
    ('D2600010', 'M24999010', 'Leonardo',  'Hernández',   'd2600010@demo-tamizaje.invalid', 'm24999010@demo-tamizaje.invalid', false),
    ('D2600011', 'E23999011', 'Renata',    'Ibarra',      'd2600011@demo-tamizaje.invalid', 'e23999011@demo-tamizaje.invalid', false),
    ('D2600012', 'H25999012', 'Gael',      'Saucedo',     'd2600012@demo-tamizaje.invalid', 'h25999012@demo-tamizaje.invalid', false),
    ('D2600013', 'N24999013', 'Andrea',    'Montemayor',  'd2600013@demo-tamizaje.invalid', 'n24999013@demo-tamizaje.invalid', false),
    ('D2600014', 'I26999014', 'Bruno',     'Cárdenas',    'd2600014@demo-tamizaje.invalid', 'i26999014@demo-tamizaje.invalid', false),
    -- Seed de la plantilla: mismos dígitos, letra I; el correo no cambia.
    ('M20260001', 'I20260001', 'Ana Sofía', 'López',      NULL, NULL, true),
    ('M20240006', 'I20240006', 'Alex',      'Moreno',     NULL, NULL, true),
    ('M20220002', 'I20220002', 'Diego',     'Martínez',   NULL, NULL, true);

DO $$
DECLARE
    change record; old_id uuid; old_ok boolean; new_id uuid; new_ok boolean;
    informatica uuid; renamed integer := 0; already integer := 0; absent integer := 0;
    isc uuid; isc_refs integer; invalid_list text;
BEGIN
    SELECT id INTO informatica FROM programs WHERE code = 'IINF';
    IF informatica IS NULL THEN RAISE EXCEPTION 'No existe la carrera IINF (Ingeniería Informática). No se cambió nada.'; END IF;

    FOR change IN SELECT * FROM number_changes LOOP
        SELECT s.person_id, (p.first_name = change.first_name AND p.last_name = change.last_name
                             AND (change.old_email IS NULL OR p.institutional_email = change.old_email))
          INTO old_id, old_ok
          FROM students s JOIN people p ON p.id = s.person_id WHERE s.student_number = change.old_number;
        SELECT s.person_id, (p.first_name = change.first_name AND p.last_name = change.last_name)
          INTO new_id, new_ok
          FROM students s JOIN people p ON p.id = s.person_id WHERE s.student_number = change.new_number;

        IF old_id IS NOT NULL THEN
            IF NOT old_ok THEN
                RAISE EXCEPTION 'La matrícula % no pertenece a % % (o su correo no es el demo). No se cambió nada.',
                    change.old_number, change.first_name, change.last_name;
            END IF;
            IF new_id IS NOT NULL THEN
                RAISE EXCEPTION 'La matrícula nueva % ya está ocupada. No se cambió nada.', change.new_number;
            END IF;
            UPDATE students SET student_number = change.new_number WHERE person_id = old_id;
            IF change.new_email IS NOT NULL THEN
                UPDATE people SET institutional_email = change.new_email WHERE id = old_id;
            END IF;
            IF change.to_informatica THEN
                UPDATE students SET program_id = informatica,
                       curriculum_code = CASE WHEN curriculum_code = 'ISIC-2010-224' THEN 'IINF-2010-220' ELSE curriculum_code END
                 WHERE person_id = old_id;
            END IF;
            renamed := renamed + 1;
        ELSIF new_id IS NOT NULL THEN
            IF NOT new_ok THEN
                RAISE EXCEPTION 'La matrícula nueva % pertenece a otra persona. No se cambió nada.', change.new_number;
            END IF;
            -- Ya aplicada: para el seed, asegura además la carrera (por si se cambió solo la matrícula a mano).
            IF change.to_informatica THEN
                UPDATE students SET program_id = informatica,
                       curriculum_code = CASE WHEN curriculum_code = 'ISIC-2010-224' THEN 'IINF-2010-220' ELSE curriculum_code END
                 WHERE person_id = new_id AND program_id <> informatica;
            END IF;
            already := already + 1;
        ELSE
            absent := absent + 1;  -- El alumno no está en esta base (por ejemplo, no se importó el CSV demo).
        END IF;
    END LOOP;
    RAISE NOTICE 'Matrículas cambiadas: %; ya estaban aplicadas: %; alumnos que no están en esta base: %.', renamed, already, absent;

    UPDATE employees SET degree = 'Ingeniería Informática'
     WHERE person_id = '20000000-0000-4000-8000-000000000006' AND degree = 'Ingeniería en Sistemas Computacionales';
    IF FOUND THEN RAISE NOTICE 'Título de Alex Moreno: Ingeniería en Sistemas Computacionales -> Ingeniería Informática.'; END IF;

    -- Carrera ISC: se borra solo si ya nada la referencia (hoy, solo students.program_id la referencia).
    SELECT id INTO isc FROM programs WHERE code = 'ISC';
    IF isc IS NOT NULL THEN
        SELECT count(*) INTO isc_refs FROM students WHERE program_id = isc;
        IF isc_refs = 0 THEN
            DELETE FROM programs WHERE id = isc;
            RAISE NOTICE 'Carrera ISC (Ingeniería en Sistemas Computacionales) borrada: ya no la referenciaba ningún alumno.';
        ELSE
            RAISE NOTICE 'AVISO: la carrera ISC sigue referenciada por % alumno(s) (students.program_id); NO se borró.', isc_refs;
        END IF;
    ELSE
        RAISE NOTICE 'La carrera ISC no existe en esta base.';
    END IF;

    -- Matrículas que siguen fuera de la regla: solo se informan.
    SELECT string_agg(student_number, ', ' ORDER BY student_number) INTO invalid_list
      FROM students WHERE student_number !~ '^[A-Z][0-9]{8,9}$';
    IF invalid_list IS NULL THEN
        RAISE NOTICE 'Todas las matrículas de la base cumplen la regla.';
    ELSE
        RAISE NOTICE 'AVISO: matrículas que NO cumplen la regla (no se cambiaron; revisar a mano): %', invalid_list;
    END IF;
END $$;

COMMIT;
