using System.Globalization;
using System.Text;

namespace TecNM.Api.Modules.Screenings;

// Una fila de respuestas, sin importar de dónde vino (CSV hoy; Google Sheets en el futuro).
// RowNumber es el número de fila como lo ve una hoja de cálculo (la 1 son los encabezados).
public sealed record SubmissionRow(int RowNumber, IReadOnlyList<string> Cells);

public sealed record SubmissionTable(IReadOnlyList<string> Headers, IReadOnlyList<SubmissionRow> Rows);

// Lector de CSV propio (RFC 4180), sin paquetes externos:
// - comillas dobles para campos con comas, saltos de línea o comillas ("" = una comilla);
// - fin de línea LF, CRLF o CR;
// - quita el BOM UTF-8; rechaza bytes que no son UTF-8 válido;
// - separador "," (Google Forms) o ";" (si el archivo se volvió a guardar en Excel), detectado en los encabezados.
// No sabe nada de instrumentos ni de alumnos: solo entrega encabezados y filas.
public static class CsvSubmissionReader
{
    private static readonly UTF8Encoding StrictUtf8 = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);

    public static SubmissionTable Read(byte[] bytes, out string? error)
    {
        error = null;
        string text;
        try
        {
            text = StrictUtf8.GetString(bytes);
        }
        catch (DecoderFallbackException)
        {
            error = "El archivo no está en UTF-8. Descárgalo de nuevo desde Google Forms sin abrirlo en Excel.";
            return new SubmissionTable([], []);
        }
        if (text.Length > 0 && text[0] == '﻿') text = text[1..];

        var delimiter = DetectDelimiter(text);
        var records = Parse(text, delimiter, out var unterminated);
        if (unterminated)
        {
            error = "El archivo tiene comillas sin cerrar; no se puede leer.";
            return new SubmissionTable([], []);
        }
        // Se descartan los renglones totalmente vacíos (por ejemplo, el salto de línea final).
        var nonEmpty = records.Where(record => record.Fields.Any(field => field.Length > 0)).ToList();
        if (nonEmpty.Count == 0)
        {
            error = "El archivo está vacío.";
            return new SubmissionTable([], []);
        }
        var headers = nonEmpty[0].Fields.Select(field => field.Trim()).ToList();
        var rows = nonEmpty.Skip(1)
            .Select(record => new SubmissionRow(record.Number, record.Fields))
            .ToList();
        return new SubmissionTable(headers, rows);
    }

    // Cuenta comas y puntos y comas de la primera línea lógica (fuera de comillas).
    private static char DetectDelimiter(string text)
    {
        int commas = 0, semicolons = 0;
        var quoted = false;
        foreach (var character in text)
        {
            if (character == '"') quoted = !quoted;
            else if (!quoted && (character == '\n' || character == '\r')) break;
            else if (!quoted && character == ',') commas++;
            else if (!quoted && character == ';') semicolons++;
        }
        return semicolons > commas ? ';' : ',';
    }

    private sealed record Record(int Number, List<string> Fields);

    private static List<Record> Parse(string text, char delimiter, out bool unterminated)
    {
        var records = new List<Record>();
        var fields = new List<string>();
        var field = new StringBuilder();
        var quoted = false;
        var recordNumber = 1;
        var index = 0;
        unterminated = false;

        void EndField()
        {
            fields.Add(field.ToString());
            field.Clear();
        }
        void EndRecord()
        {
            EndField();
            records.Add(new Record(recordNumber++, fields));
            fields = [];
        }

        while (index < text.Length)
        {
            var character = text[index];
            if (quoted)
            {
                if (character == '"')
                {
                    if (index + 1 < text.Length && text[index + 1] == '"')
                    {
                        field.Append('"');
                        index += 2;
                        continue;
                    }
                    quoted = false;
                }
                else
                {
                    field.Append(character);
                }
                index++;
                continue;
            }

            if (character == '"' && field.Length == 0) quoted = true;
            else if (character == delimiter) EndField();
            else if (character == '\r')
            {
                EndRecord();
                if (index + 1 < text.Length && text[index + 1] == '\n') index++;
            }
            else if (character == '\n') EndRecord();
            else field.Append(character);
            index++;
        }

        if (quoted) unterminated = true;
        if (field.Length > 0 || fields.Count > 0) EndRecord();
        return records;
    }
}

// Clave de comparación: sin acentos, en minúsculas y solo letras y dígitos
// (se ignoran espacios, signos de puntuación y los distintos tipos de guion).
// "Más de la mitad de los días" → "masdelamitaddelosdias"; "1–2 veces" y "1-2 veces" → "12veces".
public static class TextKey
{
    public static string Of(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        var builder = new StringBuilder(value.Length);
        foreach (var character in value.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark) continue;
            if (char.IsLetterOrDigit(character)) builder.Append(char.ToLowerInvariant(character));
        }
        return builder.ToString();
    }
}
