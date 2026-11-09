using TecNM.Api.Modules.People;

namespace TecNM.Api.Modules.Psychologists;

public sealed record PsychologistResponse(
    Guid PersonId,
    string Name,
    string InstitutionalEmail,
    string? LicenseNumber,
    string? Specialty,
    bool IsActive,
    DirectoryEmployeeResponse Employee);
