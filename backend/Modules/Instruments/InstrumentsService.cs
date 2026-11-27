using System.Security.Claims;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TecNM.Api.Core.Entities;
using TecNM.Api.Data;
using TecNM.Api.Modules.Appointments;
using TecNM.Api.Modules.People;

namespace TecNM.Api.Modules.Instruments;

public sealed class InstrumentsService(TecNMDbContext dbContext, ScoringService scoringService)
{
    private const string Assist = AssessmentAnswerValidator.Assist;
    private const string Cries8 = AssessmentAnswerValidator.Cries8;
    private const int AssistMaxPerSubstance = 39;
    private const int CriesSubscaleMax = 20;
    private const int RecentLimit = 20;

    private static readonly string[] FunctionalLabels = ["Nada", "Algo", "Muy", "Extremadamente"];

    public async Task<ServiceResult<IReadOnlyList<InstrumentSummary>>> GetCatalogAsync(
        ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (await ResolvePsychologistAsync(principal, cancellationToken) is null)
            return ServiceResult<IReadOnlyList<InstrumentSummary>>.NoProfile();

        var rows = await dbContext.ClinicalInstruments.AsNoTracking()
            .Where(item => item.IsActive)
            .ToListAsync(cancellationToken);
        IReadOnlyList<InstrumentSummary> result = rows
            .OrderBy(item => CatalogOrder(item.Code))
            .Select(item => new InstrumentSummary(item.Code, item.Name, item.Description, item.Population,
                item.EvalPeriod, item.InstrumentType, item.TotalItems, item.MaxScore))
            .ToList();
        return ServiceResult<IReadOnlyList<InstrumentSummary>>.Ok(result);
    }

    public async Task<ServiceResult<InstrumentDetail>> GetDetailAsync(
        ClaimsPrincipal principal, string code, CancellationToken cancellationToken)
    {
        if (await ResolvePsychologistAsync(principal, cancellationToken) is null)
            return ServiceResult<InstrumentDetail>.NoProfile();

        var instrument = await LoadInstrumentAsync(code, cancellationToken);
        if (instrument is null) return ServiceResult<InstrumentDetail>.NotFound();

        var substances = instrument.Code == Assist ? await LoadSubstancesAsync(cancellationToken) : [];
        return ServiceResult<InstrumentDetail>.Ok(new InstrumentDetail(
            instrument.Code, instrument.Name, instrument.Description, instrument.Population, instrument.EvalPeriod,
            instrument.InstrumentType, instrument.TotalItems, instrument.MaxScore,
            instrument.Items.OrderBy(item => item.SortOrder)
                .Select(item => new InstrumentItemResponse(item.ItemNumber, item.QuestionText, item.Subscale,
                    item.IsCriticalFlag, ParseOptions(item.ResponseOptions)))
                .ToList(),
            substances.Select(item => new SubstanceResponse(item.Name, item.SortOrder)).ToList()));
    }

