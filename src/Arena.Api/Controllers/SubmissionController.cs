using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;

using System.Security.Claims;
using Arena.Api.Data;
using Arena.Api.Dtos;
using Arena.Api.Models;
using Arena.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace Arena.Api.Controllers;

[ApiController]
[Route("api")]
public class SubmissionsController(AppDbContext db, IFileStorage storage) : ControllerBase
{
    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    private static SubmissionDto ToDto(Submission s) =>
        new(s.Id, s.Status, s.Score, s.Failure, s.ErrorMessage, s.CreatedAt, s.ScoredAt);

    [HttpPost("competitions/{slug}/submissions")]
    [Authorize]
    [RequestSizeLimit(50_000_000)]
    public async Task<ActionResult<SubmissionDto>> Upload(string slug, IFormFile file)
    {
        var comp = await db.Competitions.AsNoTracking().FirstOrDefaultAsync(c => c.Slug == slug);
        if (comp is null || comp.Status == CompetitionStatus.Draft) return NotFound();
        if (comp.HostId == UserId)
            return Problem("Hosts cannot submit to their own competition.", statusCode: 403);

        var now = DateTime.UtcNow;
        if (comp.Status != CompetitionStatus.Active || now < comp.StartsAt || now >= comp.EndsAt)
            return Problem("This competition is not accepting submissions.", statusCode: 409);

        if (file is null || file.Length == 0 ||
            !Path.GetExtension(file.FileName).Equals(".csv", StringComparison.OrdinalIgnoreCase))
        {
            ModelState.AddModelError("file", "Upload a non-empty .csv file.");
            return ValidationProblem(ModelState);
        }

        // One transaction + a lock per (competition, user): two parallel uploads can't both pass the limit check.
        await using var tx = await db.Database.BeginTransactionAsync();
        var lockKey = $"{comp.Id}:{UserId}";
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))");

        var dayStart = now.Date;   // midnight UTC
        var today = await db.Submissions.CountAsync(s =>
            s.CompetitionId == comp.Id && s.UserId == UserId && s.CreatedAt >= dayStart);
        if (today >= comp.DailyLimit)
            return Problem($"Daily limit of {comp.DailyLimit} submissions reached.", statusCode: 429);

        string key;
        await using (var content = file.OpenReadStream())
            key = await storage.SaveAsync(StorageArea.Submissions, content);

        var sub = new Submission { CompetitionId = comp.Id, UserId = UserId, StorageKey = key };
        db.Submissions.Add(sub);
        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch
        {
            storage.Delete(key);   // no orphan file if the DB fails
            throw;
        }

        return CreatedAtAction(nameof(GetOne), new { id = sub.Id }, ToDto(sub));
    }

    [HttpGet("competitions/{slug}/submissions/mine")]
    [Authorize]
    public async Task<ActionResult<List<SubmissionDto>>> Mine(string slug) =>
        await db.Submissions.AsNoTracking()
            .Where(s => s.Competition!.Slug == slug && s.UserId == UserId)
            .OrderByDescending(s => s.CreatedAt)
            .Select(s => new SubmissionDto(s.Id, s.Status, s.Score, s.Failure,
                                           s.ErrorMessage, s.CreatedAt, s.ScoredAt))
            .ToListAsync();

    [HttpGet("submissions/{id:guid}")]
    [Authorize]
    public async Task<ActionResult<SubmissionDto>> GetOne(Guid id)
    {
        var s = await db.Submissions.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id && x.UserId == UserId);   // not yours = 404
        return s is null ? NotFound() : ToDto(s);
    }
}