using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TecNM.Api.Modules.Appointments;

namespace TecNM.Api.Modules.PatientRecords;

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/patients")]
public sealed class PatientRecordsController(PatientRecordsService recordsService) : ControllerBase
{
    [HttpGet("{studentId:guid}/record")]
    public async Task<IActionResult> Record(Guid studentId, CancellationToken cancellationToken)
    {
        var result = await recordsService.GetRecordAsync(User, studentId, cancellationToken);
        return result.Outcome switch
        {
            ServiceOutcome.Success => Ok(result.Value),
            ServiceOutcome.NoPsychologistProfile => NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }),
            _ => NotFound(new { message = "No se encontró el alumno." }),
        };
    }
}
