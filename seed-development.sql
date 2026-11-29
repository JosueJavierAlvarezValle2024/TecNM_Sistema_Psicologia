-- DEVELOPMENT ONLY. Fictional data; shared password: TecNM-Demo-2026!
-- Re-running never resets existing profiles or passwords.
BEGIN;

-- Programs come from database.sql (campus catalog). The campus has no "Sistemas Computacionales";
-- the demo students belong to Ingeniería Informática (IINF). Student number rule: specs/student-number.spec.md.

INSERT INTO departments (id, code, name, is_active) VALUES
    ('40000000-0000-4000-8000-000000000001', 'SISTEMAS', 'Sistemas y Computación', true),
    ('40000000-0000-4000-8000-000000000002', 'ESCOLARES', 'Servicios Escolares', true),
    ('40000000-0000-4000-8000-000000000003', 'PSICOLOGIA', 'Departamento de Psicología', true)
ON CONFLICT DO NOTHING;

INSERT INTO people (id, first_name, last_name, second_last_name, institutional_email, personal_email, birth_date, birth_place, sex, nationality, curp, rfc, phone, mobile_phone, street, address_number, neighborhood, postal_code, city, state, country, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship) VALUES
    ('20000000-0000-4000-8000-000000000001', 'Ana Sofía', 'López', 'García', 'alumno@tecnm.example', 'alumno@correo.example', '2005-03-15', 'Monclova, Coahuila', 'Mujer', 'Mexicana', 'XEXX050315HNEXXX01', 'XEXX050315001', '000-000-0000', '000-000-0001', 'Calle de Prueba', '10', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 1', '000-000-0091', 'Familiar'),
    ('20000000-0000-4000-8000-000000000002', 'Diego', 'Martínez', 'Ruiz', 'alumno.baja@tecnm.example', NULL, '2003-11-02', 'Monclova, Coahuila', 'Hombre', 'Mexicana', NULL, NULL, NULL, '000-000-0002', 'Calle de Prueba', '20', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', NULL, NULL, NULL),
    ('20000000-0000-4000-8000-000000000003', 'Laura', 'Hernández', 'Torres', 'docente@tecnm.example', 'docente@correo.example', '1982-06-20', 'Monclova, Coahuila', 'Mujer', 'Mexicana', 'XEXX820620HNEXXX03', 'XEXX820620003', '000-000-0000', '000-000-0003', 'Calle de Prueba', '30', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 3', '000-000-0093', 'Familiar'),
    ('20000000-0000-4000-8000-000000000004', 'Carlos', 'Sánchez', 'Díaz', 'administrativo@tecnm.example', 'administrativo@correo.example', '1988-02-12', 'Monclova, Coahuila', 'Hombre', 'Mexicana', 'XEXX880212HNEXXX04', 'XEXX880212004', '000-000-0000', '000-000-0004', 'Calle de Prueba', '40', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 4', '000-000-0094', 'Familiar'),
    ('20000000-0000-4000-8000-000000000005', 'Elena', 'Ramírez', 'Flores', 'admin@tecnm.example', 'admin@correo.example', '1985-08-09', 'Monclova, Coahuila', 'Mujer', 'Mexicana', 'XEXX850809HNEXXX05', 'XEXX850809005', '000-000-0000', '000-000-0005', 'Calle de Prueba', '50', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 5', '000-000-0095', 'Familiar'),
    ('20000000-0000-4000-8000-000000000006', 'Alex', 'Moreno', 'Vega', 'mixto@tecnm.example', 'mixto@correo.example', '1996-01-25', 'Monclova, Coahuila', 'No especificado', 'Mexicana', 'XEXX960125HNEXXX06', 'XEXX960125006', '000-000-0000', '000-000-0006', 'Calle de Prueba', '60', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 6', '000-000-0096', 'Familiar'),
    ('20000000-0000-4000-8000-000000000007', 'Patricia', 'Gómez', 'Reyes', 'psicologo@tecnm.example', 'psicologo@correo.example', '1990-04-18', 'Monclova, Coahuila', 'Mujer', 'Mexicana', 'XEXX900418HNEXXX07', 'XEXX900418007', '000-000-0000', '000-000-0007', 'Calle de Prueba', '70', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 7', '000-000-0097', 'Familiar'),
    ('20000000-0000-4000-8000-000000000008', 'Roberto', 'Salinas', 'Cantú', 'psicologo2@tecnm.example', 'psicologo2@correo.example', '1987-09-03', 'Monclova, Coahuila', 'Hombre', 'Mexicana', 'XEXX870903HNEXXX08', 'XEXX870903008', '000-000-0000', '000-000-0008', 'Calle de Prueba', '80', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 8', '000-000-0098', 'Familiar')
ON CONFLICT DO NOTHING;

INSERT INTO students (person_id, student_number, program_id, admission_year, admission_term, generation, modality, curriculum_code, specialty, status, is_enrolled)
SELECT v.person_id::uuid, v.student_number, informatica.id, v.admission_year, v.admission_term, v.generation, v.modality,
       'IINF-2010-220', v.specialty, v.status, v.is_enrolled
FROM (SELECT id FROM programs WHERE code = 'IINF') AS informatica, (VALUES
    ('20000000-0000-4000-8000-000000000001', 'I20260001', 2026, 'Agosto–diciembre', '2026', 'Escolarizada', NULL, 'Active', true),
    ('20000000-0000-4000-8000-000000000002', 'I20220002', 2022, 'Agosto–diciembre', '2022', 'Escolarizada', NULL, 'TemporaryLeave', false),
    ('20000000-0000-4000-8000-000000000006', 'I20240006', 2024, 'Enero–junio', '2024', 'Mixta', 'Desarrollo de software', 'Active', true)
) AS v(person_id, student_number, admission_year, admission_term, generation, modality, specialty, status, is_enrolled)
ON CONFLICT DO NOTHING;

INSERT INTO employees (person_id, employee_number, department_id, job_title, hire_date, is_active, is_teacher, is_administrative, degree, professional_license) VALUES
    ('20000000-0000-4000-8000-000000000003', 'D0003', '40000000-0000-4000-8000-000000000001', 'Docente de tiempo completo', '2010-08-16', true, true, false, 'Maestría en Ciencias de la Computación', 'DEMO-0003'),
    ('20000000-0000-4000-8000-000000000004', 'A0004', '40000000-0000-4000-8000-000000000002', 'Auxiliar de servicios escolares', '2018-02-01', true, false, true, NULL, NULL),
    ('20000000-0000-4000-8000-000000000005', 'A0005', '40000000-0000-4000-8000-000000000002', 'Responsable del padrón institucional', '2015-01-12', true, false, true, NULL, NULL),
    ('20000000-0000-4000-8000-000000000006', 'D0006', '40000000-0000-4000-8000-000000000001', 'Docente y apoyo administrativo', '2021-08-16', true, true, true, 'Ingeniería Informática', 'DEMO-0006'),
    ('20000000-0000-4000-8000-000000000007', 'P0007', '40000000-0000-4000-8000-000000000003', 'Psicóloga institucional', '2019-03-01', true, false, true, 'Maestría en Psicología Clínica', 'PSIC-0007'),
    ('20000000-0000-4000-8000-000000000008', 'P0008', '40000000-0000-4000-8000-000000000003', 'Psicólogo institucional', '2021-08-16', true, false, true, 'Maestría en Orientación Educativa', 'PSIC-0008')
ON CONFLICT DO NOTHING;

INSERT INTO psychologists (person_id, license_number, specialty, is_active) VALUES
    ('20000000-0000-4000-8000-000000000007', 'CED-9876543', 'Psicología clínica infantojuvenil', true),
    ('20000000-0000-4000-8000-000000000008', 'CED-8765432', 'Orientación educativa y vocacional', true)
ON CONFLICT DO NOTHING;

INSERT INTO users (id, person_id, username, password, role, is_active) VALUES
    ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'alumno', 'AQAAAAIAAYagAAAAEID6KV+P5WVNvBw5/kaCp8H+q09TUJkrSrDvQ7UWVSjbu7wflhDkA26HJ1aZhQeCfA==', 'User', true),
    ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'alumno.baja', 'AQAAAAIAAYagAAAAECP+JNFT8ZN301RTiVE6XqZ1VQagaau0C9tdjuNYpvryraRjOTb5wjI+UxS1+xRj5w==', 'User', true),
    ('10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'docente', 'AQAAAAIAAYagAAAAEFpEn0QyTEs/Aqh2VIweMaDXiG/RJgDAWMurahuTSrRC774QNht478pbOsadRvJxTQ==', 'User', true),
    ('10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 'administrativo', 'AQAAAAIAAYagAAAAEFpVMnjeaSBXncsiA6Ymg3/9cmkQBkEokvDKMgjx1+XayL4+7PLHLMyeJyYFf3OgKQ==', 'User', true),
    ('10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000005', 'admin', 'AQAAAAIAAYagAAAAENt7vunkBSkIiczP+JnIM0uzj+gzVo9+nqTszZO3cXjzB30wUj5ksjT6YUB4675G7Q==', 'Admin', true),
    ('10000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000006', 'mixto', 'AQAAAAIAAYagAAAAEDkpjYANBJRyh55THsi9tIFJuGApq/73LXjJDUcmgQmmuljSEtu93bgIZAVeFYUBnw==', 'User', true),
    ('10000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000007', 'psicologo', 'AQAAAAIAAYagAAAAEFpEn0QyTEs/Aqh2VIweMaDXiG/RJgDAWMurahuTSrRC774QNht478pbOsadRvJxTQ==', 'Psychologist', true),
    ('10000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000008', 'psicologo2', 'AQAAAAIAAYagAAAAEFpEn0QyTEs/Aqh2VIweMaDXiG/RJgDAWMurahuTSrRC774QNht478pbOsadRvJxTQ==', 'Psychologist', true)
ON CONFLICT DO NOTHING;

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
