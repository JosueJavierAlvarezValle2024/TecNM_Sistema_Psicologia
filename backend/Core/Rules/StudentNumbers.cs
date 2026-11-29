using System.Text.RegularExpressions;

namespace TecNM.Api.Core.Rules;

// Regla de matrícula del alumno: ÚNICA fuente de verdad (specs/student-number.spec.md).
// Una letra (la de la carrera) seguida de 8 o 9 dígitos: 9 a 10 caracteres.
// Antes de validar, buscar o deduplicar: quitar espacios al inicio y al final y pasar a mayúsculas.
// Una matrícula que no cumple es inválida e inexistente. No se verifica que la letra coincida con la carrera.
public static partial class StudentNumbers
{
    public const string Pattern = "^[A-Z][0-9]{8,9}$";

    public const string FormatHint = "una letra (la de la carrera) seguida de 8 o 9 dígitos, por ejemplo I21500123";

    // Letras conocidas del campus, SOLO como referencia (datos de prueba y documentación). No se usa para rechazar:
    // la validación acepta cualquier letra de la A a la Z.
    public static readonly IReadOnlyDictionary<char, string> KnownProgramLetters = new Dictionary<char, string>
    {
        ['N'] = "Ingeniería Industrial",
        ['I'] = "Ingeniería Informática",
        ['G'] = "Ingeniería en Gestión Empresarial",
        ['M'] = "Ingeniería Mecánica",
        ['H'] = "Ingeniería en Energías Renovables",
        ['E'] = "Ingeniería Electrónica",
    };

    // [A-Z] y [0-9] son ASCII: sin acentos, sin Ñ y sin dígitos de otros alfabetos.
    [GeneratedRegex(Pattern, RegexOptions.CultureInvariant)]
    private static partial Regex Format();

    // Quita los espacios del inicio y del final (incluido el de no separación) y pasa a mayúsculas.
    // Los espacios intermedios se conservan, así "I 21500123" sigue siendo inválida.
    public static string Normalize(string? raw) => (raw ?? string.Empty).Trim().ToUpperInvariant();

    public static bool IsValid(string normalized) => Format().IsMatch(normalized);

    public static bool TryNormalize(string? raw, out string normalized)
    {
        normalized = Normalize(raw);
        return IsValid(normalized);
    }

    public static string InvalidMessage(string value) => $"Matrícula inválida: «{value}». Debe ser {FormatHint}.";
}
