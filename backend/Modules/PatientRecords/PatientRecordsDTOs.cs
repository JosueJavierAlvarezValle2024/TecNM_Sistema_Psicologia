using TecNM.Api.Modules.Appointments;
using TecNM.Api.Modules.Screenings;

namespace TecNM.Api.Modules.PatientRecords;

// Expediente del alumno (Fase 5, specs/patient-records.spec.md). Solo lectura; se arma con consultas existentes.
public sealed record RecordStudent(
    Guid StudentId, string StudentNumber, string Name, string ProgramName, string InstitutionalEmail, int? LatestSemester);

// Kind: "Screening" (tamizaje importado), "ManualAssessment" (aplicado en consulta) o "Appointment" (cita).
// Solo viene lleno el campo que corresponde al tipo.
public sealed record RecordTimelineItem(
    string Kind, DateTimeOffset At, ScreeningSubmissionItem? Screening, ManualAssessmentItem? Assessment,
    AppointmentResponse? Appointment);

public sealed record PatientRecordResponse(
    RecordStudent Student, StudentClassification Classification, bool HasCriticalAlert,
    IReadOnlyList<RecordTimelineItem> Timeline, DateTimeOffset GeneratedAt, string GeneratedBy);
