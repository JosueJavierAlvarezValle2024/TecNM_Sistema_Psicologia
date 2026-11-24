# Citas (backend)

Contrato: [módulo de citas](../../../../specs/appointments.spec.md).

## Estructura

- `AppointmentsController`: delgado. Rutas `api/appointments`, `[Authorize(Roles = "Psychologist")]`. Traduce el resultado del service a código HTTP.
- `AppointmentsService`: toda la lógica (validación, zona horaria, choques, transiciones de estado). LINQ async sobre EF Core; sin SQL crudo y sin Repository.
- `AppointmentsDTOs`: `CreateAppointmentRequest`, `UpdateAppointmentStatusRequest`, `AppointmentResponse`, `StudentSearchResult`. Nunca se expone la entidad EF.
- `Core/Entities/Appointment.cs` y mapeo en `TecNMDbContext` (`appointments`, nombres `snake_case`, constraints y índices del contrato).

## Reglas de implementación

- `psychologist_id` se toma del claim `person_id`; se verifica ficha vigente (existe e `is_active`) en cada llamada, igual que `PsychologistsService`.
- Zona `America/Monterrey` con `TimeZoneInfo` (la imagen del backend incluye tzdata). "Hoy" y los rangos se convierten a UTC antes de consultar; `scheduled_at` se compone desde `date` + `time` en esa zona.
- Resultado del service con estados tipados (éxito, no encontrado, inválido con mensaje, conflicto); el controller no contiene reglas.
- Choque por alumno: después del choque del psicólogo, se busca otra cita `Scheduled` **del mismo alumno con cualquier psicólogo** con el mismo criterio de traslape (solo vecinas, comparación en memoria; usa `ix_appointments_student_id`). Si existe, `409` con el mensaje genérico «El alumno ya tiene una cita en ese horario.»: nunca se devuelven horas, nombres ni ids de una cita ajena. Las citas no `Scheduled` no bloquean. No hay restricción en la base para este caso (haría falta una restricción de exclusión con `btree_gist`), así que dos envíos exactamente simultáneos de dos psicólogos distintos podrían pasar ambos; se acepta por ser una condición de carrera muy poco probable.
- Choque del psicólogo: existe otra cita `Scheduled` del psicólogo con `inicio < fin_nuevo` y `fin > inicio_nuevo`, calculado en consulta LINQ. Se devuelve el mensaje con la cita que choca (horas en la zona de la clínica y nombre completo del alumno), por ejemplo «Ya tienes una cita de 10:00 a 11:00 con Alex Moreno Vega.». Además, el índice único parcial atrapa la carrera de doble envío: la excepción de unicidad se traduce a `409` con el mensaje genérico «Ya tienes una cita en ese horario.».
- `PATCH`: busca por `id` **y** `psychologist_id` (cita ajena = `404`). Mismo estado = `200` sin escribir.
- Búsqueda de alumnos: `q` normalizado (sin acentos, minúsculas), por matrícula o nombre completo, solo `status = 'Active'`, máximo 10, ordenada por nombre. Sin datos personales sensibles en el DTO.
- Mensajes de error y validación en es-MX; nunca el mensaje crudo de una excepción.
- `created_by` desde el claim `email`.
- Registrar `AppointmentsService` como scoped en `Program.cs`.

## Verificación

`dotnet build backend/TecNM.Api.csproj` y pruebas de humo con `curl` y cookie jar: `200`, `201`, `400`, `401`, `403`, `404` y `409`.
