namespace TecNM.Api.Modules.Instruments;

public sealed record ResponseOption(int Value, string Label);

public sealed record InstrumentSummary(
    string Code, string Name, string? Description, string? Population, string? EvalPeriod,
    string InstrumentType, int TotalItems, int? MaxScore);

public sealed record InstrumentItemResponse(
    int ItemNumber, string QuestionText, string? Subscale, bool IsCritical, IReadOnlyList<ResponseOption> Options);

public sealed record SubstanceResponse(string Name, int SortOrder);

public sealed record InstrumentDetail(
    string Code, string Name, string? Description, string? Population, string? EvalPeriod,
    string InstrumentType, int TotalItems, int? MaxScore,
    IReadOnlyList<InstrumentItemResponse> Items, IReadOnlyList<SubstanceResponse> Substances);

// Ids como texto a propósito: el service valida y responde en es-MX.
// answers: { "1": 2, ... } para todos menos ASSIST-A.
// substanceAnswers: { "Tabaco": { "P1": 1, "P2": 2, ... }, ... } solo para ASSIST-A.
public sealed record ApplyAssessmentRequest(
    string? RequestId,
    string? InstrumentCode,
    string? StudentId,
    string? AppointmentId,
    Dictionary<string, int>? Answers,
    Dictionary<string, Dictionary<string, int>>? SubstanceAnswers,
    int? FunctionalDifficulty,
    string? TraumaticEvent,
    string? Notes);

public sealed record AssessmentInstrumentResponse(string Code, string Name, string InstrumentType, int? MaxScore);

public sealed record AssessmentStudentResponse(Guid PersonId, string StudentNumber, string Name, string ProgramName);

public sealed record SubscaleResponse(string Name, int Score, int MaxScore);

public sealed record SubstanceScoreResponse(string Name, bool Used, int Score, int MaxScore, string Level);

public sealed record AnswerResponse(
    int ItemNumber, string QuestionText, int Value, string Label, bool IsCritical, string? Substance);

public sealed record AssessmentResponse(
    Guid Id,
    DateTimeOffset AppliedAt,
    AssessmentInstrumentResponse Instrument,
    AssessmentStudentResponse Student,
    Guid? AppointmentId,
    int? TotalScore,
    string RiskLevel,
    bool CriticalFlag,
    string? CriticalDetails,
    IReadOnlyList<SubscaleResponse> Subscales,
    IReadOnlyList<SubstanceScoreResponse> Substances,
    IReadOnlyList<AnswerResponse> Answers,
    ResponseOption? FunctionalDifficulty,
    string? TraumaticEvent,
    string? Notes,
    // Origen (Fase 3B): "Manual" o "Import". Para importadas: marca temporal del formulario, semestre y quién importó.
    string Source,
    DateTimeOffset? SubmittedAt,
    short? Semester,
    string? ImportedBy);

public sealed record AssessmentSummary(
    Guid Id, DateTimeOffset AppliedAt, string InstrumentCode, string InstrumentName,
    string StudentName, string StudentNumber, string RiskLevel, bool CriticalFlag);

// Resultado de aplicar: Created = false cuando el requestId ya existía (reintento idempotente).
public sealed record ApplyOutcome(AssessmentResponse Assessment, bool Created);
