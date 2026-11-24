# Módulo de Citas

Contrato compartido entre backend y frontend (Fase 2). Specs locales: [backend](../backend/Modules/Appointments/specs/appointments.spec.md) y [frontend](../frontend/src/modules/appointments/specs/appointments.spec.md). Reglas transversales de [auth.spec.md](./auth.spec.md) y [psychologists.spec.md](./psychologists.spec.md) aplican sin excepción.

> Estado: **aprobada e implementada**. Las decisiones del final se resolvieron con la opción recomendada.

## Alcance

- Cada psicólogo ve y gestiona **solo sus propias citas** con alumnos.
- Agenda del día, listado con filtros, agendar, cambiar estado y buscar alumnos para agendar.
- Fuera de alcance: notas clínicas, instrumentos, clasificación y expediente (Fases 3 a 5), recordatorios y notificaciones, citas recurrentes, reagendar (se cancela y se crea otra), y turnos u horarios de atención por psicólogo (por ahora cualquier psicólogo puede tener citas a cualquier hora).

## Modelo

Reutiliza lo existente: `psychologists.person_id` (ficha del psicólogo) y `students.person_id` (alumno). Nombre completo desde `people` (mismo `PersonMapping` de People); carrera desde `programs`. Sin tablas nuevas aparte de `appointments`.

```sql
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
```

Diferencias con el plan (sección 5.2), por convención del repo: restricciones con nombre, `NOT NULL` explícitos, índices, y **`reason` obligatorio** (decisión 8). El índice único parcial es solo una red de seguridad contra doble envío y carreras; el choque de horarios se valida en el service (no se usa extensión `btree_gist`).

- `scheduled_at` se guarda en UTC (`timestamptz`).
- `created_by`: correo institucional de la sesión (claim `email` del JWT).
- Se aplica a bases nuevas desde `database.sql` y `seed-development.sql`. En una base existente se aplica con el script aditivo `scripts/migrations/001-appointments.sql` (crea la tabla con `IF NOT EXISTS` y, solo si está vacía, inserta las citas de demo; no toca otras tablas). Se ejecuta con `docker exec -i <contenedor-db> psql -U tecnm_app -d tecnm_identity < scripts/migrations/001-appointments.sql`, de preferencia tras un respaldo con `pg_dump`.

## Reglas de negocio

- El `psychologist_id` sale **siempre de la sesión** (`person_id` del JWT). Ningún endpoint acepta un psicólogo desde el cliente.
- **Varios psicólogos:** cada uno ve y modifica únicamente sus citas. Una cita de otro psicólogo se trata igual que una inexistente (`404`; no se revela que existe) y no aparece en listados, filtros ni mensajes de choque. Un mismo horario puede estar libre para un psicólogo y ocupado para otro: el choque **del psicólogo** se revisa solo contra sus propias citas. Lo único que cruza entre psicólogos es el choque **del alumno**, y se informa con un mensaje genérico que no revela nada de la cita ajena.
- Requiere ficha de psicólogo **vigente** (existe e `is_active = true`). Si no, `404` con "La cuenta no tiene una ficha de psicólogo vigente." (igual que `GET /api/psychologists/me`).
- Zona horaria de la clínica: `America/Monterrey`. "Hoy", los límites de día/semana y la hora de captura se interpretan en esa zona, no en la del servidor (UTC) ni la del navegador.
- Solo se agendan alumnos con `status = 'Active'` (decisión 5).
- No se agenda en el pasado ni fuera de múltiplos de 15 minutos (decisión 4).
- **Sin choques:** no puede haber otra cita `Scheduled` cuyo intervalo `[inicio, inicio + duración)` se traslape con la nueva, en dos casos (decisión 2):
  - **del mismo psicólogo**, y
  - **del mismo alumno, con cualquier psicólogo**: un alumno no puede estar en dos citas a la vez.
  Solo bloquean las citas `Scheduled`; las `Cancelled`, `Completed` y `NoShow` no. Se revisa primero el choque del psicólogo y después el del alumno.
