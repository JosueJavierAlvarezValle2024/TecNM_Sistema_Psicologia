namespace TecNM.Api.Core.Entities;

public sealed class Psychologist
{
    public Guid PersonId { get; set; }
    public string? LicenseNumber { get; set; }
    public string? Specialty { get; set; }
    public bool IsActive { get; set; } = true;
    public Employee Employee { get; set; } = null!;
}
