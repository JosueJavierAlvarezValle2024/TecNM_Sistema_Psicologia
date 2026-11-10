using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using TecNM.Api.Data;
using TecNM.Api.Modules.People;

namespace TecNM.Api.Modules.Psychologists;

public sealed class PsychologistsService(TecNMDbContext dbContext)
{
    public async Task<PsychologistResponse?> GetMeAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(principal.FindFirst("person_id")?.Value, out var personId))
            return null;

        var psychologist = await dbContext.Psychologists
            .Include(item => item.Employee).ThenInclude(item => item.Person)
            .Include(item => item.Employee).ThenInclude(item => item.Department)
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.PersonId == personId && item.IsActive, cancellationToken);
        if (psychologist is null) return null;

        var employee = psychologist.Employee;
        return new PsychologistResponse(
            psychologist.PersonId,
            PersonMapping.FullName(employee.Person),
            employee.Person.InstitutionalEmail,
            psychologist.LicenseNumber,
            psychologist.Specialty,
            psychologist.IsActive,
            new DirectoryEmployeeResponse(
                employee.PersonId, employee.EmployeeNumber, employee.JobTitle, employee.HireDate,
                employee.IsActive, employee.IsTeacher, employee.IsAdministrative,
                new CatalogResponse(employee.Department.Id, employee.Department.Code,
                    employee.Department.Name, employee.Department.IsActive)));
    }
}
