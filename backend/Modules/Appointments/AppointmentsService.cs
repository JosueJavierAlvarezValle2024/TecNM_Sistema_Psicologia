using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TecNM.Api.Core.Entities;
using TecNM.Api.Data;
using TecNM.Api.Modules.People;

namespace TecNM.Api.Modules.Appointments;

public sealed class AppointmentsService(TecNMDbContext dbContext)
{
    private const string Scheduled = "Scheduled";
    private const string Completed = "Completed";
    private const string Cancelled = "Cancelled";
    private const string NoShow = "NoShow";
    private const int MaxRangeDays = 62;
    private const int MaxDurationMin = 180;

    private static readonly string[] AllStatuses = [Scheduled, Completed, Cancelled, NoShow];
    private static readonly string[] ClosingStatuses = [Completed, Cancelled, NoShow];

    // Zona horaria de la clínica: "hoy", los rangos y las horas capturadas se interpretan aquí,
    // no en la del servidor (UTC) ni en la del navegador.
    private static readonly TimeZoneInfo ClinicZone = TimeZoneInfo.FindSystemTimeZoneById("America/Monterrey");

    public async Task<ServiceResult<IReadOnlyList<AppointmentResponse>>> GetTodayAsync(
        ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<IReadOnlyList<AppointmentResponse>>.NoProfile();

        var today = ClinicToday();
        return ServiceResult<IReadOnlyList<AppointmentResponse>>.Ok(
            await ListRangeAsync(psychologistId.Value, today, today, null, null, cancellationToken));
    }

    public async Task<ServiceResult<IReadOnlyList<AppointmentResponse>>> ListAsync(
        ClaimsPrincipal principal, string? from, string? to, string? status, string? studentId,
        CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<IReadOnlyList<AppointmentResponse>>.NoProfile();

        if (!TryParseDate(from, out var fromDate) || !TryParseDate(to, out var toDate))
            return ServiceResult<IReadOnlyList<AppointmentResponse>>.Invalid("Indica las fechas «from» y «to» con el formato aaaa-mm-dd.");
        if (fromDate > toDate)
            return ServiceResult<IReadOnlyList<AppointmentResponse>>.Invalid("La fecha inicial no puede ser posterior a la final.");
        if (toDate.DayNumber - fromDate.DayNumber + 1 > MaxRangeDays)
            return ServiceResult<IReadOnlyList<AppointmentResponse>>.Invalid($"El rango de fechas no puede exceder {MaxRangeDays} días.");
        if (status is not null && !AllStatuses.Contains(status))
            return ServiceResult<IReadOnlyList<AppointmentResponse>>.Invalid("El estado indicado no es válido.");

        Guid? studentFilter = null;
        if (studentId is not null)
        {
            if (!Guid.TryParse(studentId, out var parsedStudent))
                return ServiceResult<IReadOnlyList<AppointmentResponse>>.Invalid("El alumno indicado no es válido.");
            studentFilter = parsedStudent;
        }

        return ServiceResult<IReadOnlyList<AppointmentResponse>>.Ok(
            await ListRangeAsync(psychologistId.Value, fromDate, toDate, status, studentFilter, cancellationToken));
    }

    public async Task<ServiceResult<IReadOnlyList<StudentSearchResult>>> SearchStudentsAsync(
        ClaimsPrincipal principal, string? query, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<IReadOnlyList<StudentSearchResult>>.NoProfile();

        var pattern = query is { Length: <= 64 } ? BuildSearchPattern(query) : null;
        if (pattern is null)
            return ServiceResult<IReadOnlyList<StudentSearchResult>>.Invalid("Escribe de 2 a 64 caracteres para buscar un alumno.");

        // Solo alumnos vigentes y solo los datos necesarios para elegirlos.
        var rows = await dbContext.Students.AsNoTracking()
            .Where(item => item.Status == "Active")
            .Where(item => Regex.IsMatch(item.StudentNumber, pattern, RegexOptions.IgnoreCase)
                || Regex.IsMatch(
                    item.Person.FirstName + " " + (item.Person.LastName ?? "") + " " + (item.Person.SecondLastName ?? ""),
                    pattern, RegexOptions.IgnoreCase))
            .OrderBy(item => item.Person.FirstName).ThenBy(item => item.Person.LastName)
            .Take(10)
            .Select(item => new
            {
                item.PersonId, item.StudentNumber, item.Person.FirstName, item.Person.LastName,
                item.Person.SecondLastName, ProgramName = item.Program.Name,
            })
            .ToListAsync(cancellationToken);

        IReadOnlyList<StudentSearchResult> results = rows
            .Select(row => new StudentSearchResult(
                row.PersonId, row.StudentNumber, FullName(row.FirstName, row.LastName, row.SecondLastName), row.ProgramName))
            .ToList();
        return ServiceResult<IReadOnlyList<StudentSearchResult>>.Ok(results);
    }

