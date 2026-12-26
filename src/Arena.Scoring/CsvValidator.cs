using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

using System.Globalization;
using CsvHelper;
using CsvHelper.Configuration;

namespace Arena.Scoring;

public record ParsedCsv(string[] Header, List<string> Ids,
                        Dictionary<string, double> Values, List<string> Errors)
{
    public bool IsValid => Errors.Count == 0;
}

public static class CsvValidator
{
    private const int MaxErrors = 10;
    private static string Cut(string s)
    {
        if (s.Length <= 20)
            return s;
        return s[..20] + "...";
    }

    public static ParsedCsv Parse(Stream stream)
    {
        var errors = new List<string>();
        var ids = new List<string>();                  // keeps the file's row order
        var values = new Dictionary<string, double>(); // fast lookup by id
        var header = Array.Empty<string>();

        var config = new CsvConfiguration(CultureInfo.InvariantCulture)
        {
            BadDataFound = null,        // we report problems ourselves
            MissingFieldFound = null
        };

        using var reader = new StreamReader(stream);
        using var csv = new CsvReader(reader, config);

        if (!csv.Read())
        {
            errors.Add("Your file is empty");
            return new ParsedCsv(header, ids, values, errors);
        }

        csv.ReadHeader();
        header = csv.HeaderRecord!;

        if(header.Length != 2)
        {
            errors.Add("Your file must have exactly 2 columns");
            return new ParsedCsv(header, ids, values, errors);
        }


        // 2. ROWS
        while (errors.Count < MaxErrors && csv.Read())
        {
            int row = csv.Parser.Row;   // row number in the file, header = row 1

            // - csv.Parser.Count != 2        -> error with row, continue
            if (csv.Parser.Count != 2)
            {
                errors.Add($"Row {row}: must have exactly 2 columns");
                continue;
            }
            // - id  = csv.GetField(0)?.Trim(); raw = csv.GetField(1)?.Trim()
            var id = csv.GetField(0)?.Trim();
            var raw = csv.GetField(1)?.Trim();
            // - id or raw empty              -> error with row, continue
            if(string.IsNullOrEmpty(id) || string.IsNullOrEmpty(raw))
            {
                errors.Add($"Row {row}: id and value must not be empty");
                continue;
            }
            // - values.ContainsKey(id)       -> "duplicate id at row N", continue
            if(values.ContainsKey(id))
            {
                errors.Add($"Row {row}: duplicate id '{id}'");
                continue;
            }
            // - parse raw:
            //     double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var v)
            //     && double.IsFinite(v)      -> else error, continue
            if (!double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var v)
            || !double.IsFinite(v))
            {
                errors.Add($"Row {row}: value '{Cut(raw)}' is not a valid finite number");
                continue;
            }
            // - ids.Add(id); values[id] = v;
            ids.Add(id);
            values[id] = v;
        }

        if (errors.Count == 0 && ids.Count == 0)
        {
            errors.Add("Your file has no data rows");
        }
    
        return new ParsedCsv(header, ids, values, errors);

    }
}