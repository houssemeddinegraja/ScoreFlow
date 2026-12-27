using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

using Arena.Api.Data;
using Arena.Api.Models;
using Arena.Api.Services;
using Arena.Scoring;
using Microsoft.EntityFrameworkCore;

namespace Arena.Api.Workers;

public class ScoringWorker(IServiceScopeFactory scopes, ILogger<ScoringWorker> log) : BackgroundService
{
    private const int MaxAttempts = 3;

    // (1) THE QUEUE: claim ONE job atomically. Pending jobs, plus jobs whose lease expired (crashed worker).
    private const string ClaimSql = """
        UPDATE "Submissions"
        SET "Status" = 'Scoring',
            "LockedUntil" = now() + interval '5 minutes',
            "AttemptCount" = "AttemptCount" + 1
        WHERE "Id" = (
            SELECT "Id" FROM "Submissions"
            WHERE "Status" = 'Pending'
               OR ("Status" = 'Scoring' AND "LockedUntil" < now())
            ORDER BY "CreatedAt"
            LIMIT 1
            FOR UPDATE SKIP LOCKED)
        RETURNING "Id";
        """;

    // (2) THE LOOP: work while there are jobs, sleep 1s when idle.
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        while (!stop.IsCancellationRequested)
        {
            var worked = false;
            try { worked = await ProcessOneAsync(stop); }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                log.LogError(ex, "Scoring loop error");
                await PauseAsync(TimeSpan.FromSeconds(5), stop);
                continue;
            }
            if (!worked) await PauseAsync(TimeSpan.FromSeconds(1), stop);
        }
    }

    private async Task<bool> ProcessOneAsync(CancellationToken ct)
    {
        // (3) One scope per job: this class is a singleton, DbContext is scoped.
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var storage = scope.ServiceProvider.GetRequiredService<IFileStorage>();

        var claimed = await ClaimAsync(db, ct);
        if (claimed is null) return false;
        var id = claimed.Value;

        var sub = await db.Submissions.AsNoTracking().FirstAsync(s => s.Id == id, ct);
        var attempt = sub.AttemptCount;

        try
        {
            if (attempt > MaxAttempts)
            {
                await FinishAsync(db, id, attempt, SubmissionStatus.Failed, null,
                                  FailureKind.PlatformError, "Scoring failed after several attempts.", ct);
                return true;
            }

            var solutionFile = await db.CompetitionFiles.AsNoTracking().FirstOrDefaultAsync(
                    f => f.CompetitionId == sub.CompetitionId && f.FileKind == FileKind.Solution, ct)
                ?? throw new InvalidOperationException("Competition has no solution file.");

            // (4) Pure scoring: the library knows nothing about the DB or the web.
            ScoreResult result;
            using (var truth = storage.OpenRead(solutionFile.StorageKey))
            using (var pred = storage.OpenRead(sub.StorageKey))
                result = SubmissionScorer.Score(truth, pred, new MaeMetric());

            if (result.IsValidated && result.Score is double score)
            {
                await FinishAsync(db, id, attempt, SubmissionStatus.Scored, score, null, null, ct);
                log.LogInformation("Scored {Id}: {Score}", id, score);
            }
            else
            {
                // (5) The player's mistake: report it, never retry.
                await FinishAsync(db, id, attempt, SubmissionStatus.Failed, null, FailureKind.InvalidFile,
                                  Cut(string.Join(" | ", result.Errors), 1000), ct);
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { }   // shutting down: lease will expire
        catch (Exception ex)
        {
            // (6) Our mistake: retry, then give up with a generic message.
            log.LogError(ex, "Scoring failed for {Id} (attempt {Attempt})", id, attempt);
            if (attempt >= MaxAttempts)
                await FinishAsync(db, id, attempt, SubmissionStatus.Failed, null,
                                  FailureKind.PlatformError, "Internal scoring error.", CancellationToken.None);
            else
                await FinishAsync(db, id, attempt, SubmissionStatus.Pending, null, null, null, CancellationToken.None);
        }
        return true;
    }

    private static async Task<Guid?> ClaimAsync(AppDbContext db, CancellationToken ct)
    {
        await db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var cmd = db.Database.GetDbConnection().CreateCommand();
            cmd.CommandText = ClaimSql;
            return await cmd.ExecuteScalarAsync(ct) as Guid?;
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }

    // (7) Save the outcome ONLY if we still own the job (same attempt, still Scoring).
    private static Task<int> FinishAsync(AppDbContext db, Guid id, int attempt, SubmissionStatus status,
        double? score, FailureKind? failure, string? error, CancellationToken ct) =>
        db.Submissions
            .Where(s => s.Id == id && s.AttemptCount == attempt && s.Status == SubmissionStatus.Scoring)
            .ExecuteUpdateAsync(u => u
                .SetProperty(s => s.Status, status)
                .SetProperty(s => s.Score, score)
                .SetProperty(s => s.Failure, failure)
                .SetProperty(s => s.ErrorMessage, error)
                .SetProperty(s => s.ScoredAt, status == SubmissionStatus.Scored ? DateTime.UtcNow : (DateTime?)null)
                .SetProperty(s => s.LockedUntil, (DateTime?)null), ct);

    private static string Cut(string s, int max) => s.Length <= max ? s : s[..max];

    private static async Task PauseAsync(TimeSpan t, CancellationToken ct)
    {
        try { await Task.Delay(t, ct); } catch (OperationCanceledException) { }
    }
}