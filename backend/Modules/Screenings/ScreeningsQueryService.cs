using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TecNM.Api.Data;
using TecNM.Api.Modules.Appointments;

namespace TecNM.Api.Modules.Screenings;

// Consultas de tamizajes importados (lista, historial del alumno e historial de importaciones). Solo LINQ.
// Los tamizajes importados los ve cualquier psicólogo con ficha vigente (decisión 17);
// las aplicaciones manuales de la Fase 3 siguen siendo solo de quien las aplicó.
public sealed class ScreeningsQueryService(TecNMDbContext dbContext)
{
    private static readonly TimeZoneInfo ClinicZone = TimeZoneInfo.FindSystemTimeZoneById("America/Monterrey");
    private static readonly string[] Sorts = ["recent", "name", "critical", "group"];
    private const string NoGroup = "none";

    public async Task<ServiceResult<PagedResult<ScreeningStudentItem>>> ListAsync(
        ClaimsPrincipal principal, ScreeningListQuery query, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<PagedResult<ScreeningStudentItem>>.NoProfile();
        ServiceResult<PagedResult<ScreeningStudentItem>> Invalid(string message) => ServiceResult<PagedResult<ScreeningStudentItem>>.Invalid(message);

        var page = query.Page ?? 1;
        var limit = query.Limit ?? 20;
        if (page < 1) return Invalid("La página debe ser 1 o mayor.");
        if (limit is < 10 or > 50) return Invalid("El tamaño de página debe ser de 10 a 50.");
        var sort = string.IsNullOrWhiteSpace(query.Sort) ? "recent" : query.Sort.Trim().ToLowerInvariant();
        if (!Sorts.Contains(sort)) return Invalid("El orden indicado no es válido.");

        string? pattern = null;
        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            pattern = query.Q.Length <= 64 ? BuildSearchPattern(query.Q) : null;
            if (pattern is null) return Invalid("Escribe de 2 a 64 caracteres para buscar.");
        }
        string? instrument = null;
        if (!string.IsNullOrWhiteSpace(query.Instrument))
        {
            instrument = query.Instrument.Trim().ToUpperInvariant();
            if (!ScreeningImportService.InstrumentOrder.Contains(instrument)) return Invalid("El instrumento indicado no existe.");
        }
        var level = string.IsNullOrWhiteSpace(query.Level) ? null : query.Level.Trim();
        if (level is not null && instrument is null) return Invalid("Para filtrar por nivel de riesgo, elige también un instrumento.");
        if (level is { Length: > 60 }) return Invalid("El nivel de riesgo indicado no es válido.");
        DateOnly? from = null, to = null;
        if (!string.IsNullOrWhiteSpace(query.From))
        {
            if (!TryParseDate(query.From, out var parsed)) return Invalid("Indica la fecha «desde» con el formato aaaa-mm-dd.");
            from = parsed;
        }
        if (!string.IsNullOrWhiteSpace(query.To))
        {
            if (!TryParseDate(query.To, out var parsed)) return Invalid("Indica la fecha «hasta» con el formato aaaa-mm-dd.");
            to = parsed;
        }
        if (from > to) return Invalid("La fecha «desde» no puede ser posterior a «hasta».");
        // Filtro por grupo de atención (Fase 4): A, B, C, D o none (sin grupo); varios separados por coma.
        HashSet<string>? groups = null;
        if (!string.IsNullOrWhiteSpace(query.Group))
        {
            groups = query.Group.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(value => value.Length == 1 ? value.ToUpperInvariant() : value.ToLowerInvariant()).ToHashSet();
            if (groups.Count == 0 || groups.Any(value => !GroupClassifier.Groups.Contains(value) && value != NoGroup))
                return Invalid("El grupo indicado no es válido. Usa A, B, C, D o none.");
        }

