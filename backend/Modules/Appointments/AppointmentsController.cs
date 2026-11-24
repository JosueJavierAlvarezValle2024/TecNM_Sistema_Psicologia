using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace TecNM.Api.Modules.Appointments;

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/appointments")]
public sealed class AppointmentsController(AppointmentsService appointmentsService) : ControllerBase
{
    [HttpGet("today")]
    public async Task<ActionResult<IReadOnlyList<AppointmentResponse>>> Today(CancellationToken cancellationToken) =>
        ToActionResult(await appointmentsService.GetTodayAsync(User, cancellationToken));

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AppointmentResponse>>> List(
        [FromQuery] string? from, [FromQuery] string? to, [FromQuery] string? status,
        [FromQuery] string? studentId, CancellationToken cancellationToken) =>
        ToActionResult(await appointmentsService.ListAsync(User, from, to, status, studentId, cancellationToken));

    [HttpGet("students")]
    public async Task<ActionResult<IReadOnlyList<StudentSearchResult>>> SearchStudents(
        [FromQuery] string? q, CancellationToken cancellationToken) =>
        ToActionResult(await appointmentsService.SearchStudentsAsync(User, q, cancellationToken));

    [HttpPost]
    public async Task<ActionResult<AppointmentResponse>> Create(
        [FromBody] CreateAppointmentRequest? request, CancellationToken cancellationToken)
    {
        var result = await appointmentsService.CreateAsync(User, request, cancellationToken);
        return result.Outcome == ServiceOutcome.Success
            ? StatusCode(StatusCodes.Status201Created, result.Value)
            : ToActionResult(result);
    }

    [HttpPatch("{id:guid}/status")]
    public async Task<ActionResult<AppointmentResponse>> UpdateStatus(
        Guid id, [FromBody] UpdateAppointmentStatusRequest? request, CancellationToken cancellationToken) =>
        ToActionResult(await appointmentsService.UpdateStatusAsync(User, id, request, cancellationToken));

    private ActionResult<T> ToActionResult<T>(ServiceResult<T> result) => result.Outcome switch
    {
        ServiceOutcome.Success => Ok(result.Value),
        ServiceOutcome.Invalid => BadRequest(new { message = result.Message }),
        ServiceOutcome.Conflict => Conflict(new { message = result.Message }),
        ServiceOutcome.NoPsychologistProfile => NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }),
        _ => NotFound(new { message = "No se encontró la cita." }),
    };
}
