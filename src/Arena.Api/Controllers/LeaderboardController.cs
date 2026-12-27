using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;

using Arena.Api.Data;
using Arena.Api.Dtos;
using Arena.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Arena.Api.Controllers;

[ApiController]
[Route("api/competitions/{slug}/leaderboard")]
public class LeaderboardController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<LeaderboardEntry>>> Get(string slug, int page = 1, int pageSize = 50)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var comp = await db.Competitions.AsNoTracking().FirstOrDefaultAsync(c => c.Slug == slug);
        if (comp is null || comp.Status == CompetitionStatus.Draft) return NotFound();

        var rows = await db.Submissions.AsNoTracking()
            .Where(s => s.CompetitionId == comp.Id && s.Status == SubmissionStatus.Scored && s.Score != null)
            .Select(s => new { s.UserId, UserName = s.User!.UserName!, Score = s.Score!.Value, s.CreatedAt })
            .ToListAsync();

        var board = rows
            .GroupBy(r => r.UserId)
            .Select(g =>
            {
                var best = g.OrderBy(r => r.Score).ThenBy(r => r.CreatedAt).First(); 
                return new { best.UserName, best.Score, At = best.CreatedAt,
                             Entries = g.Count(), Last = g.Max(r => r.CreatedAt) };
            })
            .OrderBy(x => x.Score).ThenBy(x => x.At).ThenBy(x => x.UserName)
            .Select((x, i) => new LeaderboardEntry(i + 1, x.UserName, x.Score, x.Entries, x.Last))
            .ToList();

        var items = board.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return new PagedResult<LeaderboardEntry>(items, page, pageSize, board.Count);
    }
}