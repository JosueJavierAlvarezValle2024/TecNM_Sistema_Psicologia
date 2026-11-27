using System.Text.Json;

namespace TecNM.Api.Modules.Instruments;

public sealed record SubstanceAnswers(string Name, IReadOnlyDictionary<int, int> Responses);

public sealed record ScoringResult(
    int? TotalScore,
    string RiskLevel,
    bool CriticalFlag,
    string? CriticalDetails,
    string ComputedScoresJson);

// Cálculo puro de los 5 instrumentos (plan, sección 6). No toca la base ni HTTP.
// Recibe respuestas YA validadas por InstrumentsService (todas presentes y con valores de la escala).
// Puntos de corte y textos copiados del plan; no se cambian.
public sealed class ScoringService
{
    public const string AssistNoUse = "Sin uso reportado";

    public ScoringResult Score(string instrumentCode, IReadOnlyDictionary<int, int> answers,
        IReadOnlyList<SubstanceAnswers> substances) => instrumentCode switch
    {
        "GAD7" => ScoreGad7(answers),
        "PHQ9A" => ScorePhq9A(answers),
        "CRIES8" => ScoreCries8(answers),
        "ASQA" => ScoreAsqA(answers),
        "ASSISTA" => ScoreAssistA(substances),
        _ => throw new ArgumentOutOfRangeException(nameof(instrumentCode)),
    };

    // 6.1 GAD-7: suma de 7 ítems (0–3), rango 0–21.
    public ScoringResult ScoreGad7(IReadOnlyDictionary<int, int> answers)
    {
        var total = SumItems(answers, 1, 7);
        var level = total switch
        {
            <= 4 => "Mínima",
            <= 9 => "Leve",
            <= 14 => "Moderada",
            _ => "Grave",
        };
        return new ScoringResult(total, level, false, null, Json(new { total, level }));
    }

    // 6.2 PHQ-9A: suma de 9 ítems (0–3), rango 0–27. Ítem 9 > 0 = alerta crítica, sin importar el total.
    public ScoringResult ScorePhq9A(IReadOnlyDictionary<int, int> answers)
    {
        var total = SumItems(answers, 1, 9);
        var item9 = answers[9];
        var criticalFlag = item9 > 0;
        var level = total switch
        {
            <= 4 => "Sin depresión o mínima",
            <= 9 => "Depresión leve",
            <= 14 => "Depresión moderada",
            <= 19 => "Depresión moderadamente grave",
            _ => "Depresión grave",
        };
        return new ScoringResult(
            total, level, criticalFlag,
            criticalFlag ? $"Ítem 9 (ideación suicida) respondido con valor {item9} — requiere evaluación inmediata" : null,
            Json(new { total, level, item9_flag = criticalFlag }));
    }

    // 6.3 CRIES-8: escala 0, 1, 3, 5. Intrusión = 1+3+5+7; Evitación = 2+4+6+8; total 0–40; corte ≥17.
    public ScoringResult ScoreCries8(IReadOnlyDictionary<int, int> answers)
    {
        var intrusion = answers[1] + answers[3] + answers[5] + answers[7];
        var evitacion = answers[2] + answers[4] + answers[6] + answers[8];
        var total = intrusion + evitacion;
        var level = total >= 17 ? "Alto riesgo de Estrés Postraumático" : "Sin indicios clínicos de TEPT";
        return new ScoringResult(total, level, false, null, Json(new { intrusion, evitacion, total, level }));
    }

    // 6.4 ASQ-A: Sí (1) en la pregunta 5 = riesgo inmediato y alerta crítica, sin importar el resto.
    public ScoringResult ScoreAsqA(IReadOnlyDictionary<int, int> answers)
    {
        var immediateRisk = answers[5] == 1;
        var anyPositive = Enumerable.Range(1, 4).Any(number => answers[number] == 1);
        var result = immediateRisk ? "RiesgoInmediato" : anyPositive ? "Positivo" : "Negativo";
        return new ScoringResult(
            null, result, immediateRisk,
            immediateRisk ? "Pregunta 5 positiva — RIESGO INMEDIATO. No dejar al alumno solo, notificar autoridades." : null,
            Json(new { result, immediate_risk = immediateRisk }));
    }

    // 6.5 ASSIST-A: puntaje por sustancia = P2+P3+P4+P5+P6+P7 (P1 no suma). P1 = No → 0 y "Sin uso reportado".
    // Alcohol: Bajo 0–10, Moderado 11–26, Alto ≥27. Otras: Bajo 0–3, Moderado 4–26, Alto ≥27.
    // Nivel general (decisión 4): el más alto, con Alto > Moderado > Bajo > Sin uso reportado.
    public ScoringResult ScoreAssistA(IReadOnlyList<SubstanceAnswers> substances)
    {
        var scores = new Dictionary<string, object>();
        var overallLevel = AssistNoUse;
        foreach (var substance in substances)
        {
            string level;
            var score = 0;
            if (substance.Responses[1] == 0)
            {
                level = AssistNoUse;
            }
            else
            {
                score = SumItems(substance.Responses, 2, 7);
                level = substance.Name == "Alcohol"
                    ? score switch { <= 10 => "Bajo", <= 26 => "Moderado", _ => "Alto" }
                    : score switch { <= 3 => "Bajo", <= 26 => "Moderado", _ => "Alto" };
            }
            scores[substance.Name] = new { score, level };
            if (AssistRank(level) > AssistRank(overallLevel)) overallLevel = level;
        }
        return new ScoringResult(null, overallLevel, false, null, Json(scores));
    }

    private static int AssistRank(string level) => level switch
    {
        "Alto" => 3,
        "Moderado" => 2,
        "Bajo" => 1,
        _ => 0,
    };

    private static int SumItems(IReadOnlyDictionary<int, int> answers, int from, int to) =>
        Enumerable.Range(from, to - from + 1).Sum(number => answers[number]);

    private static string Json(object value) => JsonSerializer.Serialize(value);
}
