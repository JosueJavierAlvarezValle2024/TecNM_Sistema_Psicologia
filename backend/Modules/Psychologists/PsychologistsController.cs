using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace TecNM.Api.Modules.Psychologists;

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/psychologists")]
public sealed class PsychologistsController(PsychologistsService psychologistsService) : ControllerBase
{
    [HttpGet("me")]
    public async Task<ActionResult<PsychologistResponse>> Me(CancellationToken cancellationToken)
    {
        var psychologist = await psychologistsService.GetMeAsync(User, cancellationToken);
        return psychologist is null ? NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }) : Ok(psychologist);
    }
}