- **Estados** (propuesta, decisión 1): `Scheduled` → `Completed` | `Cancelled` | `NoShow`. Los tres finales no se reabren. `Completed` y `NoShow` solo si la hora de inicio ya pasó; `Cancelled` en cualquier momento.
- **Idempotencia:** pedir el mismo estado que la cita ya tiene devuelve `200` sin cambios. Un envío doble de `POST` produce una sola cita (el segundo falla con `409` por el choque).

## API

Todas bajo `[Authorize(Roles = "Psychologist")]`, DTOs sin entidades EF, textos al usuario en es-MX.

### `GET /api/appointments/today`
Citas de hoy (día calendario en `America/Monterrey`), todos los estados, ordenadas por hora. `200` lista (puede ser vacía).

### `GET /api/appointments?from=yyyy-MM-dd&to=yyyy-MM-dd&status=&studentId=`
Citas propias entre `from` y `to` (ambas inclusive, fechas de la clínica), orden ascendente.
- `from` y `to` obligatorios; `from <= to`; rango máximo 62 días.
- `status` opcional (uno de los cuatro). `studentId` opcional (uuid).
- `400` con filtros inválidos.

### `GET /api/appointments/students?q=texto`
Busca alumnos agendables por matrícula o nombre (sin acentos, sin distinguir mayúsculas). `q` de 2 a 64 caracteres; máximo 10 resultados. Devuelve solo lo necesario (sin CURP, domicilio ni contacto). `400` si `q` es inválido. Vive en este módulo para no alterar el contrato de People (decisión 9).

### `POST /api/appointments`
```
{ studentId: uuid, date: "yyyy-MM-dd", time: "HH:mm", durationMin: 15..180, reason: string 1..500 }
```
La API compone `scheduled_at` en `America/Monterrey`. `201` con `AppointmentResponse`.
- `400` datos inválidos: alumno inexistente o no vigente, fecha u hora inválidas, pasado, minutos no múltiplos de 15, duración fuera de rango, motivo vacío o muy largo.
- `409` choque de horario. El mensaje indica con qué cita choca (la de inicio más temprano si son varias), en hora de la clínica: «Ya tienes una cita de 10:00 a 11:00 con Alex Moreno Vega.». Si el choque solo lo detecta la red de seguridad (envío doble simultáneo), el mensaje es genérico: «Ya tienes una cita en ese horario.». Si el que choca es el **alumno** (tiene otra cita `Scheduled` a esa hora con cualquier psicólogo), el mensaje es siempre «El alumno ya tiene una cita en ese horario.», sin horas ni nombres, para no revelar datos de la cita de otro psicólogo.

### `PATCH /api/appointments/{id}/status`
```
{ status: "Completed" | "Cancelled" | "NoShow", notes?: string 0..1000 }
```
`200` con `AppointmentResponse`.
- `400` estado inválido, `Completed`/`NoShow` antes de la hora, notas muy largas.
- `404` la cita no existe **o no es del psicólogo en sesión** (no se revela cuál).
- `409` la cita ya está cerrada con otro estado.

### DTOs
```
AppointmentResponse {
  id, scheduledAt (ISO 8601 con offset), durationMin, reason, status, notes | null, createdAt,
  student: { personId, studentNumber, name, programName }
}
StudentSearchResult { personId, studentNumber, name, programName }
```

### Códigos
`200` / `201` éxito · `400` datos inválidos · `401` sin sesión o cuenta deshabilitada · `403` rol distinto de `Psychologist` · `404` sin ficha vigente (o cita ajena/inexistente en `PATCH`) · `409` conflicto (choque o cita cerrada).

## Datos de prueba

`seed-development.sql` (y el script de migración): 12 citas demo para `psicologo` con los alumnos `alumno` (Ana Sofía López) y `mixto` (Alex Moreno), con fechas y horas **relativas al momento en que se ejecuta** (zona `America/Monterrey`), nunca fijas:
- Hoy: 2 más temprano que la hora actual y `Scheduled` (para probar "Completada" y "No asistió") y 2 más tarde. Cerca de la medianoche las "más tarde" pueden caer al día siguiente.
- Días pasados: `Completed` (2), `NoShow` (1) y `Cancelled` (1).
- Próximos días: 4 `Scheduled` hasta 6 días adelante.

