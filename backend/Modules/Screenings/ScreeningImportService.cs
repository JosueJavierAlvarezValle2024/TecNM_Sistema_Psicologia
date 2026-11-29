using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TecNM.Api.Core.Entities;
using TecNM.Api.Core.Rules;
using TecNM.Api.Data;
using TecNM.Api.Modules.Appointments;
using TecNM.Api.Modules.Instruments;

namespace TecNM.Api.Modules.Screenings;

// Importa respuestas del formulario de tamizaje. Recibe FILAS (SubmissionTable) sin saber su origen:
// hoy las entrega CsvSubmissionReader; en el futuro podrían venir de Google Sheets.
// Puntajes, niveles y alertas los calcula ScoringService (Fase 3). Nada se guarda en la vista previa.
public sealed partial class ScreeningImportService(TecNMDbContext dbContext, ScoringService scoringService)
{
    public const long MaxFileBytes = 5 * 1024 * 1024;
    public const int MaxRows = 5000;
    public const string FunctionalQuestion = "¿Qué tan difícil ha sido realizar tus actividades?";
    public const string EventQuestion = "Describe el evento traumático";
    public static readonly string[] InstrumentOrder = ["GAD7", "PHQ9A", "CRIES8", "ASQA", "ASSISTA"];
    private static readonly string[] FunctionalLabels = ["Nada", "Algo", "Muy", "Extremadamente"];
    private static readonly TimeZoneInfo ClinicZone = TimeZoneInfo.FindSystemTimeZoneById("America/Monterrey");
    private static readonly string[] TimestampFormats =
        ["d/M/yyyy H:mm:ss", "d/M/yyyy H:mm", "yyyy-MM-dd H:mm:ss", "yyyy-MM-dd H:mm"];

    private enum IdField { Timestamp, Email, StudentNumber, FirstName, LastName, SecondLastName, Program, Semester, AdmissionYear }

    // Encabezados de identificación (comparados sin acentos, mayúsculas ni signos) y su nombre para mensajes.
    private static readonly Dictionary<string, IdField> IdentityAliases = new()
    {
        ["marcatemporal"] = IdField.Timestamp, ["timestamp"] = IdField.Timestamp,
        ["direcciondecorreoelectronico"] = IdField.Email, ["correoelectronico"] = IdField.Email,
        ["correoinstitucional"] = IdField.Email, ["emailaddress"] = IdField.Email, ["correo"] = IdField.Email,
        ["matricula"] = IdField.StudentNumber,
        ["nombres"] = IdField.FirstName, ["nombre"] = IdField.FirstName,
        ["apellidopaterno"] = IdField.LastName,
        ["apellidomaterno"] = IdField.SecondLastName,
        ["carrera"] = IdField.Program,
        ["semestre"] = IdField.Semester,
        ["anodeingreso"] = IdField.AdmissionYear,
    };
    private static readonly Dictionary<IdField, string> IdentityLabels = new()
    {
        [IdField.Timestamp] = "Marca temporal", [IdField.Email] = "Dirección de correo electrónico",
        [IdField.StudentNumber] = "Matrícula", [IdField.FirstName] = "Nombre(s)", [IdField.LastName] = "Apellido paterno",
        [IdField.SecondLastName] = "Apellido materno", [IdField.Program] = "Carrera", [IdField.Semester] = "Semestre",
        [IdField.AdmissionYear] = "Año de ingreso",
    };
    private static readonly IdField[] RequiredIdentity =
        [IdField.Timestamp, IdField.StudentNumber, IdField.FirstName, IdField.LastName, IdField.Program, IdField.Semester];

    // Nombre visible de cada instrumento, para los mensajes al psicólogo ("PHQ-9A · 1"). El formulario actual ya no lo
    // muestra al alumno; se acepta como prefijo en exportaciones del formulario anterior ("PHQ-9A · 1. …").
    public static readonly Dictionary<string, string> DisplayNames = new()
    {
        ["GAD7"] = "GAD-7", ["PHQ9A"] = "PHQ-9A", ["CRIES8"] = "CRIES-8", ["ASQA"] = "ASQ-A", ["ASSISTA"] = "ASSIST-A",
    };
    public const string FunctionalKeyword = "Pregunta funcional";
    public const string EventKeyword = "Evento";

