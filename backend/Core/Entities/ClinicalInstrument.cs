namespace TecNM.Api.Core.Entities;

// Catálogo oficial de instrumentos clínicos (GAD-7, PHQ-9A, CRIES-8, ASQ-A, ASSIST-A).
public sealed class ClinicalInstrument
{
    public Guid Id { get; set; }
    public required string Code { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public string? Population { get; set; }
    public string? EvalPeriod { get; set; }
    public int TotalItems { get; set; }
    public int? MaxScore { get; set; }
    public string InstrumentType { get; set; } = "Standard";
    public bool IsActive { get; set; } = true;
    public List<InstrumentItem> Items { get; set; } = [];
}

public sealed class InstrumentItem
{
    public Guid Id { get; set; }
    public Guid InstrumentId { get; set; }
    public int ItemNumber { get; set; }
    public required string QuestionText { get; set; }
    public string? Subscale { get; set; }
    public bool IsCriticalFlag { get; set; }
    // JSON: [{ "value": 0, "label": "Nunca" }, ...]
    public required string ResponseOptions { get; set; }
    public int SortOrder { get; set; }
    public ClinicalInstrument Instrument { get; set; } = null!;
}

public sealed class AssistSubstance
{
    public Guid Id { get; set; }
    public required string Name { get; set; }
    public int SortOrder { get; set; }
}

// Cada aplicación de un instrumento a un alumno. Registro clínico: no se edita ni se borra desde la API.
public sealed class StudentAssessment
{
    public Guid Id { get; set; }
    public Guid RequestId { get; set; }
    public Guid StudentId { get; set; }
    public Guid InstrumentId { get; set; }
    public Guid PsychologistId { get; set; }
    public Guid? AppointmentId { get; set; }
    public required string RawAnswers { get; set; }
    public required string ComputedScores { get; set; }
    public int? TotalScore { get; set; }
    public required string RiskLevel { get; set; }
    public bool CriticalFlag { get; set; }
    public string? CriticalDetails { get; set; }
    public string? TraumaticEvent { get; set; }
    public string? Notes { get; set; }
    public DateTimeOffset AppliedAt { get; set; }
    public required string CreatedBy { get; set; }
    // Origen: "Manual" (aplicado en consulta, Fase 3) o "Import" (respuesta del formulario importada).
    public string Source { get; set; } = "Manual";
    public Guid? SubmissionId { get; set; }
    public Student Student { get; set; } = null!;
    public ClinicalInstrument Instrument { get; set; } = null!;
    public ScreeningSubmission? Submission { get; set; }
}