    public async Task<ServiceResult<ApplyOutcome>> ApplyAsync(
        ClaimsPrincipal principal, ApplyAssessmentRequest? request, CancellationToken cancellationToken)
    {
        // 1. Ficha vigente.
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<ApplyOutcome>.NoProfile();

        // 2. Reintento idempotente: el mismo requestId devuelve la aplicación ya guardada.
        if (request is null || !Guid.TryParse(request.RequestId, out var requestId))
            return ServiceResult<ApplyOutcome>.Invalid("Falta el identificador de la solicitud.");
        var existingId = await FindByRequestAsync(psychologistId.Value, requestId, cancellationToken);
        if (existingId is not null)
            return ServiceResult<ApplyOutcome>.Ok(new ApplyOutcome(await LoadResponseAsync(existingId.Value, cancellationToken), false));

        // 3. Instrumento.
        var instrument = string.IsNullOrWhiteSpace(request.InstrumentCode)
            ? null
            : await LoadInstrumentAsync(request.InstrumentCode, cancellationToken);
        if (instrument is null) return ServiceResult<ApplyOutcome>.Invalid("El instrumento indicado no existe.");

        // 4. Alumno vigente.
        if (!Guid.TryParse(request.StudentId, out var studentId)
            || !await dbContext.Students.AsNoTracking().AnyAsync(item => item.PersonId == studentId && item.Status == "Active", cancellationToken))
            return ServiceResult<ApplyOutcome>.Invalid("El alumno seleccionado no está disponible para evaluación.");

        // 5. Cita opcional: del mismo psicólogo y del mismo alumno, no cancelada. No se revela si existe.
        Guid? appointmentId = null;
        if (!string.IsNullOrWhiteSpace(request.AppointmentId))
        {
            if (!Guid.TryParse(request.AppointmentId, out var parsedAppointment)
                || !await dbContext.Appointments.AsNoTracking().AnyAsync(item => item.Id == parsedAppointment
                    && item.PsychologistId == psychologistId.Value && item.StudentId == studentId
                    && item.Status != "Cancelled", cancellationToken))
                return ServiceResult<ApplyOutcome>.Invalid("La cita indicada no es válida.");
            appointmentId = parsedAppointment;
        }

        // 6. Respuestas y campos adicionales (validador compartido con la importación de tamizajes).
        var substancesCatalog = instrument.Code == Assist ? await LoadSubstancesAsync(cancellationToken) : [];
        var error = AssessmentAnswerValidator.Validate(instrument, substancesCatalog,
            new AnswerInput(request.Answers, request.SubstanceAnswers, request.FunctionalDifficulty, request.TraumaticEvent, request.Notes),
            out var validated);
        if (error is not null) return ServiceResult<ApplyOutcome>.Invalid(error);

        // 7. Cálculo (solo en el servidor) y guardado.
        var scoring = scoringService.Score(instrument.Code, validated.Standard, validated.Substances);
        var assessment = new StudentAssessment
        {
            RequestId = requestId,
            StudentId = studentId,
            InstrumentId = instrument.Id,
            PsychologistId = psychologistId.Value,
            AppointmentId = appointmentId,
            RawAnswers = AssessmentAnswerValidator.BuildRawAnswers(instrument.Code, validated),
            ComputedScores = scoring.ComputedScoresJson,
            TotalScore = scoring.TotalScore,
            RiskLevel = scoring.RiskLevel,
            CriticalFlag = scoring.CriticalFlag,
            CriticalDetails = scoring.CriticalDetails,
            TraumaticEvent = validated.TraumaticEvent,
            Notes = validated.Notes,
            CreatedBy = principal.FindFirst("email")?.Value ?? "desconocido",
            Source = "Manual",
        };
        dbContext.StudentAssessments.Add(assessment);
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // 8. Dos envíos simultáneos con el mismo requestId: gana el primero y se devuelve ese.
            dbContext.Entry(assessment).State = EntityState.Detached;
            var winnerId = await FindByRequestAsync(psychologistId.Value, requestId, cancellationToken);
            if (winnerId is null) throw;
            return ServiceResult<ApplyOutcome>.Ok(new ApplyOutcome(await LoadResponseAsync(winnerId.Value, cancellationToken), false));
        }

