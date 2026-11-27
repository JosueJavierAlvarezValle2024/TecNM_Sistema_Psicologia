using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TecNM.Api.Modules.Appointments;

namespace TecNM.Api.Modules.Instruments;

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/instruments")]
public sealed class InstrumentsController(InstrumentsService instrumentsService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InstrumentSummary>>> Catalog(CancellationToken cancellationToken) =>
        ToActionResult(await instrumentsService.GetCatalogAsync(User, cancellationToken));

    [HttpGet("{code}/items")]
    public async Task<ActionResult<InstrumentDetail>> Items(string code, CancellationToken cancellationToken) =>
        ToActionResult(await instrumentsService.GetDetailAsync(User, code, cancellationToken));

    private ActionResult<T> ToActionResult<T>(ServiceResult<T> result) => result.Outcome switch
    {
        ServiceOutcome.Success => Ok(result.Value),
        ServiceOutcome.NoPsychologistProfile => NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }),
        _ => NotFound(new { message = "El instrumento no existe." }),
    };
}

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/assessments")]
public sealed class AssessmentsController(InstrumentsService instrumentsService) : ControllerBase
{
    [HttpPost("apply")]
    public async Task<IActionResult> Apply(
        [FromBody] ApplyAssessmentRequest? request, CancellationToken cancellationToken)
    {
        var result = await instrumentsService.ApplyAsync(User, request, cancellationToken);
        if (result.Outcome != ServiceOutcome.Success) return ToActionResult(result).Result!;
        // 201 si se guardó ahora; 200 si el requestId ya existía (reintento).
        return result.Value!.Created
            ? StatusCode(StatusCodes.Status201Created, result.Value.Assessment)
            : Ok(result.Value.Assessment);
    }

    [HttpGet("recent")]
    public async Task<ActionResult<IReadOnlyList<AssessmentSummary>>> Recent(CancellationToken cancellationToken) =>
        ToActionResult(await instrumentsService.GetRecentAsync(User, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<AssessmentResponse>> Get(Guid id, CancellationToken cancellationToken) =>
        ToActionResult(await instrumentsService.GetAsync(User, id, cancellationToken));

    private ActionResult<T> ToActionResult<T>(ServiceResult<T> result) => result.Outcome switch
    {
        ServiceOutcome.Success => Ok(result.Value),
        ServiceOutcome.Invalid => BadRequest(new { message = result.Message }),
        ServiceOutcome.NoPsychologistProfile => NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }),
        _ => NotFound(new { message = "No se encontró la aplicación." }),
    };
}