    // Formato con prefijo legible (formulario del 26/nov/2026, se sigue aceptando): "GAD-7 · 1. Texto", "GAD-7 · Pregunta funcional. Texto", "CRIES-8 · Evento. Texto",
    // "ASSIST-A · Tabaco · 2. Texto". Separador "·" (también "•" o "|"); guiones y espacios del nombre son opcionales.
    [GeneratedRegex(@"^\s*(?<inst>GAD\s*-?\s*7|PHQ\s*-?\s*9\s*-?\s*A|CRIES\s*-?\s*8|ASQ\s*-?\s*A|ASSIST\s*-?\s*A)\s*[·•|]\s*(?:(?<sub>[^·•|]+?)\s*[·•|]\s*)?(?<key>\d+|pregunta\s+funcional|evento)\s*[.:)]\s*(?<text>.*?)\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex ReadableHeader();

    // Formato anterior (se sigue aceptando para exportaciones viejas): "GAD7-1. Texto", "ASSISTA-P2. Texto [Tabaco]".
    [GeneratedRegex(@"^\s*(?<code>GAD7|PHQ9A|CRIES8|ASQA|ASSISTA)\s*-\s*(?<key>[A-Za-z]?[0-9]*)\s*[.:)]?\s*(?<text>.*?)\s*(\[(?<sub>[^\]]*)\])?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex CodeHeader();

    private sealed record QuestionHeader(string Code, string Key, string Text, string? Substance);

    // Devuelve instrumento, clave interna ("1", "F", "E" o "P2" en ASSIST-A), texto y sustancia; null si no es pregunta.
    // Nombre legible de una pregunta para los mensajes: "GAD-7 · 3", "GAD-7 · Pregunta funcional", "ASSIST-A · Tabaco · 2".
    private static string ColumnLabel(string mapKey)
    {
        if (mapKey.StartsWith("ASSISTA-P", StringComparison.Ordinal))
        {
            var parts = mapKey["ASSISTA-P".Length..].Split('|');
            return $"{DisplayNames["ASSISTA"]} · {parts[1]} · {parts[0]}";
        }
        var dash = mapKey.IndexOf('-');
        var key = mapKey[(dash + 1)..];
        return $"{DisplayNames[mapKey[..dash]]} · {(key == "F" ? FunctionalKeyword : key == "E" ? EventKeyword : key)}";
    }

    private static QuestionHeader? ParseQuestionHeader(string header)
    {
        var readable = ReadableHeader().Match(header);
        if (readable.Success)
        {
            var code = TextKey.Of(readable.Groups["inst"].Value).ToUpperInvariant();
            var rawKey = TextKey.Of(readable.Groups["key"].Value);
            var key = rawKey switch { "preguntafuncional" => "F", "evento" => "E", _ => rawKey };
            if (code == "ASSISTA" && int.TryParse(key, out _)) key = "P" + key;
            return new QuestionHeader(code, key.ToUpperInvariant(), readable.Groups["text"].Value,
                readable.Groups["sub"].Success ? readable.Groups["sub"].Value : null);
        }
        var legacy = CodeHeader().Match(header);
        if (!legacy.Success) return null;
        return new QuestionHeader(legacy.Groups["code"].Value.ToUpperInvariant(), legacy.Groups["key"].Value.ToUpperInvariant(),
            legacy.Groups["text"].Value, legacy.Groups["sub"].Success ? legacy.Groups["sub"].Value : null);
    }

    [GeneratedRegex(@"^[^\s@]+@[^\s@]+\.[^\s@]+$")]
    private static partial Regex EmailFormat();

    // ---------------- API pública del servicio ----------------

    public async Task<ServiceResult<ImportPreview>> PreviewAsync(ClaimsPrincipal principal, string? fileName, byte[] bytes, CancellationToken cancellationToken)
    {
        if (await ResolvePsychologistAsync(principal, cancellationToken) is null) return ServiceResult<ImportPreview>.NoProfile();
        var analysis = await AnalyzeFileAsync(fileName, bytes, cancellationToken);
        return analysis.Error is not null
            ? ServiceResult<ImportPreview>.Invalid(analysis.Error)
            : ServiceResult<ImportPreview>.Ok(ToPreview(analysis, null, null, 0));
    }

    public async Task<ServiceResult<ImportPreview>> ImportAsync(ClaimsPrincipal principal, string? fileName, byte[] bytes, CancellationToken cancellationToken)
    {
        var psychologistId = await ResolvePsychologistAsync(principal, cancellationToken);
        if (psychologistId is null) return ServiceResult<ImportPreview>.NoProfile();
        // Se repite toda la validación: entre la vista previa y la confirmación no se guardó nada.
        var analysis = await AnalyzeFileAsync(fileName, bytes, cancellationToken);
        if (analysis.Error is not null) return ServiceResult<ImportPreview>.Invalid(analysis.Error);
        // Columnas sin reconocer en PHQ-9A o ASQ-A: no se guarda nada hasta corregir el archivo.
        if (analysis.BlockingErrors.Count > 0)
            return ServiceResult<ImportPreview>.Invalid($"No se puede importar el archivo: {analysis.BlockingErrors[0]}");

        var newRows = analysis.Rows.Where(row => row.Status == "New").ToList();
        if (newRows.Count == 0) return ServiceResult<ImportPreview>.Ok(ToPreview(analysis, null, null, 0));

        var newStudents = newRows.Where(row => row.NewStudent is not null).Select(row => row.NewStudent!).Distinct().ToList();
        // Defensa: ningún alumno se crea con una matrícula fuera de la regla (el análisis ya marcó esas filas como error).
        var invalidNumber = newStudents.FirstOrDefault(student => !StudentNumbers.IsValid(student.StudentNumber));
        if (invalidNumber is not null)
            return ServiceResult<ImportPreview>.Invalid(StudentNumbers.InvalidMessage(invalidNumber.StudentNumber));
        var import = new ScreeningImport
        {
            Id = Guid.NewGuid(),
            PsychologistId = psychologistId.Value,
            Source = "Csv",
            FileName = Truncate(fileName, 260),
            FileSha256 = analysis.Sha256,
            TotalRows = analysis.Rows.Count,
            NewRows = newRows.Count,
            DuplicateRows = analysis.Rows.Count(row => row.Status == "Duplicate"),
            ErrorRows = analysis.Rows.Count(row => row.Status == "Error"),
            CreatedStudents = newStudents.Count,
            AssessmentsCreated = newRows.Sum(row => row.Assessments.Count),
            CriticalCount = analysis.Criticals.Count,
            ImportedAt = DateTimeOffset.UtcNow,
            CreatedBy = principal.FindFirst("email")?.Value ?? "desconocido",
        };

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        dbContext.ScreeningImports.Add(import);
        foreach (var student in newStudents)
        {
            dbContext.People.Add(new Person
            {
                Id = student.PersonId, FirstName = student.FirstName, LastName = student.LastName,
                SecondLastName = student.SecondLastName, InstitutionalEmail = student.Email,
            });
            dbContext.Students.Add(new Student
            {
                PersonId = student.PersonId, StudentNumber = student.StudentNumber, ProgramId = student.ProgramId,
                AdmissionYear = student.AdmissionYear, Status = "Active", IsEnrolled = true,
            });
        }
        foreach (var row in newRows)
        {
            var submission = new ScreeningSubmission
            {
                // Alumno existente: su id; alumno nuevo: el id de la persona que se crea en esta misma transacción.
                Id = Guid.NewGuid(), ImportId = import.Id, StudentId = row.StudentId ?? row.NewStudent!.PersonId, SubmittedAt = row.SubmittedAt!.Value,
                Semester = (short?)row.Semester, SourceRow = row.Row, StudentCreated = row.NewStudent is not null,
            };
            dbContext.ScreeningSubmissions.Add(submission);
            foreach (var planned in row.Assessments)
            {
                dbContext.StudentAssessments.Add(new StudentAssessment
                {
                    Id = planned.Id,
                    RequestId = Guid.NewGuid(),
                    StudentId = submission.StudentId,
                    InstrumentId = planned.Instrument.Id,
                    PsychologistId = psychologistId.Value,
                    RawAnswers = AssessmentAnswerValidator.BuildRawAnswers(planned.Instrument.Code, planned.Answers),
                    ComputedScores = planned.Score.ComputedScoresJson,
                    TotalScore = planned.Score.TotalScore,
                    RiskLevel = planned.Score.RiskLevel,
                    CriticalFlag = planned.Score.CriticalFlag,
                    CriticalDetails = planned.Score.CriticalDetails,
                    TraumaticEvent = planned.Answers.TraumaticEvent,
                    AppliedAt = submission.SubmittedAt,
                    CreatedBy = import.CreatedBy,
                    Source = "Import",
                    SubmissionId = submission.Id,
                });
            }
        }
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            await transaction.RollbackAsync(cancellationToken);
            dbContext.ChangeTracker.Clear();
            return ServiceResult<ImportPreview>.Conflict("Otra importación se guardó al mismo tiempo. Vuelve a intentarlo.");
        }

        return ServiceResult<ImportPreview>.Ok(ToPreview(analysis, import.Id, import.ImportedAt, import.AssessmentsCreated));
    }

    // Plantilla CSV generada desde el catálogo (solo encabezados), para que nunca quede desfasada.
    public async Task<ServiceResult<string>> BuildTemplateAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (await ResolvePsychologistAsync(principal, cancellationToken) is null) return ServiceResult<string>.NoProfile();
        var catalog = await LoadCatalogAsync(cancellationToken);
        var headers = new List<string>
        {
            "Marca temporal", "Dirección de correo electrónico", "Matrícula", "Nombre(s)", "Apellido paterno",
            "Apellido materno", "Carrera", "Semestre", "Año de ingreso",
        };
        // Formato actual (el mismo que crea el script de Google Forms): solo el texto de la pregunta, sin nombre
        // del instrumento; en ASSIST-A, "Sustancia · Texto".
        headers.AddRange(FormQuestions(catalog).Select(question => question.Title));
        return ServiceResult<string>.Ok(string.Join(",", headers.Select(CsvField)) + "\r\n");
    }

    // Una pregunta del formulario, en el orden en que Google exporta las columnas.
    // MapKey: clave interna ("GAD7-1", "GAD7-F", "CRIES8-E", "ASSISTA-P2|Tabaco").
    // Block: instrumento (en ASSIST-A, instrumento y sustancia), para la deducción por posición.
    private sealed record FormQuestion(string MapKey, string Block, string Text, string Title);

    public const string SubstanceSeparator = " · ";

    private static List<FormQuestion> FormQuestions(Catalog catalog)
    {
        var questions = new List<FormQuestion>();
        foreach (var code in InstrumentOrder)
        {
            var items = catalog.Instruments[code].Items.OrderBy(item => item.SortOrder).ToList();
            if (code == "ASSISTA")
            {
                foreach (var substance in catalog.Substances)
                    foreach (var item in items)
                        questions.Add(new FormQuestion($"ASSISTA-P{item.ItemNumber}|{substance.Name}", $"ASSISTA|{substance.Name}",
                            item.QuestionText, $"{substance.Name}{SubstanceSeparator}{item.QuestionText}"));
                continue;
            }
            if (code == "CRIES8") questions.Add(new FormQuestion("CRIES8-E", code, EventQuestion, EventQuestion));
            questions.AddRange(items.Select(item => new FormQuestion($"{code}-{item.ItemNumber}", code, item.QuestionText, item.QuestionText)));
            if (code == "GAD7") questions.Add(new FormQuestion("GAD7-F", code, FunctionalQuestion, FunctionalQuestion));
        }
        return questions;
    }

    // ---------------- Análisis (compartido por vista previa e importación) ----------------

    private sealed class NewStudentPlan
    {
        public Guid PersonId { get; } = Guid.NewGuid();
        public required string StudentNumber { get; init; }
        public required string FirstName { get; init; }
        public required string LastName { get; init; }
        public string? SecondLastName { get; init; }
        public required string Email { get; init; }
        public Guid ProgramId { get; init; }
        public int AdmissionYear { get; init; }
    }

    private sealed record PlannedAssessment(Guid Id, ClinicalInstrument Instrument, ValidatedAnswers Answers, ScoringResult Score);

    private sealed class RowPlan
    {
        public int Row { get; init; }
        public string Status { get; set; } = "New";
        public string? StudentNumber { get; set; }
        public string? StudentName { get; set; }
        public DateTimeOffset? SubmittedAt { get; set; }
        public int? Semester { get; set; }
        public Guid? StudentId { get; set; }
        public NewStudentPlan? NewStudent { get; set; }
        public List<string> Errors { get; } = [];
        public List<ImportInstrumentResult> Instruments { get; } = [];
        public List<PlannedAssessment> Assessments { get; } = [];
    }

    private sealed record Catalog(
        Dictionary<string, ClinicalInstrument> Instruments, List<AssistSubstance> Substances, List<AcademicProgram> Programs);

    private sealed class ColumnMap
    {
        public Dictionary<IdField, int> Identity { get; } = [];
        public Dictionary<string, int> Codes { get; } = [];       // "GAD7-1", "GAD7-F", "ASSISTA-P2|Tabaco"
        public HashSet<string> Included { get; } = [];
        public List<string> Warnings { get; } = [];
        // Columnas sin reconocer que afectan a PHQ-9A o ASQ-A: impiden confirmar.
        public List<string> BlockingErrors { get; } = [];
        // Instrumento crítico → columnas sin reconocer que ocupan el lugar de alguna de sus preguntas.
        public Dictionary<string, List<string>> UnrecognizedNear { get; } = [];
    }

    // Instrumentos con alertas críticas (PHQ-9A ítem 9, ASQ-A pregunta 5): con ellos no se adivina ni se omite.
    private static readonly HashSet<string> CriticalInstruments = ["PHQ9A", "ASQA"];
    private static string CodeOf(string mapKey) => mapKey.StartsWith("ASSISTA", StringComparison.Ordinal) ? "ASSISTA" : mapKey[..mapKey.IndexOf('-')];

    private sealed class Analysis
    {
        public string? Error { get; set; }
        public string? FileName { get; init; }
        public string Sha256 { get; init; } = "";
        public List<string> Warnings { get; } = [];
        public List<string> BlockingErrors { get; } = [];
        public List<RowPlan> Rows { get; } = [];
        public List<CriticalAlertItem> Criticals { get; } = [];
        // Para completar el id de la aplicación en las alertas tras guardar.
        public Dictionary<(int Row, string Code), Guid> AssessmentIds { get; } = [];
    }

    private async Task<Analysis> AnalyzeFileAsync(string? fileName, byte[] bytes, CancellationToken cancellationToken)
    {
        var analysis = new Analysis { FileName = fileName, Sha256 = Convert.ToHexStringLower(SHA256.HashData(bytes)) };
        var table = CsvSubmissionReader.Read(bytes, out var readError);
        if (readError is not null) { analysis.Error = readError; return analysis; }
        if (table.Rows.Count == 0) { analysis.Error = "El archivo no tiene respuestas (solo encabezados)."; return analysis; }
        if (table.Rows.Count > MaxRows) { analysis.Error = $"El archivo tiene {table.Rows.Count} respuestas; el máximo por importación es {MaxRows}."; return analysis; }
        return await AnalyzeRowsAsync(table, analysis, cancellationToken);
    }

    // Punto de entrada independiente del origen: aquí llegan las filas ya leídas.
    private async Task<Analysis> AnalyzeRowsAsync(SubmissionTable table, Analysis analysis, CancellationToken cancellationToken)
    {
        var catalog = await LoadCatalogAsync(cancellationToken);
        var map = BuildColumnMap(table.Headers, catalog, out var headerError);
        if (headerError is not null) { analysis.Error = headerError; return analysis; }
        analysis.Warnings.AddRange(map.Warnings);
        analysis.BlockingErrors.AddRange(map.BlockingErrors);

        string Cell(SubmissionRow row, int index) => index < row.Cells.Count ? row.Cells[index].Trim() : string.Empty;
        string Id(SubmissionRow row, IdField field) => map.Identity.TryGetValue(field, out var index) ? Cell(row, index) : string.Empty;

        // Búsquedas en bloque (no una consulta por fila).
        // Regla de matrícula (StudentNumbers): se normaliza antes de buscar y de deduplicar; solo se buscan las válidas.
        var numbers = table.Rows.Select(row => StudentNumbers.Normalize(Id(row, IdField.StudentNumber)))
            .Where(StudentNumbers.IsValid).Distinct().ToList();
        var existing = await dbContext.Students.AsNoTracking().Include(item => item.Person)
            .Where(item => numbers.Contains(item.StudentNumber)).ToDictionaryAsync(item => item.StudentNumber, cancellationToken);
        var existingIds = existing.Values.Select(item => item.PersonId).ToList();
        var existingKeys = (await dbContext.ScreeningSubmissions.AsNoTracking()
                .Where(item => existingIds.Contains(item.StudentId))
                .Select(item => new { item.StudentId, item.SubmittedAt }).ToListAsync(cancellationToken))
            .Select(item => (item.StudentId, item.SubmittedAt.ToUniversalTime())).ToHashSet();
        var emails = table.Rows.Select(row => Id(row, IdField.Email).ToLowerInvariant()).Where(value => value.Length > 0).Distinct().ToList();
        var usedEmails = (await dbContext.People.AsNoTracking().Where(item => emails.Contains(item.InstitutionalEmail))
            .Select(item => item.InstitutionalEmail).ToListAsync(cancellationToken)).ToHashSet();
        var programsByKey = new Dictionary<string, AcademicProgram>();
        foreach (var program in catalog.Programs)
        {
            programsByKey.TryAdd(TextKey.Of(program.Name), program);
            programsByKey.TryAdd(TextKey.Of(program.Code), program);
        }

        var seenKeys = new Dictionary<(string Number, DateTimeOffset At), int>();
        var newStudents = new Dictionary<string, NewStudentPlan>();

        foreach (var row in table.Rows)
        {
            var plan = new RowPlan { Row = row.RowNumber };
            analysis.Rows.Add(plan);
            var number = StudentNumbers.Normalize(Id(row, IdField.StudentNumber));
            var validNumber = StudentNumbers.IsValid(number);
            var first = Id(row, IdField.FirstName);
            var last = Id(row, IdField.LastName);
            var second = Id(row, IdField.SecondLastName);
            plan.StudentNumber = number.Length > 0 ? number : null;
            var csvName = string.Join(" ", new[] { first, last, second }.Where(value => value.Length > 0));
            plan.StudentName = csvName.Length > 0 ? csvName : null;

            var hasTimestamp = TryParseTimestamp(Id(row, IdField.Timestamp), out var submittedAt);
            if (hasTimestamp) plan.SubmittedAt = submittedAt;
            Student? student = null;
            if (validNumber) existing.TryGetValue(number, out student);

            // Ya importada antes: no se toca ni se revisa de nuevo (su alerta ya está guardada).
            if (hasTimestamp && student is not null && existingKeys.Contains((student.PersonId, submittedAt)))
            {
                plan.Status = "Duplicate";
                plan.StudentId = student.PersonId;
                plan.StudentName = Models.FullName(student.Person);
                continue;
            }

            if (!hasTimestamp) plan.Errors.Add($"Marca temporal inválida: «{Id(row, IdField.Timestamp)}». Se espera dd/mm/aaaa hh:mm:ss.");
            if (number.Length == 0) plan.Errors.Add("Falta la matrícula.");
            else if (!validNumber) plan.Errors.Add(StudentNumbers.InvalidMessage(number));
            if (first.Length == 0) plan.Errors.Add("Falta el nombre.");
            if (last.Length == 0) plan.Errors.Add("Falta el apellido paterno.");
            if (first.Length > 100 || last.Length > 100 || second.Length > 100) plan.Errors.Add("Un nombre o apellido excede 100 caracteres.");

            var semesterText = Id(row, IdField.Semester);
            var semesterDigits = new string(semesterText.Where(char.IsAsciiDigit).ToArray());
            if (int.TryParse(semesterDigits, out var semester) && semester is >= 1 and <= 15) plan.Semester = semester;
            else plan.Errors.Add($"Semestre inválido: «{semesterText}». Debe ser un número del 1 al 15.");

            var programText = Id(row, IdField.Program);
            programsByKey.TryGetValue(TextKey.Of(programText), out var program);
            if (program is null) plan.Errors.Add($"La carrera «{programText}» no está en el catálogo.");

            if (student is not null && number.Length > 0)
            {
                plan.StudentId = student.PersonId;
                if (student.Status != "Active")
                    plan.Errors.Add($"El alumno con matrícula {number} no está vigente.");
                if (first.Length > 0 && last.Length > 0 && !SameName(student.Person, first, last, second))
                    plan.Errors.Add($"La matrícula {number} pertenece a otro alumno.");
            }
            else if (validNumber && first.Length > 0 && last.Length > 0)
            {
                // Alumno nuevo: se registrará al confirmar (persona + alumno, sin cuenta de usuario).
                if (newStudents.TryGetValue(number, out var planned))
                {
                    if (TextKey.Of(planned.FirstName + planned.LastName) != TextKey.Of(first + last))
                        plan.Errors.Add($"La matrícula {number} aparece con otro nombre en la fila de este archivo.");
                    else plan.NewStudent = planned;
                }
                else
                {
                    var email = Id(row, IdField.Email).ToLowerInvariant();
                    var yearText = Id(row, IdField.AdmissionYear);
                    var errorsBefore = plan.Errors.Count;
                    if (email.Length == 0) plan.Errors.Add("Alumno nuevo sin correo institucional.");
                    else if (email.Length > 254 || !EmailFormat().IsMatch(email)) plan.Errors.Add($"Correo institucional inválido: «{email}».");
                    else if (usedEmails.Contains(email) || newStudents.Values.Any(item => item.Email == email))
                        plan.Errors.Add($"El correo {email} ya pertenece a otra persona.");
                    if (!int.TryParse(yearText, out var year) || year is < 1900 or > 2200)
                        plan.Errors.Add($"Alumno nuevo sin año de ingreso válido: «{yearText}».");
                    if (plan.Errors.Count == errorsBefore && program is not null)
                    {
                        planned = new NewStudentPlan
                        {
                            StudentNumber = number, FirstName = first, LastName = last,
                            SecondLastName = second.Length > 0 ? second : null, Email = email,
                            ProgramId = program.Id, AdmissionYear = year,
                        };
                        newStudents[number] = planned;
                        plan.NewStudent = planned;
                    }
                }
            }

            if (hasTimestamp && validNumber)
            {
                if (seenKeys.TryGetValue((number, submittedAt), out var firstRow))
                    plan.Errors.Add($"Fila duplicada en el archivo (misma matrícula y marca temporal que la fila {firstRow}).");
                else seenKeys[(number, submittedAt)] = plan.Row;
            }

            // Instrumentos: solo si la identificación es válida (si no, la fila no se puede guardar).
            if (plan.Errors.Count == 0)
            {
                foreach (var code in InstrumentOrder.Where(map.Included.Contains))
                    plan.Instruments.Add(EvaluateInstrument(code, row, map, catalog, Cell, plan));
                if (plan.Assessments.Count == 0)
                    plan.Errors.Add(plan.Instruments.All(item => item.Status == "NotAnswered")
                        ? "La respuesta no contiene instrumentos."
                        : "Ningún instrumento de la respuesta es válido.");
            }
            if (plan.Errors.Count > 0) plan.Status = "Error";

            // "Revisar de inmediato": se revisa la celda crítica aunque la fila se rechace.
            DetectCritical(analysis, plan, row, map, catalog, Cell);
        }
        analysis.Criticals.Sort((a, b) => a.Row.CompareTo(b.Row));
        return analysis;
    }

    private ImportInstrumentResult EvaluateInstrument(string code, SubmissionRow row, ColumnMap map, Catalog catalog,
        Func<SubmissionRow, int, string> cell, RowPlan plan)
    {
        var instrument = catalog.Instruments[code];
        var items = instrument.Items.OrderBy(item => item.SortOrder).ToList();
        string Get(string key) => map.Codes.TryGetValue(key, out var index) ? cell(row, index) : string.Empty;
        ImportInstrumentResult Error(string message) => new(code, "Error", null, null, false, message);

        AnswerInput input;
        if (code == AssessmentAnswerValidator.Assist)
        {
            var allCells = items.SelectMany(item => catalog.Substances.Select(substance => Get($"ASSISTA-P{item.ItemNumber}|{substance.Name}"))).ToList();
            if (allCells.All(value => value.Length == 0)) return new ImportInstrumentResult(code, "NotAnswered", null, null, false, null);
            var bySubstance = new Dictionary<string, Dictionary<string, int>>();
            foreach (var substance in catalog.Substances)
            {
                var responses = new Dictionary<string, int>();
                var p1Text = Get($"ASSISTA-P1|{substance.Name}");
                if (p1Text.Length == 0) return Error($"Falta {ColumnLabel($"ASSISTA-P1|{substance.Name}")}.");
                var p1 = OptionValue(items[0], p1Text);
                if (p1 is null) return Error($"Respuesta no reconocida en {ColumnLabel($"ASSISTA-P1|{substance.Name}")}: «{p1Text}».");
                responses["P1"] = p1.Value;
                foreach (var item in items.Skip(1))
                {
                    var text = Get($"ASSISTA-P{item.ItemNumber}|{substance.Name}");
                    var columnName = ColumnLabel($"ASSISTA-P{item.ItemNumber}|{substance.Name}");
                    if (text.Length == 0)
                    {
                        if (p1 == 1) return Error($"Falta {columnName} (P1 = Sí).");
                        continue;
                    }
                    var value = OptionValue(item, text);
                    if (value is null) return Error($"Respuesta no reconocida en {columnName}: «{text}».");
                    if (p1 == 0)
                    {
                        // Cuadrícula de Google: con P1 = No se aceptan P2–P7 en valor 0 y se descartan (decisión 7).
                        if (value == 0) continue;
                        return Error($"Respuesta incoherente en {columnName}: «{text}» con P1 = No.");
                    }
                    responses[$"P{item.ItemNumber}"] = value.Value;
                }
                bySubstance[substance.Name] = responses;
            }
            input = new AnswerInput(null, bySubstance, null, null, null);
        }
        else
        {
            var itemCells = items.ToDictionary(item => item.ItemNumber, item => Get($"{code}-{item.ItemNumber}"));
            var functionalText = code == AssessmentAnswerValidator.Gad7 ? Get("GAD7-F") : string.Empty;
            var eventText = code == AssessmentAnswerValidator.Cries8 ? Get("CRIES8-E") : string.Empty;
            if (itemCells.Values.All(value => value.Length == 0) && functionalText.Length == 0 && eventText.Length == 0)
                return new ImportInstrumentResult(code, "NotAnswered", null, null, false, null);
            var missing = itemCells.Where(pair => pair.Value.Length == 0).Select(pair => ColumnLabel($"{code}-{pair.Key}")).ToList();
            if (missing.Count > 0) return Error($"Faltan respuestas en {string.Join(", ", missing)}.");
            var answers = new Dictionary<string, int>();
            foreach (var item in items)
            {
                var value = OptionValue(item, itemCells[item.ItemNumber]);
                if (value is null) return Error($"Respuesta no reconocida en {ColumnLabel($"{code}-{item.ItemNumber}")}: «{itemCells[item.ItemNumber]}».");
                answers[item.ItemNumber.ToString(CultureInfo.InvariantCulture)] = value.Value;
            }
            int? functional = null;
            if (functionalText.Length > 0)
            {
                var index = Array.FindIndex(FunctionalLabels, label => TextKey.Of(label) == TextKey.Of(functionalText));
                if (index < 0) return Error($"Respuesta no reconocida en {ColumnLabel("GAD7-F")}: «{functionalText}».");
                functional = index;
            }
            input = new AnswerInput(answers, null, functional, eventText.Length > 0 ? eventText : null, null);
        }

        // Mismas validaciones y mismo cálculo que la aplicación manual (Fase 3).
        var error = AssessmentAnswerValidator.Validate(instrument, catalog.Substances, input, out var validated);
        if (error is not null) return Error(error);
        var score = scoringService.Score(code, validated.Standard, validated.Substances);
        plan.Assessments.Add(new PlannedAssessment(Guid.NewGuid(), instrument, validated, score));
        return new ImportInstrumentResult(code, "Valid", score.TotalScore, score.RiskLevel, score.CriticalFlag, null);
    }

    // PHQ9A-9 distinto de "Nunca" o ASQA-5 = "Sí", leyendo SOLO esa celda. Una celda ilegible también se reporta.
    private static void DetectCritical(Analysis analysis, RowPlan plan, SubmissionRow row, ColumnMap map, Catalog catalog,
        Func<SubmissionRow, int, string> cell)
    {
        foreach (var (code, number) in new[] { ("PHQ9A", 9), ("ASQA", 5) })
        {
            if (!map.Codes.TryGetValue($"{code}-{number}", out var index)) continue;
            var text = cell(row, index);
            if (text.Length == 0) continue;
            var item = catalog.Instruments[code].Items.Single(entry => entry.ItemNumber == number);
            var value = OptionValue(item, text);
            var risky = value is null || (code == "PHQ9A" ? value > 0 : value == 1);
            if (!risky) continue;

            var instrumentResult = plan.Instruments.FirstOrDefault(entry => entry.Code == code);
            var planned = plan.Assessments.FirstOrDefault(entry => entry.Instrument.Code == code);
            var label = code == "PHQ9A" ? "PHQ-9A ítem 9 (ideación suicida)" : "ASQ-A pregunta 5 (riesgo inmediato)";
            var details = value is null
                ? $"Respuesta crítica ilegible en {label}: «{text}». Revisar de inmediato."
                : planned?.Score.CriticalDetails ?? $"{label}: «{text}». Revisar de inmediato.";
            var rejection = plan.Status == "Error"
                ? string.Join(" ", plan.Errors)
                : instrumentResult?.Status == "Error" ? instrumentResult.Error : null;
            analysis.Criticals.Add(new CriticalAlertItem(plan.Row, plan.StudentNumber, plan.StudentName, code, text, details,
                rejection is not null, rejection, null));
            if (planned is not null) analysis.AssessmentIds[(plan.Row, code)] = planned.Id;
        }
    }

    private static ColumnMap BuildColumnMap(IReadOnlyList<string> headers, Catalog catalog, out string? error)
    {
        error = null;
        var map = new ColumnMap();
        var ignored = new List<string>();
        var substanceByKey = catalog.Substances.ToDictionary(item => TextKey.Of(item.Name), item => item.Name);
        var formQuestions = FormQuestions(catalog);
        // Texto normalizado → preguntas con ese texto. En ASSIST-A también el texto sin sustancia, que coincide con
        // 7 preguntas (ambiguo): esa columna se resuelve por posición.
        var byText = new Dictionary<string, List<FormQuestion>>();
        void AddText(string text, FormQuestion question)
        {
            var key = TextKey.Of(text);
            if (!byText.TryGetValue(key, out var list)) byText[key] = list = [];
            list.Add(question);
        }
        foreach (var question in formQuestions)
        {
            AddText(question.Title, question);
            if (question.Title != question.Text) AddText(question.Text, question);
        }
        var questionAt = new Dictionary<int, string>();   // índice de columna → MapKey
        var unresolved = new List<int>();
        var ambiguous = new HashSet<int>();   // el texto coincide con varias preguntas (ASSIST-A sin sustancia)

        for (var index = 0; index < headers.Count; index++)
        {
            var header = headers[index];
            if (header.Length == 0) continue;
            if (IdentityAliases.TryGetValue(TextKey.Of(header), out var field))
            {
                if (!map.Identity.TryAdd(field, index)) { error = $"La columna «{IdentityLabels[field]}» aparece dos veces."; return map; }
                continue;
            }
            var parsed = ParseQuestionHeader(header);
            if (parsed is null)
            {
                // Formato actual (sin prefijo): se reconoce por el texto, si coincide con una sola pregunta.
                if (byText.TryGetValue(TextKey.Of(header), out var matches) && matches.Count == 1)
                {
                    if (!map.Codes.TryAdd(matches[0].MapKey, index)) { error = $"La pregunta {ColumnLabel(matches[0].MapKey)} aparece en dos columnas."; return map; }
                    questionAt[index] = matches[0].MapKey;
                }
                else
                {
                    unresolved.Add(index);
                    if (matches is { Count: > 1 }) ambiguous.Add(index);
                }
                continue;
            }

            var (code, key, text, substanceText) = parsed;
            var instrument = catalog.Instruments[code];
            string? expected;
            string mapKey;
            if (code == "ASSISTA")
            {
                var item = key.StartsWith('P') && int.TryParse(key[1..], out var assistNumber)
                    ? instrument.Items.FirstOrDefault(entry => entry.ItemNumber == assistNumber) : null;
                if (item is null) { error = $"La columna «{header}» tiene un número de pregunta que no existe en ASSIST-A."; return map; }
                if (substanceText is null || !substanceByKey.TryGetValue(TextKey.Of(substanceText), out var substance))
                { error = $"La columna «{header}» debe indicar una sustancia del catálogo."; return map; }
                expected = item.QuestionText;
                mapKey = $"ASSISTA-P{item.ItemNumber}|{substance}";
            }
            else if (code == "GAD7" && key == "F") { expected = FunctionalQuestion; mapKey = "GAD7-F"; }
            else if (code == "CRIES8" && key == "E") { expected = null; mapKey = "CRIES8-E"; }
            else
            {
                var item = int.TryParse(key, out var itemNumber) ? instrument.Items.FirstOrDefault(entry => entry.ItemNumber == itemNumber) : null;
                if (item is null) { error = $"La columna «{header}» tiene un número de pregunta que no existe en el catálogo."; return map; }
                expected = item.QuestionText;
                mapKey = $"{code}-{item.ItemNumber}";
            }
            if (!map.Codes.TryAdd(mapKey, index)) { error = $"La pregunta {ColumnLabel(mapKey)} aparece en dos columnas."; return map; }
            questionAt[index] = mapKey;
            // Texto distinto con el mismo prefijo: aviso, no rechazo (decisión 2). El prefijo manda.
            if (expected is not null && TextKey.Of(text) != TextKey.Of(expected))
                map.Warnings.Add($"La columna «{header}» no coincide con el texto del catálogo («{expected}»). Se usó por su prefijo.");
        }

        ResolveByPosition(headers, formQuestions, unresolved, ambiguous, questionAt, map, ignored);

        var missingIdentity = RequiredIdentity.Where(field => !map.Identity.ContainsKey(field)).ToList();
        if (missingIdentity.Count > 0)
        {
            error = $"Falta la columna obligatoria «{IdentityLabels[missingIdentity[0]]}».";
            return map;
        }

        foreach (var code in InstrumentOrder)
        {
            var instrument = catalog.Instruments[code];
            var required = code == "ASSISTA"
                ? instrument.Items.OrderBy(item => item.ItemNumber).SelectMany(item => catalog.Substances.Select(substance => $"ASSISTA-P{item.ItemNumber}|{substance.Name}")).ToList()
                : instrument.Items.OrderBy(item => item.ItemNumber).Select(item => $"{code}-{item.ItemNumber}").Concat(code == "CRIES8" ? ["CRIES8-E"] : []).ToList();
            var present = required.Where(map.Codes.ContainsKey).ToList();
            if (present.Count == required.Count) map.Included.Add(code);
            else if (CriticalInstruments.Contains(code) && (present.Count > 0 || map.UnrecognizedNear.ContainsKey(code)))
            {
                // PHQ-9A o ASQ-A incompleto: su pregunta crítica podría perderse. Error que bloquea, no aviso.
                var missing = required.Where(key => !map.Codes.ContainsKey(key)).Select(ColumnLabel).ToList();
                var near = map.UnrecognizedNear.TryGetValue(code, out var columns)
                    ? $" Columnas sin reconocer en su lugar: {string.Join(", ", columns.Select(header => $"«{header}»"))}." : "";
                map.BlockingErrors.Add($"{instrument.Name}: no se reconocieron todas sus columnas (faltan {string.Join(", ", missing.Take(5))}{(missing.Count > 5 ? ", …" : "")}). Como tiene alertas críticas, no se puede importar hasta corregir el archivo.{near}");
            }
            else if (present.Count == 0) map.Warnings.Add($"{instrument.Name}: no está en el archivo; no se importará.");
            else
            {
                var missing = required.Where(key => !map.Codes.ContainsKey(key)).Select(ColumnLabel).ToList();
                map.Warnings.Add($"{instrument.Name}: no se procesará porque faltan columnas ({string.Join(", ", missing.Take(5))}{(missing.Count > 5 ? ", …" : "")}).");
            }
        }
        if (ignored.Count > 0) map.Warnings.Add($"Se ignoraron columnas que no se reconocieron como preguntas del formulario: {string.Join(", ", ignored.Select(header => $"«{header}»"))}.");
        return map;
    }

    // Columnas que no se reconocieron por prefijo ni por texto: se deducen por su lugar SOLO si no hay duda.
    // Para cada grupo de columnas no reconocidas que están juntas:
    //   - "antes": la columna de pregunta reconocida justo antes (o el inicio de las preguntas, si antes solo hay identificación);
    //   - "después": la columna reconocida justo después (o el final del archivo);
    //   - entre ambas deben faltar EXACTAMENTE tantas preguntas como columnas tiene el grupo, ninguna ya usada,
    //     y cada una del mismo bloque que "antes" o "después" (nunca un instrumento entero por posición).
    // Si no se cumple, las columnas se ignoran y su instrumento queda incompleto (no se procesa, con aviso).
    private static void ResolveByPosition(IReadOnlyList<string> headers, List<FormQuestion> formQuestions, List<int> unresolved, HashSet<int> ambiguous,
        Dictionary<int, string> questionAt, ColumnMap map, List<string> ignored)
    {
        var position = formQuestions.Select((question, index) => (question.MapKey, index)).ToDictionary(pair => pair.MapKey, pair => pair.index);
        var identityColumns = map.Identity.Values.ToHashSet();
        var start = 0;
        while (start < unresolved.Count)
        {
            var end = start;
            while (end + 1 < unresolved.Count && unresolved[end + 1] == unresolved[end] + 1) end++;
            var group = unresolved.GetRange(start, end - start + 1);
            start = end + 1;
            var first = group[0];
            var last = group[^1];

            int? before = questionAt.TryGetValue(first - 1, out var beforeKey) ? position[beforeKey]
                : identityColumns.Contains(first - 1) && !questionAt.Keys.Any(index => index < first) ? -1 : null;
            int? after = questionAt.TryGetValue(last + 1, out var afterKey) ? position[afterKey]
                : last + 1 == headers.Count ? formQuestions.Count : null;
            var candidates = before is not null && after is not null && after - before - 1 == group.Count
                ? formQuestions.GetRange(before.Value + 1, group.Count) : null;
            var beforeBlock = before is >= 0 ? formQuestions[before.Value].Block : null;
            var afterBlock = after < formQuestions.Count ? formQuestions[after.Value].Block : null;
            if (candidates is null
                || candidates.Any(question => map.Codes.ContainsKey(question.MapKey))
                || candidates.Any(question => question.Block != beforeBlock && question.Block != afterBlock))
            {
                ignored.AddRange(group.Select(index => headers[index]));
                // ¿Ocupan el lugar de preguntas de PHQ-9A o ASQ-A? Se busca entre las columnas reconocidas más cercanas.
                var nearBefore = questionAt.Keys.Where(index => index < first).Select(index => position[questionAt[index]]).DefaultIfEmpty(-1).Max();
                var nearAfter = questionAt.Keys.Where(index => index > last).Select(index => position[questionAt[index]]).DefaultIfEmpty(formQuestions.Count).Min();
                var gapCodes = nearAfter > nearBefore + 1
                    ? formQuestions.GetRange(nearBefore + 1, nearAfter - nearBefore - 1)
                        .Where(question => !map.Codes.ContainsKey(question.MapKey)).Select(question => CodeOf(question.MapKey)).ToHashSet()
                    : [];
                foreach (var code in gapCodes.Where(CriticalInstruments.Contains))
                {
                    if (!map.UnrecognizedNear.TryGetValue(code, out var list)) map.UnrecognizedNear[code] = list = [];
                    list.AddRange(group.Select(index => headers[index]));
                }
                continue;
            }
            for (var offset = 0; offset < group.Count; offset++)
            {
                var index = group[offset];
                var mapKey = candidates[offset].MapKey;
                map.Codes[mapKey] = index;
                questionAt[index] = mapKey;
                var reason = ambiguous.Contains(index) ? "coincide con varias preguntas del catálogo" : "no coincide con ninguna pregunta del catálogo";
                if (CriticalInstruments.Contains(CodeOf(mapKey)))
                    // Se lee igual (para que una alerta crítica no se pierda en la vista previa), pero bloquea la confirmación.
                    map.BlockingErrors.Add($"La columna «{headers[index]}» {reason}; por su posición sería {ColumnLabel(mapKey)}, pero en preguntas con alertas críticas no se adivina. Corrige el título de la columna y vuelve a revisar el archivo.");
                else
                    map.Warnings.Add($"La columna «{headers[index]}» {reason}; se reconoció por su posición como {ColumnLabel(mapKey)}. Revisa que sea la pregunta correcta.");
            }
        }
    }

    // ---------------- utilidades ----------------

    private ImportPreview ToPreview(Analysis analysis, Guid? importId, DateTimeOffset? importedAt, int assessmentsCreated)
    {
        var criticals = analysis.Criticals
            .Select(item => importId is not null && analysis.AssessmentIds.TryGetValue((item.Row, item.InstrumentCode), out var id)
                ? item with { AssessmentId = id } : item)
            .ToList();
        var rows = analysis.Rows.Select(row => new ImportRowResult(row.Row, row.Status, row.StudentNumber, row.StudentName,
            row.NewStudent is not null, row.SubmittedAt, row.Semester, row.Instruments, row.Errors)).ToList();
        return new ImportPreview(analysis.FileName, analysis.Sha256, rows.Count,
            rows.Count(row => row.Status == "New"), rows.Count(row => row.Status == "Duplicate"), rows.Count(row => row.Status == "Error"),
            analysis.Rows.Where(row => row.Status == "New" && row.NewStudent is not null).Select(row => row.NewStudent).Distinct().Count(),
            analysis.Warnings, analysis.BlockingErrors, criticals, rows, importId, importedAt, assessmentsCreated);
    }

    private async Task<Catalog> LoadCatalogAsync(CancellationToken cancellationToken)
    {
        var instruments = await dbContext.ClinicalInstruments.AsNoTracking().Include(item => item.Items)
            .Where(item => item.IsActive).ToDictionaryAsync(item => item.Code, cancellationToken);
        var substances = await dbContext.AssistSubstances.AsNoTracking().OrderBy(item => item.SortOrder).ToListAsync(cancellationToken);
        var programs = await dbContext.Programs.AsNoTracking().Where(item => item.IsActive).ToListAsync(cancellationToken);
        return new Catalog(instruments, substances, programs);
    }

    private static int? OptionValue(InstrumentItem item, string text)
    {
        var key = TextKey.Of(text);
        var option = AssessmentAnswerValidator.ParseOptions(item.ResponseOptions).FirstOrDefault(entry => TextKey.Of(entry.Label) == key);
        return option?.Value;
    }

    // Compara sin acentos, mayúsculas ni espacios. El apellido materno solo si viene en el archivo.
    private static bool SameName(Person person, string first, string last, string second) =>
        TextKey.Of(person.FirstName) == TextKey.Of(first)
        && TextKey.Of(person.LastName) == TextKey.Of(last)
        && (second.Length == 0 || TextKey.Of(person.SecondLastName) == TextKey.Of(second));

    private static bool TryParseTimestamp(string text, out DateTimeOffset value)
    {
        value = default;
        if (text.Length == 0) return false;
        try
        {
            if (DateTime.TryParseExact(text, TimestampFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
            {
                value = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), ClinicZone), TimeSpan.Zero);
                return true;
            }
            if (text.Contains('T') && DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var iso))
            {
                value = iso.ToUniversalTime();
                return true;
            }
        }
        catch (ArgumentException)
        {
            // Hora que no existe en la zona de la clínica.
        }
        return false;
    }

    private static string CsvField(string value) =>
        value.IndexOfAny([',', '"', '\n', '\r']) >= 0 ? $"\"{value.Replace("\"", "\"\"")}\"" : value;

    private static string? Truncate(string? value, int max) => value is null ? null : value.Length <= max ? value : value[..max];

    private async Task<Guid?> ResolvePsychologistAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(principal.FindFirst("person_id")?.Value, out var personId)) return null;
        var isActive = await dbContext.Psychologists.AsNoTracking()
            .AnyAsync(item => item.PersonId == personId && item.IsActive, cancellationToken);
        return isActive ? personId : null;
    }

    private static class Models
    {
        public static string FullName(Person person) =>
            string.Join(" ", new[] { person.FirstName, person.LastName, person.SecondLastName }.Where(value => !string.IsNullOrWhiteSpace(value)));
    }
}
