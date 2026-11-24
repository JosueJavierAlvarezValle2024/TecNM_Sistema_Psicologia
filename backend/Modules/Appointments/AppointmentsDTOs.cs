namespace TecNM.Api.Modules.Appointments;

// Campos como texto o nulos a propósito: el service valida y responde en es-MX
// en lugar de dejar que el binding devuelva errores genéricos.
public sealed record CreateAppointmentRequest(
    string? StudentId, string? Date, string? Time, int? DurationMin, string? Reason);

public sealed record UpdateAppointmentStatusRequest(string? Status, string? Notes);

public sealed record AppointmentStudentResponse(
    Guid PersonId, string StudentNumber, string Name, string ProgramName);

public sealed record AppointmentResponse(
    Guid Id,
    DateTimeOffset ScheduledAt,
    int DurationMin,
    string Reason,
    string Status,
    string? Notes,
    DateTimeOffset CreatedAt,
    AppointmentStudentResponse Student);

public sealed record StudentSearchResult(
    Guid PersonId, string StudentNumber, string Name, string ProgramName);

public enum ServiceOutcome { Success, NoPsychologistProfile, NotFound, Invalid, Conflict }

public sealed record ServiceResult<T>(ServiceOutcome Outcome, T? Value = default, string? Message = null)
{
    public static ServiceResult<T> Ok(T value) => new(ServiceOutcome.Success, value);
    public static ServiceResult<T> Invalid(string message) => new(ServiceOutcome.Invalid, default, message);
    public static ServiceResult<T> Conflict(string message) => new(ServiceOutcome.Conflict, default, message);
    public static ServiceResult<T> NotFound() => new(ServiceOutcome.NotFound);
    public static ServiceResult<T> NoProfile() => new(ServiceOutcome.NoPsychologistProfile);
}
