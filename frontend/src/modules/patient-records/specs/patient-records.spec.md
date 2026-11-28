# Expediente del alumno (frontend, Fase 5)

Contrato de API y reglas: [specs/patient-records.spec.md](../../../../../specs/patient-records.spec.md). Diseño: [DESIGN.md](../../../../DESIGN.md).

| Archivo | Función |
| --- | --- |
| `types/record.ts` | `PatientRecord`, igual al DTO `PatientRecordResponse`. |
| `api/recordsApi.ts` | `getPatientRecord(id)` llama a `GET /patients/{id}/record`. |
| `views/StudentRecordView.vue` | Pantalla `/screenings/students/:studentId/record` (ruta `student-record`). |
| `components/RecordTimeline.vue` | Una sola línea de tiempo (tamizaje, aplicado en consulta y cita), en el orden que manda el servidor. |
| `utils/exportRecordPdf.ts` | PDF con jsPDF. La librería se descarga solo al exportar. |
| `routes.ts`, `index.ts` | Ruta con `roles: ['Psychologist']` y API pública del módulo. |

- Reutiliza `GroupCard` de tamizajes, `CriticalAlert` y `ScreeningNotice` de aplicaciones, y los badges de estado de la agenda. No calcula grupos ni niveles.
- **Alerta crítica:** va arriba, en rojo, con `role="alert"` y sin botón de cerrar. Debajo va la nota: "Este expediente incluye también las alertas críticas detectadas en las aplicaciones que hiciste en consulta."
- **Estados:**
  - Cargando: `aria-busy` y botones deshabilitados.
  - 404 de alumno inexistente y 404 de ficha no vigente, cada uno con su mensaje.
  - 403: redirige a `/`.
  - 401: lo atiende el interceptor.
  - Red o 5xx: mensaje con "Reintentar".
- **PDF:**
  - "Exportar PDF" se deshabilita mientras genera.
  - Nombre del archivo: `expediente-{matrícula}-{aaaa-mm-dd}.pdf`.
  - Pie en cada página: "Documento confidencial. Resultado de tamizaje, no diagnóstico" y "Página N de M".
  - El rojo de alerta es el `--color-danger-strong` del tema claro, leído de la regla `:root`, así que el código no lleva hex.
