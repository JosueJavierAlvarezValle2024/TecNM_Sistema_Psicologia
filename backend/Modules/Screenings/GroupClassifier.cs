using System.Globalization;
using System.Text.Json;

namespace TecNM.Api.Modules.Screenings;

// Una aplicación visible para el psicólogo que consulta (importada, o manual aplicada por él).
public sealed record AssessmentFact(
    Guid Id, string InstrumentCode, string RiskLevel, int? TotalScore, bool CriticalFlag,
    DateTimeOffset AppliedAt, string Source, string? ComputedScores);

// Grupo de atención A/B/C/D (spec specs/classification.spec.md). Función pura: no lee la base ni guarda nada.
// El grupo se calcula cada vez que se consulta (D-1), así siempre coincide con las aplicaciones guardadas.
// Las reglas D-3 a D-9 son provisionales, pendientes de validar por el departamento (plan, sección 11).
public static class GroupClassifier
{
    public const string Kind_CriticalAlert = "CriticalAlert";
    public const string Kind_InstrumentLevel = "InstrumentLevel";
    public const string Kind_NotAnswered = "NotAnswered";

    private static readonly TimeZoneInfo ClinicZone = TimeZoneInfo.FindSystemTimeZoneById("America/Monterrey");
    private static readonly string[] Order = ["GAD7", "PHQ9A", "CRIES8", "ASQA", "ASSISTA"];
    // Batería base (D-8). CRIES-8 es opcional: solo si el alumno vivió un evento traumático.
    public static readonly string[] Core = ["GAD7", "PHQ9A", "ASQA", "ASSISTA"];
    public static readonly string[] Groups = ["A", "B", "C", "D"];

    private static readonly Dictionary<string, string> Names = new()
    {
        ["GAD7"] = "GAD-7", ["PHQ9A"] = "PHQ-9A", ["CRIES8"] = "CRIES-8", ["ASQA"] = "ASQ-A", ["ASSISTA"] = "ASSIST-A",
    };

    // Mapa de grupos del plan (sección 6.6); el texto de A según D-11.
    private static readonly Dictionary<string, (string Label, string Action)> GroupInfo = new()
    {
        ["A"] = ("Sin riesgo detectado en el tamizaje", "Psicoeducación y fortalecimiento"),
        ["B"] = ("Riesgo leve", "Vigilancia clínica, preconsulta"),
        ["C"] = ("Riesgo moderado", "Valoración profesional, posible derivación"),
        ["D"] = ("Riesgo grave", "Protocolo institucional + derivación urgente"),
    };

    // Regla 2: nivel (texto exacto que guarda ScoringService) → grupo. Manda la tabla del plan, no el código de ejemplo.
    private static readonly Dictionary<string, Dictionary<string, string>> LevelGroups = new()
    {
        ["GAD7"] = new() { ["Mínima"] = "A", ["Leve"] = "B", ["Moderada"] = "C", ["Grave"] = "D" },
        ["PHQ9A"] = new()
        {
            ["Sin depresión o mínima"] = "A", ["Depresión leve"] = "B", ["Depresión moderada"] = "C",
            ["Depresión moderadamente grave"] = "D", // D-4
            ["Depresión grave"] = "D",
        },
        ["CRIES8"] = new() { ["Sin indicios clínicos de TEPT"] = "A", ["Alto riesgo de Estrés Postraumático"] = "C" }, // D-5
        ["ASQA"] = new() { ["Negativo"] = "A", ["Positivo"] = "C", ["RiesgoInmediato"] = "D" },
        // ASSIST-A por sustancia: Bajo → A (tabla: mínimo/bajo); Alto → D (D-6). Tabaco igual que las demás (D-7).
        ["ASSISTA"] = new() { ["Sin uso reportado"] = "A", ["Bajo"] = "A", ["Moderado"] = "C", ["Alto"] = "D" },
    };

    private static readonly Dictionary<string, string> CriticalItem = new()
    {
        ["PHQ9A"] = "PHQ-9A ítem 9 (ideación suicida)",
        ["ASQA"] = "ASQ-A pregunta 5 (riesgo inmediato)",
    };

