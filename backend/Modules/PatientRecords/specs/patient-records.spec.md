# PatientRecords (backend, Fase 5)

Contrato: [specs/patient-records.spec.md](../../../../specs/patient-records.spec.md).

- **Endpoint:** `GET /api/patients/{studentId}/record`, solo para `Psychologist` con ficha vigente.
- **De dónde salen los datos** (sin tablas ni lógica de grupo nuevas):
  - `ScreeningsQueryService.LoadStudentDetailAsync`: datos, grupo y "por qué", tamizajes y aplicaciones propias.
  - `AppointmentsService.ListForStudentAsync`: solo las citas propias.
- **Errores:**
  - 404 "No se encontró el alumno." si no existe o si este psicólogo no tiene nada visible de él.
  - 404 con el mensaje de ficha si no hay ficha vigente.
- **`timeline`:** lo más reciente primero. Si dos entradas tienen la misma fecha, se ordenan por tipo (cita, aplicación, tamizaje) y luego por id.
- **Pruebas:** `node scripts/smoke/patient-records-cases.mjs` (R1–R14).
