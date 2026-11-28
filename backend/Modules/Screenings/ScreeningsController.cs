using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TecNM.Api.Modules.Appointments;

namespace TecNM.Api.Modules.Screenings;

// Límite de la petición un poco mayor que el del archivo (5 MB) para dejar espacio al multipart.
// Si el archivo pasa de 5 MB, el controller responde 413 con mensaje en es-MX.
internal static class UploadLimits
{
    public const long RequestBytes = 6 * 1024 * 1024;
}

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/screening-imports")]
public sealed class ScreeningImportsController(ScreeningImportService importService, ScreeningsQueryService queryService) : ControllerBase
{
    [HttpGet("template")]
    public async Task<IActionResult> Template(CancellationToken cancellationToken)
    {
        var result = await importService.BuildTemplateAsync(User, cancellationToken);
        if (result.Outcome != ServiceOutcome.Success) return Map(result);
        // Con BOM para que Excel respete los acentos al abrirla.
        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(result.Value!)).ToArray();
        return File(bytes, "text/csv; charset=utf-8", "tamizaje-plantilla.csv");
    }

    [HttpPost("preview")]
    [RequestSizeLimit(UploadLimits.RequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadLimits.RequestBytes)]
    public async Task<IActionResult> Preview(IFormFile? file, CancellationToken cancellationToken)
    {
        var (bytes, problem) = await ReadAsync(file, cancellationToken);
        if (problem is not null) return problem;
        return Map(await importService.PreviewAsync(User, file!.FileName, bytes!, cancellationToken));
    }

    [HttpPost]
    [RequestSizeLimit(UploadLimits.RequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadLimits.RequestBytes)]
    public async Task<IActionResult> Import(IFormFile? file, CancellationToken cancellationToken)
    {
        var (bytes, problem) = await ReadAsync(file, cancellationToken);
        if (problem is not null) return problem;
        var result = await importService.ImportAsync(User, file!.FileName, bytes!, cancellationToken);
        // 201 si se guardó una importación; 200 si no había nada nuevo (no se registra una importación vacía).
        if (result.Outcome == ServiceOutcome.Success && result.Value!.ImportId is not null)
            return StatusCode(StatusCodes.Status201Created, result.Value);
        return Map(result);
    }

    [HttpGet]
    public async Task<IActionResult> History([FromQuery] int? page, [FromQuery] int? limit, CancellationToken cancellationToken) =>
        Map(await queryService.ListImportsAsync(User, page, limit, cancellationToken));

    private static async Task<(byte[]? Bytes, IActionResult? Problem)> ReadAsync(IFormFile? file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            return (null, new BadRequestObjectResult(new { message = "Selecciona un archivo CSV con las respuestas." }));
        if (!file.FileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
            return (null, new BadRequestObjectResult(new { message = "El archivo debe ser .csv (exportado desde Google Forms)." }));
        if (file.Length > ScreeningImportService.MaxFileBytes)
            return (null, new ObjectResult(new { message = "El archivo excede 5 MB." }) { StatusCode = StatusCodes.Status413PayloadTooLarge });
        using var stream = new MemoryStream();
        await file.CopyToAsync(stream, cancellationToken);
        return (stream.ToArray(), null);
    }

    private IActionResult Map<T>(ServiceResult<T> result) => result.Outcome switch
    {
        ServiceOutcome.Success => Ok(result.Value),
        ServiceOutcome.Invalid => BadRequest(new { message = result.Message }),
        ServiceOutcome.Conflict => Conflict(new { message = result.Message }),
        ServiceOutcome.NoPsychologistProfile => NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }),
        _ => NotFound(new { message = "No se encontró el recurso." }),
    };
}

[Authorize(Roles = "Psychologist")]
[ApiController]
[Route("api/screenings")]
public sealed class ScreeningsController(ScreeningsQueryService queryService) : ControllerBase
{
    [HttpGet("students")]
    public async Task<IActionResult> Students(
        [FromQuery] string? q, [FromQuery] bool critical, [FromQuery] string? instrument, [FromQuery] string? level,
        [FromQuery] string? from, [FromQuery] string? to, [FromQuery] bool lastImport, [FromQuery] string? sort,
        [FromQuery] int? page, [FromQuery] int? limit, [FromQuery] string? group, CancellationToken cancellationToken) =>
        Map(await queryService.ListAsync(User,
            new ScreeningListQuery(q, critical, instrument, level, from, to, lastImport, sort, page, limit, group), cancellationToken));

    [HttpGet("summary")]
    public async Task<IActionResult> Summary(CancellationToken cancellationToken) =>
        Map(await queryService.SummaryAsync(User, cancellationToken));

    [HttpGet("students/{studentId:guid}")]
    public async Task<IActionResult> Student(Guid studentId, CancellationToken cancellationToken) =>
        Map(await queryService.GetStudentAsync(User, studentId, cancellationToken));

    private IActionResult Map<T>(ServiceResult<T> result) => result.Outcome switch
    {
        ServiceOutcome.Success => Ok(result.Value),
        ServiceOutcome.Invalid => BadRequest(new { message = result.Message }),
        ServiceOutcome.NoPsychologistProfile => NotFound(new { message = "La cuenta no tiene una ficha de psicólogo vigente." }),
        _ => NotFound(new { message = "No encontramos tamizajes de este alumno." }),
    };
}
