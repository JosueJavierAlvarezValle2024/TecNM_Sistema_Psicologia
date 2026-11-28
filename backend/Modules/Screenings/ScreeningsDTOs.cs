namespace TecNM.Api.Modules.Screenings;

public sealed record ImportInstrumentResult(
    string Code, string Status, int? TotalScore, string? RiskLevel, bool CriticalFlag, string? Error);

public sealed record ImportRowResult(
    int Row,
    string Status,                       // "New" | "Duplicate" | "Error"
    string? StudentNumber,
    string? StudentName,
    bool StudentIsNew,
    DateTimeOffset? SubmittedAt,
    int? Semester,
    IReadOnlyList<ImportInstrumentResult> Instruments,
    IReadOnlyList<string> Errors);

// "Revisar de inmediato": toda fila no duplicada con respuesta crítica de riesgo, aunque se rechace.
public sealed record CriticalAlertItem(
    int Row,
    string? StudentNumber,
    string? StudentName,
    string InstrumentCode,
    string Answer,
    string Details,
    bool InErrorRow,
    string? RejectionReason,
    Guid? AssessmentId);

public sealed record ImportPreview(
    string? FileName,
    string FileSha256,
    int TotalRows,
    int NewRows,
    int DuplicateRows,
    int ErrorRows,
    int NewStudents,
    IReadOnlyList<string> FileWarnings,
    IReadOnlyList<string> BlockingErrors,
    IReadOnlyList<CriticalAlertItem> CriticalAlerts,
    IReadOnlyList<ImportRowResult> Rows,
    Guid? ImportId,
    DateTimeOffset? ImportedAt,
    int AssessmentsCreated);

public sealed record ImportHistoryItem(
    Guid Id, DateTimeOffset ImportedAt, string ImportedBy, string Source, string? FileName,
    int TotalRows, int NewRows, int DuplicateRows, int ErrorRows, int CreatedStudents, int AssessmentsCreated, int CriticalCount);

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int Limit, int Total);

public sealed record ScreeningInstrumentItem(
    string Code, string RiskLevel, int? TotalScore, bool CriticalFlag, Guid AssessmentId);

public sealed record ScreeningStudentItem(
    Guid StudentId, string StudentNumber, string Name, string ProgramName, int? Semester,
    DateTimeOffset LastSubmittedAt, int SubmissionsCount, bool LatestCritical, bool HistoryCritical,
    IReadOnlyList<ScreeningInstrumentItem> Instruments, GroupSummary Group);

public sealed record ScreeningSubmissionItem(
    Guid Id, DateTimeOffset SubmittedAt, int? Semester, DateTimeOffset ImportedAt, string ImportedBy,
    IReadOnlyList<ScreeningInstrumentItem> Instruments);

public sealed record ManualAssessmentItem(
    Guid AssessmentId, DateTimeOffset AppliedAt, string Code, string RiskLevel, int? TotalScore, bool CriticalFlag);

public sealed record ScreeningStudentDetail(
    Guid StudentId, string StudentNumber, string Name, string ProgramName, string InstitutionalEmail,
    IReadOnlyList<ScreeningSubmissionItem> Submissions, IReadOnlyList<ManualAssessmentItem> ManualAssessments,
    StudentClassification Classification);

// Filtros de la lista, tal como llegan en la query string (el service valida y responde en es-MX).
public sealed record ScreeningListQuery(
    string? Q, bool Critical, string? Instrument, string? Level, string? From, string? To,
    bool LastImport, string? Sort, int? Page, int? Limit, string? Group = null);

// Grupo de atención A/B/C/D (Fase 4, specs/classification.spec.md). Se calcula al consultar; no se guarda.
// Code null = sin grupo (sin aplicaciones, o batería base incompleta que daría A).
public sealed record GroupSummary(string? Code, string? Label, bool Incomplete, IReadOnlyList<string> Missing);

public sealed record ClassificationReason(
    string Kind, string? InstrumentCode, string? Substance, string? RiskLevel, int? TotalScore,
    DateTimeOffset? AppliedAt, string? Source, Guid? AssessmentId, string? Group, bool Decisive, string Text);

public sealed record StudentClassification(
    string? Group, string? Label, string? SuggestedAction, bool Incomplete, IReadOnlyList<string> Missing,
    IReadOnlyList<ClassificationReason> Reasons);

// Contadores del panel (Fase 5): Groups trae A, B, C, D y "none" (sin grupo).
public sealed record ScreeningSummary(int TotalStudents, int CriticalStudents, IReadOnlyDictionary<string, int> Groups);
