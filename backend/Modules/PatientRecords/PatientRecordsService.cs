using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using TecNM.Api.Data;
using TecNM.Api.Modules.Appointments;
using TecNM.Api.Modules.Screenings;

namespace TecNM.Api.Modules.PatientRecords;

// Expediente: compone lo que ya existe, sin lógica nueva de grupo ni de visibilidad.
// - Datos, grupo y "por qué", tamizajes y aplicaciones en consulta: ScreeningsQueryService (D-2: las manuales, solo las propias).
// - Citas: AppointmentsService, solo las del psicólogo en sesión.
public sealed class PatientRecordsService(
    TecNMDbContext dbContext, ScreeningsQueryService screenings, AppointmentsService appointments)
{
    public const string KindScreening = "Screening";
    public const string KindManual = "ManualAssessment";
    public const string KindAppointment = "Appointment";
    private static readonly string[] KindOrder = [KindAppointment, KindManual, KindScreening];

    public async Task<ServiceResult<PatientRecordResponse>> GetRecordAsync(
        ClaimsPrincipal principal, Guid studentId, CancellationToken cancellationToken)
    {
        var psychologistId = await screenings.ResolveActivePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<PatientRecordResponse>.NoProfile();

        var detail = await screenings.LoadStudentDetailAsync(studentId, psychologistId.Value, cancellationToken);
        if (detail is null) return ServiceResult<PatientRecordResponse>.NotFound();
        var studentAppointments = await appointments.ListForStudentAsync(psychologistId.Value, studentId, cancellationToken);
        // P-3: sin nada visible para este psicólogo (ni tamizaje, ni aplicación propia, ni cita propia) es 404.
        if (detail.Submissions.Count == 0 && detail.ManualAssessments.Count == 0 && studentAppointments.Count == 0)
            return ServiceResult<PatientRecordResponse>.NotFound();

        // P-1 y P-2: una sola línea de tiempo, lo más reciente primero. Empates: tipo y luego id, para un orden estable.
        var timeline = detail.Submissions
            .Select(item => new RecordTimelineItem(KindScreening, item.SubmittedAt, item, null, null))
            .Concat(detail.ManualAssessments.Select(item => new RecordTimelineItem(KindManual, item.AppliedAt, null, item, null)))
            .Concat(studentAppointments.Select(item => new RecordTimelineItem(KindAppointment, item.ScheduledAt, null, null, item)))
            .OrderByDescending(item => item.At)
            .ThenBy(item => Array.IndexOf(KindOrder, item.Kind))
            .ThenBy(item => item.Screening?.Id ?? item.Assessment?.AssessmentId ?? item.Appointment?.Id)
            .ToList();

        var generatedBy = await dbContext.People.AsNoTracking()
            .Where(item => item.Id == psychologistId.Value)
            .Select(item => new { item.FirstName, item.LastName, item.SecondLastName })
            .SingleAsync(cancellationToken);
        var student = new RecordStudent(detail.StudentId, detail.StudentNumber, detail.Name, detail.ProgramName,
            detail.InstitutionalEmail, detail.Submissions.FirstOrDefault()?.Semester);
        // Rule 1 de la Fase 4: toda alerta visible (también del historial y de consulta) aparece como motivo CriticalAlert.
        var hasCritical = detail.Classification.Reasons.Any(reason => reason.Kind == GroupClassifier.Kind_CriticalAlert);
        return ServiceResult<PatientRecordResponse>.Ok(new PatientRecordResponse(student, detail.Classification, hasCritical,
            timeline, DateTimeOffset.UtcNow,
            string.Join(" ", new[] { generatedBy.FirstName, generatedBy.LastName, generatedBy.SecondLastName }
                .Where(value => !string.IsNullOrWhiteSpace(value)))));
    }
}
