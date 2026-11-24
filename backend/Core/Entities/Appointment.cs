namespace TecNM.Api.Core.Entities;

public sealed class Appointment
{
    public Guid Id { get; set; }
    public Guid PsychologistId { get; set; }
    public Guid StudentId { get; set; }
    public DateTimeOffset ScheduledAt { get; set; }
    public int DurationMin { get; set; } = 60;
    public required string Reason { get; set; }
    public string Status { get; set; } = "Scheduled";
    public string? Notes { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public required string CreatedBy { get; set; }
    public Psychologist Psychologist { get; set; } = null!;
    public Student Student { get; set; } = null!;
}
