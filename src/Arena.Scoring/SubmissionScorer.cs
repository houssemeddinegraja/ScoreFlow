using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Scoring;

public static class SubmissionScorer
{
    public static ScoreResult Score(Stream solution, Stream submission, IMetric metric)
    {
        var truth = CsvValidator.Parse(solution);
        if (!truth.IsValid)
            throw new InvalidOperationException("Solution file is invalid: " + string.Join("; ", truth.Errors));

        var pred = CsvValidator.Parse(submission);
        var result = new ScoreResult();
        if (!pred.IsValid) { result.Errors.AddRange(pred.Errors); return result; }

        // 1. HEADER: pred.Header must equal truth.Header (SequenceEqual) -> error, return
        if (!pred.Header.SequenceEqual(truth.Header))
        {
            result.Errors.Add($"Header mismatch: expected {string.Join(",", truth.Header)}, got {string.Join(",", pred.Header)}");
            return result;
        }
        // 2. IDS: missing = truth.Ids.Except(pred.Ids), extra = pred.Ids.Except(truth.Ids)
        //    -> if either is non-empty: one error with the COUNT and up to 3 example ids, return
        var missing = truth.Ids.Except(pred.Ids).ToList();
        var extra   = pred.Ids.Except(truth.Ids).ToList();
        if (missing.Count > 0 || extra.Count > 0)
        {
            result.Errors.Add($"Id mismatch: {missing.Count} missing, {extra.Count} extra");
            if (missing.Count > 0)
                result.Errors.Add($"Missing ids: {string.Join(",", missing.Take(3))}{(missing.Count > 3 ? ",..." : "")}");
            if (extra.Count > 0)
                result.Errors.Add($"Extra ids: {string.Join(",", extra.Take(3))}{(extra.Count > 3 ? ",..." : "")}");
            return result;
        }
        
        var truthList = truth.Ids.Select(id => truth.Values[id]).ToList();
        var predList  = truth.Ids.Select(id => pred.Values[id]).ToList();   // solution's order, matched by id
        result.Score = metric.Score(predList, truthList);                   // (prediction, truth): your IMetric order
        return result;
    }
}