    public static StudentClassification Classify(IReadOnlyCollection<AssessmentFact> facts, IReadOnlyList<string> substanceOrder)
    {
        // La más reciente de cada instrumento. En empate de fecha, la de MAYOR RIESGO (un empate nunca esconde el
        // resultado más preocupante); si también empatan en riesgo, la de id mayor, solo para que sea determinista.
        var latest = facts.GroupBy(fact => fact.InstrumentCode)
            .ToDictionary(group => group.Key, group => group
                .OrderByDescending(fact => fact.AppliedAt).ThenByDescending(RiskRank).ThenByDescending(fact => fact.Id).First());
        var reasons = new List<Reason>();

        // Regla 1 (D-3): toda alerta crítica registrada, la más reciente o una anterior, lleva a D.
        foreach (var fact in facts.Where(fact => fact.CriticalFlag).OrderByDescending(fact => fact.AppliedAt).ThenByDescending(fact => fact.Id))
        {
            var inHistory = latest[fact.InstrumentCode].Id != fact.Id;
            var item = CriticalItem.GetValueOrDefault(fact.InstrumentCode, Names.GetValueOrDefault(fact.InstrumentCode, fact.InstrumentCode));
            reasons.Add(new Reason(Kind_CriticalAlert, fact.InstrumentCode, null, fact.RiskLevel, fact.TotalScore, fact,
                "D", $"Alerta crítica{(inHistory ? " en el historial" : "")}: {item} ({Origin(fact)}).", 0));
        }

        // Regla 2: el nivel de la aplicación más reciente de cada instrumento.
        var missing = new List<string>();
        foreach (var code in Order)
        {
            if (!latest.TryGetValue(code, out var fact))
            {
                if (Core.Contains(code)) missing.Add(code);
                reasons.Add(new Reason(Kind_NotAnswered, code, null, null, null, null, null,
                    code == "CRIES8" ? "CRIES-8: sin responder (opcional; solo si hubo un evento traumático)."
                        : $"{Names[code]}: sin aplicación registrada; el tamizaje está incompleto.", 2));
                continue;
            }
            if (code == "ASSISTA")
            {
                reasons.Add(AssistReason(fact, substanceOrder));
                continue;
            }
            var group = LevelGroups[code].GetValueOrDefault(fact.RiskLevel);
            if (group is null)
            {
                // Un nivel que estas reglas no conocen no se adivina: el instrumento cuenta como faltante.
                if (Core.Contains(code)) missing.Add(code);
                reasons.Add(new Reason(Kind_NotAnswered, code, null, fact.RiskLevel, fact.TotalScore, fact, null,
                    $"{Names[code]}: nivel «{fact.RiskLevel}» no reconocido por las reglas de clasificación.", 2));
                continue;
            }
            var score = fact.TotalScore is null ? "" : $", puntaje {fact.TotalScore}";
            reasons.Add(new Reason(Kind_InstrumentLevel, code, null, fact.RiskLevel, fact.TotalScore, fact, group,
                $"{Names[code]}: {LevelText(fact.RiskLevel)}{score} ({Origin(fact)}) → grupo {group}.", 1));
        }

        // Regla 3: el grupo más alto. Regla 4 (D-8): con la batería base incompleta nunca se asigna A.
        var highest = reasons.Where(reason => reason.Group is not null).Select(reason => reason.Group!).DefaultIfEmpty().Max(Rank);
        string? final = highest == 0 ? null : Groups[highest - 1];
        if (missing.Count > 0 && final is "A") final = null;

        var ordered = reasons
            .Select(reason => reason with { Decisive = final is not null && reason.Group == final })
            .OrderByDescending(reason => reason.Decisive).ThenBy(reason => reason.Section)
            .Select(reason => new ClassificationReason(reason.Kind, reason.InstrumentCode, reason.Substance, reason.RiskLevel,
                reason.TotalScore, reason.Fact?.AppliedAt, reason.Fact?.Source, reason.Fact?.Id, reason.Group, reason.Decisive, reason.Text))
            .ToList();
        return new StudentClassification(final, final is null ? null : GroupInfo[final].Label, final is null ? null : GroupInfo[final].Action,
            missing.Count > 0, missing, ordered);
    }