Se insertan solo si la tabla está vacía. Como las fechas se calculan al ejecutar el seed, con los días pasan al pasado; para renovarlas hay que repetirlo sobre una tabla vacía. `created_by = 'psicologo@tecnm.example'`. Los alumnos con baja temporal (`alumno.baja`) no son agendables.

Hay dos psicólogos demo: `psicologo` (Patricia Gómez Reyes, psicología clínica infantojuvenil) y `psicologo2` (Roberto Salinas Cantú, orientación educativa y vocacional), ambos con la contraseña de desarrollo compartida. Las citas demo son solo de `psicologo`; `psicologo2` empieza con la agenda vacía. En una base existente, `scripts/migrations/002-second-psychologist.sql` agrega al segundo psicólogo sin tocar datos (es idempotente y también se puede ejecutar sobre una base nueva).

## Aceptación

- `psicologo` ve sus citas de hoy; `alumno` y `admin` reciben `403` en todos los endpoints.
- Una cuenta con rol `Psychologist` sin ficha vigente recibe `404`.
- Crear una cita válida devuelve `201` y aparece en `today` o en el listado según su fecha.
- Una cita que se traslapa con otra `Scheduled` devuelve `409` con un mensaje que nombra la cita que choca (horas y alumno); una cancelada no bloquea el horario.
- El mismo alumno no puede tener dos citas `Scheduled` traslapadas, ni con el mismo psicólogo ni con dos psicólogos distintos: el segundo intento devuelve `409` con «El alumno ya tiene una cita en ese horario.» (genérico, sin datos de la otra cita). Cancelar la primera cita libera el horario del alumno y del psicólogo.
- Dos `POST` idénticos seguidos crean una sola cita.
- `PATCH` con el mismo estado devuelve `200`; con una cita cerrada y otro estado, `409`; con una cita de otro psicólogo o inexistente, `404`.
- El buscador no devuelve alumnos dados de baja ni datos sensibles.
- Ningún mensaje devuelve texto crudo de excepciones .NET.

## Decisiones abiertas

Pendientes de aprobación. Entre paréntesis, la opción recomendada que esta propuesta ya usa.

1. **Estados y transiciones:** `Scheduled → Completed | Cancelled | NoShow`, finales sin reabrir; `Completed`/`NoShow` solo tras la hora de inicio.
2. **Choques de horario:** se validan por psicólogo **y por alumno** (el mismo alumno no puede tener dos citas a la misma hora con ningún psicólogo), ignorando las citas que no están `Scheduled`. Resuelto: el choque por alumno devuelve un mensaje genérico, sin revelar la cita de otro psicólogo.
3. **Duración:** 60 min por defecto; el formulario ofrece 30, 45, 60 y 90; la API acepta 15 a 180.
4. **Fechas y horas:** no se agenda en el pasado; la hora debe ser múltiplo de 15 min; sin restricción de horario laboral.
5. **Alumnos agendables:** solo `status = 'Active'`.
6. **Agenda semanal:** lunes a viernes, una columna por día con tarjetas (no cuadrícula por horas); navegación semana anterior, "Hoy" y siguiente.
7. **Cómo llega la tabla a tu base actual:** se agrega a `database.sql` y al seed (bases nuevas) **y** se aplica a la base actual con un script aditivo por `psql`, sin recrear el volumen ni tocar datos existentes. Requiere tu visto bueno antes de ejecutarlo.
8. **Motivo:** obligatorio (1 a 500 caracteres); `notes` es opcional y se captura al cambiar estado.
9. **Buscador de alumnos:** endpoint nuevo `GET /api/appointments/students` en este módulo, en lugar de extender People.
10. **Hora de captura:** el cliente manda `date` y `time` de la clínica y el servidor arma `scheduled_at` en `America/Monterrey`, para no depender de la zona del navegador.
