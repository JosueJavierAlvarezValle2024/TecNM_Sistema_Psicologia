-- DEVELOPMENT ONLY. Fictional data; shared password: TecNM-Demo-2026!
-- Additive migration: adds the second demo psychologist (same rows as seed-development.sql).
-- Safe to re-run (ON CONFLICT DO NOTHING). It does not modify or delete existing data.
BEGIN;

INSERT INTO people (id, first_name, last_name, second_last_name, institutional_email, personal_email, birth_date, birth_place, sex, nationality, curp, rfc, phone, mobile_phone, street, address_number, neighborhood, postal_code, city, state, country, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship) VALUES
    ('20000000-0000-4000-8000-000000000008', 'Roberto', 'Salinas', 'Cantú', 'psicologo2@tecnm.example', 'psicologo2@correo.example', '1987-09-03', 'Monclova, Coahuila', 'Hombre', 'Mexicana', 'XEXX870903HNEXXX08', 'XEXX870903008', '000-000-0000', '000-000-0008', 'Calle de Prueba', '80', 'Colonia Demostración', '25700', 'Monclova', 'Coahuila', 'México', 'Contacto Ficticio 8', '000-000-0098', 'Familiar')
ON CONFLICT DO NOTHING;

INSERT INTO employees (person_id, employee_number, department_id, job_title, hire_date, is_active, is_teacher, is_administrative, degree, professional_license) VALUES
    ('20000000-0000-4000-8000-000000000008', 'P0008', '40000000-0000-4000-8000-000000000003', 'Psicólogo institucional', '2021-08-16', true, false, true, 'Maestría en Orientación Educativa', 'PSIC-0008')
ON CONFLICT DO NOTHING;

INSERT INTO psychologists (person_id, license_number, specialty, is_active) VALUES
    ('20000000-0000-4000-8000-000000000008', 'CED-8765432', 'Orientación educativa y vocacional', true)
ON CONFLICT DO NOTHING;

INSERT INTO users (id, person_id, username, password, role, is_active) VALUES
    ('10000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000008', 'psicologo2', 'AQAAAAIAAYagAAAAEFpEn0QyTEs/Aqh2VIweMaDXiG/RJgDAWMurahuTSrRC774QNht478pbOsadRvJxTQ==', 'Psychologist', true)
ON CONFLICT DO NOTHING;

COMMIT;