    // ASSIST-A: cada sustancia por separado; manda la más alta (en empate, la primera del catálogo).
    private static Reason AssistReason(AssessmentFact fact, IReadOnlyList<string> substanceOrder)
    {
        var bySubstance = ReadSubstances(fact.ComputedScores);
        var top = bySubstance
            .Select(entry => (Name: entry.Key, entry.Value.Score, entry.Value.Level,
                Group: LevelGroups["ASSISTA"].GetValueOrDefault(entry.Value.Level), Index: IndexOf(substanceOrder, entry.Key)))
            .Where(entry => entry.Group is not null && entry.Level != "Sin uso reportado")
            .OrderByDescending(entry => Rank(entry.Group)).ThenByDescending(entry => AssistRank(entry.Level)).ThenBy(entry => entry.Index)
            .FirstOrDefault();
        if (top.Name is null)
        {
            if (bySubstance.Count == 0 && LevelGroups["ASSISTA"].GetValueOrDefault(fact.RiskLevel) is { } overall && fact.RiskLevel != "Sin uso reportado")
                // Sin detalle por sustancia: se usa el nivel general (el más alto de las sustancias).
                return new Reason(Kind_InstrumentLevel, "ASSISTA", null, fact.RiskLevel, null, fact, overall,
                    $"ASSIST-A: {fact.RiskLevel} ({Origin(fact)}) → grupo {overall}.", 1);
            return new Reason(Kind_InstrumentLevel, "ASSISTA", null, fact.RiskLevel, null, fact, "A",
                $"ASSIST-A: sin uso reportado de ninguna sustancia ({Origin(fact)}) → grupo A.", 1);
        }
        return new Reason(Kind_InstrumentLevel, "ASSISTA", top.Name, top.Level, top.Score, fact, top.Group,
            $"ASSIST-A: sustancia más alta {top.Name}, {top.Level}, puntaje {top.Score} ({Origin(fact)}) → grupo {top.Group}.", 1);
    }

    private static Dictionary<string, (int Score, string Level)> ReadSubstances(string? json)
    {
        var result = new Dictionary<string, (int, string)>();
        if (string.IsNullOrWhiteSpace(json)) return result;
        using var document = JsonDocument.Parse(json);
        if (document.RootElement.ValueKind != JsonValueKind.Object) return result;
        foreach (var property in document.RootElement.EnumerateObject())
        {
            if (property.Value.ValueKind != JsonValueKind.Object) continue;
            if (!property.Value.TryGetProperty("level", out var level) || level.ValueKind != JsonValueKind.String) continue;
            var score = property.Value.TryGetProperty("score", out var value) && value.TryGetInt32(out var number) ? number : 0;
            result[property.Name] = (score, level.GetString()!);
        }
        return result;
    }

    // Riesgo de una aplicación, solo para desempatar fechas iguales: alerta crítica > D > C > B > A > nivel desconocido.
    // En ASSIST-A, a igual grupo, cuenta el nivel general (Alto > Moderado > Bajo > Sin uso).
    private static int RiskRank(AssessmentFact fact)
    {
        if (fact.CriticalFlag) return 100;
        var group = LevelGroups.GetValueOrDefault(fact.InstrumentCode)?.GetValueOrDefault(fact.RiskLevel);
        return Rank(group) * 10 + (fact.InstrumentCode == "ASSISTA" ? AssistRank(fact.RiskLevel) : 0);
    }

    public static string? LabelOf(string? group) => group is null ? null : GroupInfo[group].Label;

    private static int Rank(string? group) => group is null ? 0 : Array.IndexOf(Groups, group) + 1;
    private static int AssistRank(string level) => level switch { "Alto" => 3, "Moderado" => 2, "Bajo" => 1, _ => 0 };
    private static int IndexOf(IReadOnlyList<string> list, string value)
    {
        for (var index = 0; index < list.Count; index++) if (list[index] == value) return index;
        return int.MaxValue;
    }
    private static string LevelText(string level) => level == "RiesgoInmediato" ? "Riesgo inmediato" : level;

    // Fuente y fecha de cada resultado (D-2): "tamizaje del 05/11/2026" o "aplicado en consulta el 27/11/2026".
    private static string Origin(AssessmentFact fact)
    {
        var date = TimeZoneInfo.ConvertTime(fact.AppliedAt, ClinicZone).ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
        return fact.Source == "Import" ? $"tamizaje del {date}" : $"aplicado en consulta el {date}";
    }

    // Section: 0 alertas, 1 instrumentos, 2 sin responder (orden dentro de los no decisivos).
    private sealed record Reason(string Kind, string? InstrumentCode, string? Substance, string? RiskLevel, int? TotalScore,
        AssessmentFact? Fact, string? Group, string Text, int Section, bool Decisive = false);
}