        return ServiceResult<ApplyOutcome>.Ok(new ApplyOutcome(await LoadResponseAsync(assessment.Id, cancellationToken), true));
    }

    public async Task<ServiceResult<AssessmentResponse>> GetAsync(
        ClaimsPrincipal principal, Guid id, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<AssessmentResponse>.NoProfile();

        // Manual: solo quien la aplicó (una ajena se trata igual que una inexistente).
        // Importada (tamizaje del formulario del departamento): cualquier psicólogo con ficha vigente.
        var exists = await dbContext.StudentAssessments.AsNoTracking()
            .AnyAsync(item => item.Id == id && (item.PsychologistId == psychologistId.Value || item.Source == "Import"), cancellationToken);
        return exists
            ? ServiceResult<AssessmentResponse>.Ok(await LoadResponseAsync(id, cancellationToken))
            : ServiceResult<AssessmentResponse>.NotFound();
    }

    public async Task<ServiceResult<IReadOnlyList<AssessmentSummary>>> GetRecentAsync(
        ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<IReadOnlyList<AssessmentSummary>>.NoProfile();

        var rows = await dbContext.StudentAssessments.AsNoTracking()
            // Solo las aplicadas en consulta: las importadas tienen su propia lista (Tamizajes).
            .Where(item => item.PsychologistId == psychologistId.Value && item.Source == "Manual")
            .OrderByDescending(item => item.AppliedAt)
            .Take(RecentLimit)
            .Select(item => new
            {
                item.Id, item.AppliedAt, item.Instrument.Code, InstrumentName = item.Instrument.Name,
                item.Student.Person.FirstName, item.Student.Person.LastName, item.Student.Person.SecondLastName,
                item.Student.StudentNumber, item.RiskLevel, item.CriticalFlag,
            })
            .ToListAsync(cancellationToken);
        IReadOnlyList<AssessmentSummary> result = rows
            .Select(row => new AssessmentSummary(row.Id, row.AppliedAt, row.Code, row.InstrumentName,
                FullName(row.FirstName, row.LastName, row.SecondLastName), row.StudentNumber, row.RiskLevel, row.CriticalFlag))
            .ToList();
        return ServiceResult<IReadOnlyList<AssessmentSummary>>.Ok(result);
    }

    private async Task<AssessmentResponse> LoadResponseAsync(Guid id, CancellationToken cancellationToken)
    {
        var item = await dbContext.StudentAssessments.AsNoTracking()
            .Include(entry => entry.Instrument).ThenInclude(entry => entry.Items)
            .Include(entry => entry.Student).ThenInclude(entry => entry.Person)
            .Include(entry => entry.Student).ThenInclude(entry => entry.Program)
            .Include(entry => entry.Submission)
            .SingleAsync(entry => entry.Id == id, cancellationToken);
        // Importadas: quién importó (nombre del psicólogo), para el aviso de origen.
        string? importedBy = null;
        if (item.Source == "Import")
        {
            var person = await dbContext.People.AsNoTracking().Where(entry => entry.Id == item.PsychologistId).SingleOrDefaultAsync(cancellationToken);
            importedBy = person is null ? null : PersonMapping.FullName(person);
        }
        var instrument = item.Instrument;
        var items = instrument.Items.OrderBy(entry => entry.SortOrder).ToList();
        using var raw = JsonDocument.Parse(item.RawAnswers);
        using var computed = JsonDocument.Parse(item.ComputedScores);

        var answers = new List<AnswerResponse>();
        var subscales = new List<SubscaleResponse>();
        var substances = new List<SubstanceScoreResponse>();
        ResponseOption? functional = null;

        if (instrument.Code == Assist)
        {
            foreach (var substance in await LoadSubstancesAsync(cancellationToken))
            {
                if (raw.RootElement.TryGetProperty(substance.Name, out var responses))
                    answers.AddRange(items
                        .Where(entry => responses.TryGetProperty($"P{entry.ItemNumber}", out _))
                        .Select(entry => ToAnswer(entry, responses.GetProperty($"P{entry.ItemNumber}").GetInt32(), substance.Name)));
                if (computed.RootElement.TryGetProperty(substance.Name, out var score))
                {
                    var level = score.GetProperty("level").GetString()!;
                    substances.Add(new SubstanceScoreResponse(substance.Name, level != ScoringService.AssistNoUse,
                        score.GetProperty("score").GetInt32(), AssistMaxPerSubstance, level));
                }
            }
        }
        else
        {
            answers.AddRange(items
                .Where(entry => raw.RootElement.TryGetProperty(entry.ItemNumber.ToString(), out _))
                .Select(entry => ToAnswer(entry, raw.RootElement.GetProperty(entry.ItemNumber.ToString()).GetInt32(), null)));
            if (raw.RootElement.TryGetProperty("functional", out var functionalValue))
            {
                var value = functionalValue.GetInt32();
                functional = new ResponseOption(value, FunctionalLabels[value]);
            }
            if (instrument.Code == Cries8)
            {
                subscales.Add(new SubscaleResponse("Intrusión", computed.RootElement.GetProperty("intrusion").GetInt32(), CriesSubscaleMax));
                subscales.Add(new SubscaleResponse("Evitación", computed.RootElement.GetProperty("evitacion").GetInt32(), CriesSubscaleMax));
            }
        }

        return new AssessmentResponse(
            item.Id, item.AppliedAt,
            new AssessmentInstrumentResponse(instrument.Code, instrument.Name, instrument.InstrumentType, instrument.MaxScore),
            new AssessmentStudentResponse(item.StudentId, item.Student.StudentNumber, PersonMapping.FullName(item.Student.Person), item.Student.Program.Name),
            item.AppointmentId, item.TotalScore, item.RiskLevel, item.CriticalFlag, item.CriticalDetails,
            subscales, substances, answers, functional, item.TraumaticEvent, item.Notes,
            item.Source, item.Submission?.SubmittedAt, item.Submission?.Semester, importedBy);
    }

    private static AnswerResponse ToAnswer(InstrumentItem item, int value, string? substance)
    {
        var label = ParseOptions(item.ResponseOptions).FirstOrDefault(option => option.Value == value)?.Label ?? value.ToString();
        return new AnswerResponse(item.ItemNumber, item.QuestionText, value, label, item.IsCriticalFlag, substance);
    }

    private Task<ClinicalInstrument?> LoadInstrumentAsync(string code, CancellationToken cancellationToken)
    {
        var normalized = code.Trim().ToUpperInvariant();
        return dbContext.ClinicalInstruments.AsNoTracking()
            .Include(item => item.Items)
            .SingleOrDefaultAsync(item => item.Code == normalized && item.IsActive, cancellationToken);
    }

    private Task<List<AssistSubstance>> LoadSubstancesAsync(CancellationToken cancellationToken) =>
        dbContext.AssistSubstances.AsNoTracking().OrderBy(item => item.SortOrder).ToListAsync(cancellationToken);

    private async Task<Guid?> FindByRequestAsync(Guid psychologistId, Guid requestId, CancellationToken cancellationToken)
    {
        var id = await dbContext.StudentAssessments.AsNoTracking()
            .Where(item => item.PsychologistId == psychologistId && item.RequestId == requestId)
            .Select(item => item.Id)
            .FirstOrDefaultAsync(cancellationToken);
        return id == Guid.Empty ? null : id;
    }

    // Solo psicólogos con ficha vigente (existe e is_active), igual que en citas.
    private async Task<Guid?> ResolvePsychologistAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(principal.FindFirst("person_id")?.Value, out var personId)) return null;
        var isActive = await dbContext.Psychologists.AsNoTracking()
            .AnyAsync(item => item.PersonId == personId && item.IsActive, cancellationToken);
        return isActive ? personId : null;
    }

    private static IReadOnlyList<ResponseOption> ParseOptions(string json) => AssessmentAnswerValidator.ParseOptions(json);

    private static int CatalogOrder(string code) => code switch
    {
        "GAD7" => 1,
        "PHQ9A" => 2,
        "CRIES8" => 3,
        "ASQA" => 4,
        "ASSISTA" => 5,
        _ => 99,
    };

    private static string FullName(string first, string? last, string? second) =>
        string.Join(" ", new[] { first, last, second }.Where(value => !string.IsNullOrWhiteSpace(value)));
}
