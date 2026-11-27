namespace TecNM.Api.Core.Entities;

// Una importación de respuestas del formulario de tamizaje (hoy CSV; mañana quizá Google Sheets).
public sealed class ScreeningImport
{
    public Guid Id { get; set; }
    public Guid PsychologistId { get; set; }
    public required string Source { get; set; }
    public string? FileName { get; set; }
    public string? FileSha256 { get; set; }
    public int TotalRows { get; set; }
    public int NewRows { get; set; }
    public int DuplicateRows { get; set; }
    public int ErrorRows { get; set; }
    public int CreatedStudents { get; set; }
    public int AssessmentsCreated { get; set; }
    public int CriticalCount { get; set; }
    public DateTimeOffset ImportedAt { get; set; }
    public required string CreatedBy { get; set; }
}

// Una respuesta del formulario (= una fila importada). Clave única: alumno + marca temporal.
public sealed class ScreeningSubmission
{
    public Guid Id { get; set; }
    public Guid ImportId { get; set; }
    public Guid StudentId { get; set; }
    public DateTimeOffset SubmittedAt { get; set; }
    public short? Semester { get; set; }
    public int SourceRow { get; set; }
    public bool StudentCreated { get; set; }
    public ScreeningImport Import { get; set; } = null!;
    public Student Student { get; set; } = null!;
}

// Vista v_student_latest_screening (solo lectura): la respuesta más reciente de cada alumno tamizado.
public sealed class StudentLatestScreening
{
    public Guid StudentId { get; set; }
    public Guid LatestSubmissionId { get; set; }
    public DateTimeOffset LatestSubmittedAt { get; set; }
    public short? LatestSemester { get; set; }
    public Guid LatestImportId { get; set; }
    public int SubmissionsCount { get; set; }
    public bool LatestCritical { get; set; }
    public bool HistoryCritical { get; set; }
    public Student Student { get; set; } = null!;
}
