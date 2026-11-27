using System.Text.Json;
using TecNM.Api.Core.Entities;

namespace TecNM.Api.Modules.Instruments;

// Respuestas tal como llegan (de la API manual o de una fila importada), antes de validar.
public sealed record AnswerInput(
    Dictionary<string, int>? Answers,
    Dictionary<string, Dictionary<string, int>>? SubstanceAnswers,
    int? FunctionalDifficulty,
    string? TraumaticEvent,
    string? Notes);

// Respuestas ya validadas, listas para ScoringService y para guardar.
public sealed record ValidatedAnswers(
    Dictionary<int, int> Standard,
    List<SubstanceAnswers> Substances,
    int? FunctionalDifficulty,
    string? TraumaticEvent,
    string? Notes);

// Validaciones de la Fase 3, compartidas por la aplicación manual (InstrumentsService) y por la importación
// de tamizajes (ScreeningImportService). Mismos mensajes y mismo orden que antes: la API manual no cambia.
public static class AssessmentAnswerValidator
{
    public const string Assist = "ASSISTA";
    public const string Gad7 = "GAD7";
    public const string Cries8 = "CRIES8";
    public static readonly string[] AssistKeys = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    // Devuelve el mensaje de error en es-MX, o null si todo es válido (y entonces `result` trae las respuestas).
    public static string? Validate(ClinicalInstrument instrument, IReadOnlyList<AssistSubstance> substances,
        AnswerInput input, out ValidatedAnswers result)
    {
        result = new ValidatedAnswers([], [], null, null, null);
        var items = instrument.Items.OrderBy(item => item.SortOrder).ToList();
        var standard = new Dictionary<int, int>();
        var substanceAnswers = new List<SubstanceAnswers>();
        string? error;
        if (instrument.Code == Assist)
        {
            if (input.Answers is not null) return "ASSIST-A se responde por sustancia.";
            error = ValidateAssist(input.SubstanceAnswers, items, substances, substanceAnswers);
        }
        else
        {
            if (input.SubstanceAnswers is not null) return "Solo ASSIST-A se responde por sustancia.";
            error = ValidateStandard(input.Answers, items, standard);
        }
        if (error is not null) return error;

        if (input.FunctionalDifficulty is not null && instrument.Code != Gad7)
            return "La pregunta funcional solo pertenece a GAD-7.";
        if (input.FunctionalDifficulty is not (null or (>= 0 and <= 3)))
            return "La respuesta de la pregunta funcional no es válida.";

        var traumaticEvent = input.TraumaticEvent?.Trim();
        if (instrument.Code == Cries8)
        {
            if (string.IsNullOrEmpty(traumaticEvent)) return "Describe el evento traumático.";
            if (traumaticEvent.Length > 1000) return "La descripción del evento no puede exceder 1000 caracteres.";
        }
        else if (!string.IsNullOrEmpty(traumaticEvent))
        {
            return "El evento traumático solo se captura en CRIES-8.";
        }

        var notes = input.Notes?.Trim();
        if (notes is { Length: > 2000 }) return "Las notas no pueden exceder 2000 caracteres.";

        result = new ValidatedAnswers(standard, substanceAnswers, input.FunctionalDifficulty,
            instrument.Code == Cries8 ? traumaticEvent : null, string.IsNullOrEmpty(notes) ? null : notes);
        return null;
    }

    // Todas las preguntas, sin sobrantes, y cada valor dentro de las opciones de su ítem.
    private static string? ValidateStandard(Dictionary<string, int>? answers, List<InstrumentItem> items, Dictionary<int, int> result)
    {
        if (answers is null || answers.Count == 0)
            return $"Responde las {items.Count} preguntas del instrumento.";
        foreach (var (key, value) in answers)
        {
            var item = int.TryParse(key, out var number) ? items.FirstOrDefault(entry => entry.ItemNumber == number) : null;
            if (item is null) return $"La pregunta «{key}» no pertenece a este instrumento.";
            if (!ParseOptions(item.ResponseOptions).Any(option => option.Value == value))
                return $"El valor {value} no es una opción válida para la pregunta {number}.";
            result[number] = value;
        }
        var missing = items.Count(item => !result.ContainsKey(item.ItemNumber));
        return missing switch
        {
            0 => null,
            1 => "Falta 1 pregunta por responder.",
            _ => $"Faltan {missing} preguntas por responder.",
        };
    }

    // ASSIST-A: las 7 sustancias con P1; P2–P7 obligatorias con P1 = Sí y prohibidas con P1 = No.
    private static string? ValidateAssist(Dictionary<string, Dictionary<string, int>>? answers, List<InstrumentItem> items,
        IReadOnlyList<AssistSubstance> catalog, List<SubstanceAnswers> result)
    {
        if (answers is null || answers.Count == 0) return "Responde el instrumento para cada sustancia.";
        var unknown = answers.Keys.FirstOrDefault(key => catalog.All(substance => substance.Name != key));
        if (unknown is not null) return $"La sustancia «{unknown}» no pertenece a ASSIST-A.";

        foreach (var substance in catalog)
        {
            if (!answers.TryGetValue(substance.Name, out var responses))
                return $"Falta responder la sustancia {substance.Name}.";
            var extra = responses.Keys.FirstOrDefault(key => !AssistKeys.Contains(key));
            if (extra is not null) return $"La pregunta «{extra}» no pertenece a ASSIST-A.";
            if (!responses.TryGetValue("P1", out var p1)) return $"Falta la pregunta P1 de {substance.Name}.";

            var parsed = new Dictionary<int, int>();
            foreach (var item in items)
            {
                var key = $"P{item.ItemNumber}";
                if (!responses.TryGetValue(key, out var value))
                {
                    if (p1 == 1) return $"Falta la pregunta {key} de {substance.Name}.";
                    continue;
                }
                if (p1 == 0 && item.ItemNumber > 1)
                    return $"Si {substance.Name} nunca se ha usado (P1 = No), no se responden P2 a P7.";
                if (!ParseOptions(item.ResponseOptions).Any(option => option.Value == value))
                    return $"El valor {value} no es una opción válida para {key} de {substance.Name}.";
                parsed[item.ItemNumber] = value;
            }
            result.Add(new SubstanceAnswers(substance.Name, parsed));
        }
        return null;
    }

    // Forma del plan (5.6): { "1": 2, ... } o { "Tabaco": { "P1": 1, ... }, ... }.
    public static string BuildRawAnswers(string code, ValidatedAnswers answers)
    {
        if (code == Assist)
            return JsonSerializer.Serialize(answers.Substances.ToDictionary(
                substance => substance.Name,
                substance => substance.Responses.OrderBy(pair => pair.Key).ToDictionary(pair => $"P{pair.Key}", pair => pair.Value)));
        var raw = answers.Standard.OrderBy(pair => pair.Key).ToDictionary(pair => pair.Key.ToString(), pair => pair.Value);
        if (answers.FunctionalDifficulty is not null) raw["functional"] = answers.FunctionalDifficulty.Value;
        return JsonSerializer.Serialize(raw);
    }

    public static IReadOnlyList<ResponseOption> ParseOptions(string json) =>
        JsonSerializer.Deserialize<List<ResponseOption>>(json, JsonOptions) ?? [];
}