    public async Task<ServiceResult<AppointmentResponse>> CreateAsync(
        ClaimsPrincipal principal, CreateAppointmentRequest? request, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<AppointmentResponse>.NoProfile();

        if (request is null || !Guid.TryParse(request.StudentId, out var studentId))
            return ServiceResult<AppointmentResponse>.Invalid("Selecciona un alumno válido.");
        if (!TryParseDate(request.Date, out var date))
            return ServiceResult<AppointmentResponse>.Invalid("Indica una fecha válida con el formato aaaa-mm-dd.");
        if (!TimeOnly.TryParseExact(request.Time, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var time))
            return ServiceResult<AppointmentResponse>.Invalid("Indica una hora válida con el formato hh:mm.");
        if (time.Minute % 15 != 0)
            return ServiceResult<AppointmentResponse>.Invalid("La hora debe ser en múltiplos de 15 minutos.");
        if (request.DurationMin is not (>= 15 and <= MaxDurationMin))
            return ServiceResult<AppointmentResponse>.Invalid($"La duración debe ser de 15 a {MaxDurationMin} minutos.");
        var reason = request.Reason?.Trim();
        if (string.IsNullOrEmpty(reason))
            return ServiceResult<AppointmentResponse>.Invalid("Escribe el motivo de la cita.");
        if (reason.Length > 500)
            return ServiceResult<AppointmentResponse>.Invalid("El motivo no puede exceder 500 caracteres.");

        DateTimeOffset start;
        try
        {
            var local = DateTime.SpecifyKind(date.ToDateTime(time), DateTimeKind.Unspecified);
            start = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, ClinicZone), TimeSpan.Zero);
        }
        catch (ArgumentException)
        {
            return ServiceResult<AppointmentResponse>.Invalid("La fecha y hora indicadas no son válidas.");
        }
        if (start < DateTimeOffset.UtcNow)
            return ServiceResult<AppointmentResponse>.Invalid("No se pueden agendar citas en una fecha u hora pasada.");

        var studentAvailable = await dbContext.Students.AsNoTracking()
            .AnyAsync(item => item.PersonId == studentId && item.Status == "Active", cancellationToken);
        if (!studentAvailable)
            return ServiceResult<AppointmentResponse>.Invalid("El alumno seleccionado no está disponible para agendar citas.");

        var durationMin = request.DurationMin.Value;
        var end = start.AddMinutes(durationMin);
        const string genericOverlapMessage = "Ya tienes una cita en ese horario.";
        var overlapping = await FindOverlapAsync(psychologistId.Value, start, end, cancellationToken);
        if (overlapping is not null)
            return ServiceResult<AppointmentResponse>.Conflict(overlapping);

        // Un alumno no puede estar en dos citas a la vez, con ningún psicólogo. Mensaje genérico a propósito:
        // no se revelan datos de la cita de otro psicólogo.
        if (await StudentHasOverlapAsync(studentId, start, end, cancellationToken))
            return ServiceResult<AppointmentResponse>.Conflict("El alumno ya tiene una cita en ese horario.");

        var appointment = new Appointment
        {
            PsychologistId = psychologistId.Value,
            StudentId = studentId,
            ScheduledAt = start,
            DurationMin = durationMin,
            Reason = reason,
            Status = Scheduled,
            CreatedBy = principal.FindFirst("email")?.Value ?? "desconocido",
        };
        dbContext.Appointments.Add(appointment);
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Red de seguridad: doble envío o carrera con el mismo inicio.
            return ServiceResult<AppointmentResponse>.Conflict(genericOverlapMessage);
        }

        return ServiceResult<AppointmentResponse>.Ok(await LoadResponseAsync(appointment.Id, cancellationToken));
    }

    public async Task<ServiceResult<AppointmentResponse>> UpdateStatusAsync(
        ClaimsPrincipal principal, Guid id, UpdateAppointmentStatusRequest? request, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<AppointmentResponse>.NoProfile();

        var newStatus = request?.Status;
        if (newStatus is null || !ClosingStatuses.Contains(newStatus))
            return ServiceResult<AppointmentResponse>.Invalid("El estado indicado no es válido.");
        var notes = request?.Notes?.Trim();
        if (notes is { Length: > 1000 })
            return ServiceResult<AppointmentResponse>.Invalid("Las notas no pueden exceder 1000 caracteres.");

        // Una cita ajena o inexistente se trata igual: no se revela cuál de las dos.
        var appointment = await dbContext.Appointments
            .SingleOrDefaultAsync(item => item.Id == id && item.PsychologistId == psychologistId.Value, cancellationToken);
        if (appointment is null) return ServiceResult<AppointmentResponse>.NotFound();

        if (appointment.Status == newStatus)
            return ServiceResult<AppointmentResponse>.Ok(await LoadResponseAsync(id, cancellationToken));
        if (appointment.Status != Scheduled)
            return ServiceResult<AppointmentResponse>.Conflict("La cita ya fue cerrada y no admite ese cambio.");
        if (newStatus is Completed or NoShow && appointment.ScheduledAt > DateTimeOffset.UtcNow)
            return ServiceResult<AppointmentResponse>.Invalid("No puedes marcar como completada o como no asistida una cita que aún no comienza.");

        appointment.Status = newStatus;
        if (!string.IsNullOrEmpty(notes)) appointment.Notes = notes;
        await dbContext.SaveChangesAsync(cancellationToken);

        return ServiceResult<AppointmentResponse>.Ok(await LoadResponseAsync(id, cancellationToken));
    }

    // Solo psicólogos con ficha vigente (existe e is_active), igual que PsychologistsService.
    private async Task<Guid?> ResolvePsychologistAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(principal.FindFirst("person_id")?.Value, out var personId)) return null;
        var isActive = await dbContext.Psychologists.AsNoTracking()
            .AnyAsync(item => item.PersonId == personId && item.IsActive, cancellationToken);
        return isActive ? personId : null;
    }

    private async Task<IReadOnlyList<AppointmentResponse>> ListRangeAsync(
        Guid psychologistId, DateOnly from, DateOnly to, string? status, Guid? studentId,
        CancellationToken cancellationToken)
    {
        var start = ClinicDayStartUtc(from);
        var end = ClinicDayStartUtc(to.AddDays(1));
        var query = WithStudent()
            .Where(item => item.PsychologistId == psychologistId && item.ScheduledAt >= start && item.ScheduledAt < end);
        if (status is not null) query = query.Where(item => item.Status == status);
        if (studentId is not null) query = query.Where(item => item.StudentId == studentId);

        var items = await query.OrderBy(item => item.ScheduledAt).ToListAsync(cancellationToken);
        return items.Select(ToResponse).ToList();
    }

    // Choque: otra cita Scheduled del psicólogo cuyo intervalo [inicio, fin) se traslapa.
    // Se traen solo las vecinas (la duración máxima es 180 min) y se compara en memoria.
    // Devuelve el mensaje para el usuario, que indica con qué cita choca, o null si no hay choque.
    private async Task<string?> FindOverlapAsync(Guid psychologistId, DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken)
    {
        var earliest = start.AddMinutes(-MaxDurationMin);
        var neighbours = await dbContext.Appointments.AsNoTracking()
            .Where(item => item.PsychologistId == psychologistId && item.Status == Scheduled
                && item.ScheduledAt < end && item.ScheduledAt > earliest)
            .OrderBy(item => item.ScheduledAt)
            .Select(item => new
            {
                item.ScheduledAt, item.DurationMin, item.Student.Person.FirstName,
                item.Student.Person.LastName, item.Student.Person.SecondLastName,
            })
            .ToListAsync(cancellationToken);

        var found = neighbours.FirstOrDefault(item => item.ScheduledAt.AddMinutes(item.DurationMin) > start);
        if (found is null) return null;

        var from = TimeZoneInfo.ConvertTime(found.ScheduledAt, ClinicZone).ToString("HH:mm", CultureInfo.InvariantCulture);
        var to = TimeZoneInfo.ConvertTime(found.ScheduledAt.AddMinutes(found.DurationMin), ClinicZone)
            .ToString("HH:mm", CultureInfo.InvariantCulture);
        return $"Ya tienes una cita de {from} a {to} con {FullName(found.FirstName, found.LastName, found.SecondLastName)}.";
    }

    // Choque por alumno: cualquier cita Scheduled del alumno, de cualquier psicólogo, que se traslape.
    // Las canceladas, completadas y no asistidas no bloquean. Solo se consulta, nunca se devuelve nada de la otra cita.
    private async Task<bool> StudentHasOverlapAsync(Guid studentId, DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken)
    {
        var earliest = start.AddMinutes(-MaxDurationMin);
        var neighbours = await dbContext.Appointments.AsNoTracking()
            .Where(item => item.StudentId == studentId && item.Status == Scheduled
                && item.ScheduledAt < end && item.ScheduledAt > earliest)
            .Select(item => new { item.ScheduledAt, item.DurationMin })
            .ToListAsync(cancellationToken);
        return neighbours.Any(item => item.ScheduledAt.AddMinutes(item.DurationMin) > start);
    }

    // Todas las citas del psicólogo indicado con un alumno, sin rango de fechas (expediente, Fase 5).
    // Cada psicólogo ve solo sus citas: el llamador pasa la ficha vigente del usuario en sesión.
    public async Task<IReadOnlyList<AppointmentResponse>> ListForStudentAsync(
        Guid psychologistId, Guid studentId, CancellationToken cancellationToken)
    {
        var items = await WithStudent()
            .Where(item => item.PsychologistId == psychologistId && item.StudentId == studentId)
            .OrderBy(item => item.ScheduledAt).ThenBy(item => item.Id)
            .ToListAsync(cancellationToken);
        return items.Select(ToResponse).ToList();
    }

    private IQueryable<Appointment> WithStudent() =>
        dbContext.Appointments.AsNoTracking()
            .Include(item => item.Student).ThenInclude(item => item.Person)
            .Include(item => item.Student).ThenInclude(item => item.Program);

    private async Task<AppointmentResponse> LoadResponseAsync(Guid id, CancellationToken cancellationToken) =>
        ToResponse(await WithStudent().SingleAsync(item => item.Id == id, cancellationToken));

    private static AppointmentResponse ToResponse(Appointment item) =>
        new(item.Id, item.ScheduledAt, item.DurationMin, item.Reason, item.Status, item.Notes, item.CreatedAt,
            new AppointmentStudentResponse(
                item.StudentId, item.Student.StudentNumber, PersonMapping.FullName(item.Student.Person), item.Student.Program.Name));

    private static string FullName(string first, string? last, string? second) =>
        string.Join(" ", new[] { first, last, second }.Where(value => !string.IsNullOrWhiteSpace(value)));

    private static DateOnly ClinicToday() =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, ClinicZone).DateTime);

    private static DateTimeOffset ClinicDayStartUtc(DateOnly day)
    {
        var local = DateTime.SpecifyKind(day.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, ClinicZone), TimeSpan.Zero);
    }

    private static bool TryParseDate(string? value, out DateOnly date) =>
        DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

    // Arma una expresión regular que ignora mayúsculas y acentos (López = lopez).
    // Solo conserva letras, números y espacios del texto del usuario, así que no hay inyección de patrón.
    private static string? BuildSearchPattern(string query)
    {
        var decomposed = query.Trim().Normalize(NormalizationForm.FormD);
        var pattern = new StringBuilder();
        var length = 0;
        foreach (var character in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark) continue;
            var lower = char.ToLowerInvariant(character);
            if (lower == ' ')
            {
                if (pattern.Length == 0 || pattern[^1] == ' ') continue;
                pattern.Append(' ');
                continue;
            }
            if (!char.IsAsciiLetterOrDigit(lower)) continue;
            pattern.Append(lower switch
            {
                'a' => "[aAáÁàÀäÄâÂ]",
                'e' => "[eEéÉèÈëËêÊ]",
                'i' => "[iIíÍìÌïÏîÎ]",
                'o' => "[oOóÓòÒöÖôÔ]",
                'u' => "[uUúÚùÙüÜûÛ]",
                'n' => "[nNñÑ]",
                _ => lower.ToString(),
            });
            length++;
        }
        return length >= 2 ? pattern.ToString().TrimEnd() : null;
    }
}