        var rows = dbContext.StudentLatestScreenings.AsNoTracking();
        if (pattern is not null)
            rows = rows.Where(item => Regex.IsMatch(item.Student.StudentNumber, pattern, RegexOptions.IgnoreCase)
                || Regex.IsMatch(
                    item.Student.Person.FirstName + " " + (item.Student.Person.LastName ?? "") + " " + (item.Student.Person.SecondLastName ?? ""),
                    pattern, RegexOptions.IgnoreCase));
        // "Con alertas": de la respuesta más reciente o de cualquier anterior (history_critical incluye ambas).
        if (query.Critical) rows = rows.Where(item => item.HistoryCritical);
        if (instrument is not null)
            rows = rows.Where(item => dbContext.StudentAssessments.Any(assessment => assessment.SubmissionId == item.LatestSubmissionId
                && assessment.Instrument.Code == instrument && (level == null || assessment.RiskLevel == level)));
        if (from is not null)
        {
            var start = ClinicDayStartUtc(from.Value);
            rows = rows.Where(item => item.LatestSubmittedAt >= start);
        }
        if (to is not null)
        {
            var end = ClinicDayStartUtc(to.Value.AddDays(1));
            rows = rows.Where(item => item.LatestSubmittedAt < end);
        }
        if (query.LastImport)
        {
            // Respuestas que agregó MI importación más reciente (decisión 16).
            var lastImportId = await dbContext.ScreeningImports.AsNoTracking()
                .Where(item => item.PsychologistId == psychologistId.Value)
                .OrderByDescending(item => item.ImportedAt)
                .Select(item => (Guid?)item.Id)
                .FirstOrDefaultAsync(cancellationToken);
            if (lastImportId is null)
                return ServiceResult<PagedResult<ScreeningStudentItem>>.Ok(new PagedResult<ScreeningStudentItem>([], page, limit, 0));
            rows = rows.Where(item => dbContext.ScreeningSubmissions.Any(submission => submission.StudentId == item.StudentId
                && submission.ImportId == lastImportId));
        }

        var ordered = sort switch
        {
            "name" => rows.OrderBy(item => item.Student.Person.FirstName).ThenBy(item => item.Student.Person.LastName).ThenBy(item => item.StudentId),
            "critical" => rows.OrderByDescending(item => item.LatestCritical).ThenByDescending(item => item.HistoryCritical)
                .ThenByDescending(item => item.LatestSubmittedAt).ThenBy(item => item.StudentId),
            _ => rows.OrderByDescending(item => item.LatestSubmittedAt).ThenBy(item => item.StudentId),
        };

        // El grupo se calcula al consultar (D-1), en C#, con las aplicaciones que este psicólogo puede ver (D-2).
        // Sin filtro ni orden por grupo, se pagina en la base y solo se calcula la página.
        // Con filtro u orden por grupo, se calcula para todos los alumnos que pasan los demás filtros.
        int total;
        List<Guid> pageIds;
        Dictionary<Guid, StudentClassification> classifications;
        if (groups is null && sort != "group")
        {
            total = await rows.CountAsync(cancellationToken);
            pageIds = await ordered.Skip((page - 1) * limit).Take(limit).Select(item => item.StudentId).ToListAsync(cancellationToken);
            classifications = await ClassifyAsync(pageIds, psychologistId.Value, cancellationToken);
        }
        else
        {
            var allIds = await ordered.Select(item => item.StudentId).ToListAsync(cancellationToken);
            classifications = await ClassifyAsync(allIds, psychologistId.Value, cancellationToken);
            IEnumerable<Guid> selected = allIds;
            if (groups is not null) selected = selected.Where(id => groups.Contains(classifications[id].Group ?? NoGroup));
            // sort=group: D, C, B, A y al final sin grupo; dentro de cada grupo se conserva "lo más reciente primero".
            if (sort == "group") selected = selected.OrderByDescending(id => GroupRank(classifications[id].Group));
            var filtered = selected.ToList();
            total = filtered.Count;
            pageIds = filtered.Skip((page - 1) * limit).Take(limit).ToList();
        }

        var pageRows = (await rows.Where(item => pageIds.Contains(item.StudentId))
            .Select(item => new
            {
                item.StudentId, item.LatestSubmissionId, item.LatestSubmittedAt, item.LatestSemester, item.SubmissionsCount,
                item.LatestCritical, item.HistoryCritical, item.Student.StudentNumber, item.Student.Person.FirstName,
                item.Student.Person.LastName, item.Student.Person.SecondLastName, ProgramName = item.Student.Program.Name,
            })
            .ToListAsync(cancellationToken))
            .OrderBy(item => pageIds.IndexOf(item.StudentId))
            .ToList();

        var latestIds = pageRows.Select(item => (Guid?)item.LatestSubmissionId).ToList();
        var instruments = await LoadInstrumentItemsAsync(latestIds, cancellationToken);
        IReadOnlyList<ScreeningStudentItem> items = pageRows.Select(row => new ScreeningStudentItem(
                row.StudentId, row.StudentNumber, FullName(row.FirstName, row.LastName, row.SecondLastName), row.ProgramName,
                row.LatestSemester, row.LatestSubmittedAt, row.SubmissionsCount, row.LatestCritical, row.HistoryCritical,
                instruments.TryGetValue(row.LatestSubmissionId, out var list) ? list : [], Summary(classifications[row.StudentId])))
            .ToList();
        return ServiceResult<PagedResult<ScreeningStudentItem>>.Ok(new PagedResult<ScreeningStudentItem>(items, page, limit, total));
    }

    public async Task<ServiceResult<ScreeningStudentDetail>> GetStudentAsync(
        ClaimsPrincipal principal, Guid studentId, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<ScreeningStudentDetail>.NoProfile();

        var detail = await LoadStudentDetailAsync(studentId, psychologistId.Value, cancellationToken);
        if (detail is null || (detail.Submissions.Count == 0 && detail.ManualAssessments.Count == 0))
            return ServiceResult<ScreeningStudentDetail>.NotFound();
        return ServiceResult<ScreeningStudentDetail>.Ok(detail);
    }

    // Detalle del alumno con lo que ESTE psicólogo puede ver (Fase 3B + Fase 4). Lo reutiliza el expediente (Fase 5).
    // Devuelve null solo si el alumno no existe; las listas pueden venir vacías.
    public async Task<ScreeningStudentDetail?> LoadStudentDetailAsync(
        Guid studentId, Guid psychologistId, CancellationToken cancellationToken)
    {
        var student = await dbContext.Students.AsNoTracking().Include(item => item.Person).Include(item => item.Program)
            .SingleOrDefaultAsync(item => item.PersonId == studentId, cancellationToken);
        if (student is null) return null;

        var submissions = await dbContext.ScreeningSubmissions.AsNoTracking()
            .Where(item => item.StudentId == studentId)
            .OrderByDescending(item => item.SubmittedAt)
            .Select(item => new { item.Id, item.SubmittedAt, item.Semester, item.Import.ImportedAt, item.Import.PsychologistId })
            .ToListAsync(cancellationToken);
        var manual = await dbContext.StudentAssessments.AsNoTracking()
            .Where(item => item.StudentId == studentId && item.Source == "Manual" && item.PsychologistId == psychologistId)
            .OrderByDescending(item => item.AppliedAt)
            .Select(item => new ManualAssessmentItem(item.Id, item.AppliedAt, item.Instrument.Code, item.RiskLevel, item.TotalScore, item.CriticalFlag))
            .ToListAsync(cancellationToken);
        var names = await LoadNamesAsync(submissions.Select(item => item.PsychologistId).Distinct().ToList(), cancellationToken);
        var instruments = await LoadInstrumentItemsAsync(submissions.Select(item => (Guid?)item.Id).ToList(), cancellationToken);
        var classification = (await ClassifyAsync([studentId], psychologistId, cancellationToken))[studentId];
        var history = submissions.Select(item => new ScreeningSubmissionItem(item.Id, item.SubmittedAt, item.Semester, item.ImportedAt,
                names.GetValueOrDefault(item.PsychologistId, "—"), instruments.TryGetValue(item.Id, out var list) ? list : []))
            .ToList();
        return new ScreeningStudentDetail(student.PersonId, student.StudentNumber,
            FullName(student.Person.FirstName, student.Person.LastName, student.Person.SecondLastName), student.Program.Name,
            student.Person.InstitutionalEmail, history, manual, classification);
    }

    // Contadores del panel (Fase 5). Misma población que la lista (student_latest_screenings) y mismo ClassifyAsync,
    // así cada cifra es igual al total de GET /screenings/students con el filtro correspondiente.
    public async Task<ServiceResult<ScreeningSummary>> SummaryAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<ScreeningSummary>.NoProfile();

        var rows = await dbContext.StudentLatestScreenings.AsNoTracking()
            .Select(item => new { item.StudentId, item.HistoryCritical })
            .ToListAsync(cancellationToken);
        var classifications = await ClassifyAsync(rows.Select(item => item.StudentId).ToList(), psychologistId.Value, cancellationToken);
        var groups = GroupClassifier.Groups.Append(NoGroup).ToDictionary(code => code, _ => 0);
        foreach (var classification in classifications.Values) groups[classification.Group ?? NoGroup]++;
        return ServiceResult<ScreeningSummary>.Ok(new ScreeningSummary(rows.Count, rows.Count(item => item.HistoryCritical), groups));
    }

    // Ficha vigente del psicólogo en sesión (null si no la tiene). Lo reutiliza el expediente (Fase 5).
    public Task<Guid?> ResolveActivePsychologistAsync(ClaimsPrincipal principal, CancellationToken cancellationToken) =>
        ResolvePsychologistAsync(principal, cancellationToken);

    public async Task<ServiceResult<PagedResult<ImportHistoryItem>>> ListImportsAsync(
        ClaimsPrincipal principal, int? page, int? limit, CancellationToken cancellationToken)
    {
        if (await ResolvePsychologistAsync(principal, cancellationToken) is null) return ServiceResult<PagedResult<ImportHistoryItem>>.NoProfile();
        var currentPage = page ?? 1;
        var size = limit ?? 20;
        if (currentPage < 1 || size is < 10 or > 50) return ServiceResult<PagedResult<ImportHistoryItem>>.Invalid("La página debe ser 1 o mayor y su tamaño de 10 a 50.");

        var total = await dbContext.ScreeningImports.CountAsync(cancellationToken);
        var rows = await dbContext.ScreeningImports.AsNoTracking()
            .OrderByDescending(item => item.ImportedAt)
            .Skip((currentPage - 1) * size).Take(size)
            .ToListAsync(cancellationToken);
        var names = await LoadNamesAsync(rows.Select(item => item.PsychologistId).Distinct().ToList(), cancellationToken);
        IReadOnlyList<ImportHistoryItem> items = rows.Select(item => new ImportHistoryItem(item.Id, item.ImportedAt,
                names.GetValueOrDefault(item.PsychologistId, "—"), item.Source, item.FileName, item.TotalRows, item.NewRows,
                item.DuplicateRows, item.ErrorRows, item.CreatedStudents, item.AssessmentsCreated, item.CriticalCount))
            .ToList();
        return ServiceResult<PagedResult<ImportHistoryItem>>.Ok(new PagedResult<ImportHistoryItem>(items, currentPage, size, total));
    }

    // Grupo de atención de cada alumno con sus aplicaciones VISIBLES para este psicólogo (D-2):
    // todas las importadas y las manuales que él aplicó. Las manuales de otros psicólogos no cuentan.
    private async Task<Dictionary<Guid, StudentClassification>> ClassifyAsync(
        List<Guid> studentIds, Guid psychologistId, CancellationToken cancellationToken)
    {
        var facts = await dbContext.StudentAssessments.AsNoTracking()
            .Where(item => studentIds.Contains(item.StudentId) && (item.Source == "Import" || item.PsychologistId == psychologistId))
            .Select(item => new
            {
                item.StudentId, item.Id, item.Instrument.Code, item.RiskLevel, item.TotalScore, item.CriticalFlag, item.AppliedAt, item.Source,
                ComputedScores = item.Instrument.Code == "ASSISTA" ? item.ComputedScores : null,
            })
            .ToListAsync(cancellationToken);
        var substances = await dbContext.AssistSubstances.AsNoTracking().OrderBy(item => item.SortOrder)
            .Select(item => item.Name).ToListAsync(cancellationToken);
        var byStudent = facts.GroupBy(item => item.StudentId).ToDictionary(group => group.Key, group => group
            .Select(item => new AssessmentFact(item.Id, item.Code, item.RiskLevel, item.TotalScore, item.CriticalFlag,
                item.AppliedAt, item.Source, item.ComputedScores))
            .ToList());
        return studentIds.Distinct().ToDictionary(id => id,
            id => GroupClassifier.Classify(byStudent.TryGetValue(id, out var list) ? list : [], substances));
    }

    private static GroupSummary Summary(StudentClassification classification) =>
        new(classification.Group, classification.Label, classification.Incomplete, classification.Missing);

    private static int GroupRank(string? group) => group is null ? 0 : Array.IndexOf(GroupClassifier.Groups, group) + 1;

    // Aplicaciones de cada respuesta, en el orden del catálogo.
    private async Task<Dictionary<Guid, IReadOnlyList<ScreeningInstrumentItem>>> LoadInstrumentItemsAsync(
        List<Guid?> submissionIds, CancellationToken cancellationToken)
    {
        var rows = await dbContext.StudentAssessments.AsNoTracking()
            .Where(item => submissionIds.Contains(item.SubmissionId))
            .Select(item => new { SubmissionId = item.SubmissionId!.Value, item.Instrument.Code, item.RiskLevel, item.TotalScore, item.CriticalFlag, item.Id })
            .ToListAsync(cancellationToken);
        return rows.GroupBy(item => item.SubmissionId).ToDictionary(
            group => group.Key,
            group => (IReadOnlyList<ScreeningInstrumentItem>)group
                .OrderBy(item => Array.IndexOf(ScreeningImportService.InstrumentOrder, item.Code))
                .Select(item => new ScreeningInstrumentItem(item.Code, item.RiskLevel, item.TotalScore, item.CriticalFlag, item.Id))
                .ToList());
    }

    private async Task<Dictionary<Guid, string>> LoadNamesAsync(List<Guid> personIds, CancellationToken cancellationToken) =>
        (await dbContext.People.AsNoTracking().Where(item => personIds.Contains(item.Id))
            .Select(item => new { item.Id, item.FirstName, item.LastName, item.SecondLastName }).ToListAsync(cancellationToken))
        .ToDictionary(item => item.Id, item => FullName(item.FirstName, item.LastName, item.SecondLastName));

    private async Task<Guid?> ResolvePsychologistAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(principal.FindFirst("person_id")?.Value, out var personId)) return null;
        var isActive = await dbContext.Psychologists.AsNoTracking()
            .AnyAsync(item => item.PersonId == personId && item.IsActive, cancellationToken);
        return isActive ? personId : null;
    }

    private static string FullName(string first, string? last, string? second) =>
        string.Join(" ", new[] { first, last, second }.Where(value => !string.IsNullOrWhiteSpace(value)));

    private static bool TryParseDate(string value, out DateOnly date) =>
        DateOnly.TryParseExact(value.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

    private static DateTimeOffset ClinicDayStartUtc(DateOnly day)
    {
        var local = DateTime.SpecifyKind(day.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, ClinicZone), TimeSpan.Zero);
    }

    // Misma búsqueda sin acentos que el buscador de alumnos de la agenda (copia: aquella es privada de la Fase 2).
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
