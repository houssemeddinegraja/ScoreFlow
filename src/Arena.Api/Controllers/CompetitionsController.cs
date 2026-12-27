using System.Security.Claims;
using Arena.Api.Data;
using Arena.Api.Dtos;
using Arena.Api.Models;
using Arena.Api.Services;
using Arena.Scoring;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Arena.Api.Controllers;

[ApiController]
[Route("api/competitions")]
public class CompetitionsController(AppDbContext db, IFileStorage storage) : ControllerBase
{
    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private bool IsSignedIn => User.Identity?.IsAuthenticated ?? false;

    private bool CanManage(Competition comp) =>
        IsSignedIn && (User.IsInRole("Admin") || comp.HostId == UserId);

    private static DateTime ToUtc(DateTime d) => d.Kind switch
    {
        DateTimeKind.Utc => d,
        DateTimeKind.Local => d.ToUniversalTime(),
        _ => DateTime.SpecifyKind(d, DateTimeKind.Utc)
    };

    private static string Cut(string s, int max = 200) => s.Length <= max ? s : s[..max];

    private static CompetitionDetail ToDetail(Competition comp, bool includeSolution) => new(
        comp.Slug, comp.Title, comp.Description, comp.Rules, comp.Status,
        comp.StartsAt, comp.EndsAt, comp.DailyLimit, comp.Host?.UserName ?? "",
        comp.Files
            .Where(f => includeSolution || f.FileKind != FileKind.Solution)
            .Select(f => new CompetitionFileInfo(f.Id, f.FileKind, f.FileName, f.SizeInBytes))
            .ToList());

    private ParsedCsv ParseStored(CompetitionFile f)
    {
        using var s = storage.OpenRead(f.StorageKey);
        return CsvValidator.Parse(s);
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<CompetitionSummary>>> List(int page = 1, int pageSize = 20)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var q = db.Competitions.AsNoTracking().Where(x => x.Status != CompetitionStatus.Draft);
        var total = await q.CountAsync();
        var items = await q
            .OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(x => new CompetitionSummary(x.Slug, x.Title, x.Status,
                                                x.StartsAt, x.EndsAt, x.Host!.UserName!))
            .ToListAsync();

        return new PagedResult<CompetitionSummary>(items, page, pageSize, total);
    }

    [HttpGet("{slug}")]
    public async Task<ActionResult<CompetitionDetail>> Get(string slug)
    {
        var comp = await db.Competitions.AsNoTracking()
            .Include(x => x.Host).Include(x => x.Files)
            .FirstOrDefaultAsync(x => x.Slug == slug);

        if (comp is null) return NotFound();
        if (comp.Status == CompetitionStatus.Draft && !CanManage(comp)) return NotFound();

        return ToDetail(comp, includeSolution: CanManage(comp));
    }

    [HttpPost]
    [Authorize(Roles = "Host,Admin")]
    public async Task<ActionResult<CompetitionDetail>> Create(CreateCompetitionRequest req)
    {
        var starts = ToUtc(req.StartsAt!.Value);
        var ends = ToUtc(req.EndsAt!.Value);
        if (ends <= starts)
        {
            ModelState.AddModelError(nameof(req.EndsAt), "EndsAt must be after StartsAt.");
            return ValidationProblem(ModelState);
        }

        var baseSlug = SlugGenerator.From(req.Title);
        var slug = baseSlug;
        for (var i = 2; await db.Competitions.AnyAsync(x => x.Slug == slug); i++)
            slug = $"{baseSlug}-{i}";

        var comp = new Competition
        {
            HostId = UserId,
            Slug = slug,
            Title = req.Title.Trim(),
            Description = req.Description,
            Rules = req.Rules,
            StartsAt = starts,
            EndsAt = ends,
            DailyLimit = req.DailyLimit
        };
        db.Competitions.Add(comp);
        await db.SaveChangesAsync();

        comp.Host = await db.Users.FindAsync(UserId);
        return CreatedAtAction(nameof(Get), new { slug = comp.Slug }, ToDetail(comp, includeSolution: true));
    }

    [HttpPost("{slug}/files")]
    [Authorize(Roles = "Host,Admin")]
    [RequestSizeLimit(50_000_000)]
    public async Task<ActionResult<CompetitionFileInfo>> UploadFile(
        string slug, [FromQuery] FileKind kind, IFormFile file)
    {
        var comp = await db.Competitions.Include(x => x.Files).FirstOrDefaultAsync(x => x.Slug == slug);
        if (comp is null) return NotFound();
        if (!CanManage(comp)) return Forbid();
        if (comp.Status != CompetitionStatus.Draft)
            return Problem("Files can only be changed while the competition is a draft.", statusCode: 409);

        if (file is null || file.Length == 0)
        {
            ModelState.AddModelError("file", "The file is empty.");
            return ValidationProblem(ModelState);
        }
        if (!Path.GetExtension(file.FileName).Equals(".csv", StringComparison.OrdinalIgnoreCase))
        {
            ModelState.AddModelError("file", "Only .csv files are accepted.");
            return ValidationProblem(ModelState);
        }

        if (kind is FileKind.Solution or FileKind.SampleSubmission)
        {
            await using var check = file.OpenReadStream();
            var parsed = CsvValidator.Parse(check);
            if (!parsed.IsValid)
            {
                foreach (var e in parsed.Errors) ModelState.AddModelError("file", e);
                return ValidationProblem(ModelState);
            }
        }

        var area = kind == FileKind.Solution ? StorageArea.Solutions : StorageArea.CompetitionFiles;
        string key;
        await using (var content = file.OpenReadStream())
            key = await storage.SaveAsync(area, content);

        var old = comp.Files.FirstOrDefault(f => f.FileKind == kind);
        if (old is not null) db.CompetitionFiles.Remove(old);

        var row = new CompetitionFile
        {
            CompetitionId = comp.Id,
            FileKind = kind,
            FileName = Cut(Path.GetFileName(file.FileName)),
            StorageKey = key,
            SizeInBytes = file.Length
        };
        db.CompetitionFiles.Add(row);

        try { await db.SaveChangesAsync(); }
        catch { storage.Delete(key); throw; }

        if (old is not null) storage.Delete(old.StorageKey);
        return new CompetitionFileInfo(row.Id, row.FileKind, row.FileName, row.SizeInBytes);
    }

    [HttpGet("{slug}/files/{fileId:guid}")]
    [Authorize]
    public async Task<IActionResult> DownloadFile(string slug, Guid fileId)
    {
        var comp = await db.Competitions.AsNoTracking().Include(x => x.Files)
            .FirstOrDefaultAsync(x => x.Slug == slug);
        if (comp is null) return NotFound();
        if (comp.Status == CompetitionStatus.Draft && !CanManage(comp)) return NotFound();

        var f = comp.Files.FirstOrDefault(x => x.Id == fileId);
        if (f is null || f.FileKind == FileKind.Solution) return NotFound();
        if (!storage.Exists(f.StorageKey)) return NotFound();

        return File(storage.OpenRead(f.StorageKey), "text/csv", f.FileName);
    }

    [HttpPost("{slug}/publish")]
    [Authorize(Roles = "Host,Admin")]
    public async Task<IActionResult> Publish(string slug)
    {
        var comp = await db.Competitions.Include(x => x.Files).FirstOrDefaultAsync(x => x.Slug == slug);
        if (comp is null) return NotFound();
        if (!CanManage(comp)) return Forbid();
        if (comp.Status != CompetitionStatus.Draft)
            return Problem("Only a draft can be published.", statusCode: 409);

        var missing = Enum.GetValues<FileKind>().Where(k => comp.Files.All(f => f.FileKind != k)).ToList();
        if (missing.Count > 0)
        {
            ModelState.AddModelError("files", "Missing files: " + string.Join(", ", missing));
            return ValidationProblem(ModelState);
        }

        var solution = ParseStored(comp.Files.First(f => f.FileKind == FileKind.Solution));
        var sample = ParseStored(comp.Files.First(f => f.FileKind == FileKind.SampleSubmission));
        if (!solution.Header.SequenceEqual(sample.Header) || !solution.Ids.ToHashSet().SetEquals(sample.Ids))
        {
            ModelState.AddModelError("files", "The sample submission must have the same header and the same ids as the solution.");
            return ValidationProblem(ModelState);
        }

        if (comp.EndsAt <= DateTime.UtcNow)
        {
            ModelState.AddModelError("EndsAt", "EndsAt must be in the future.");
            return ValidationProblem(ModelState);
        }

        comp.Status = CompetitionStatus.Active;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{slug}/close")]
    [Authorize(Roles = "Host,Admin")]
    public async Task<IActionResult> Close(string slug)
    {
        var comp = await db.Competitions.FirstOrDefaultAsync(x => x.Slug == slug);
        if (comp is null) return NotFound();
        if (!CanManage(comp)) return Forbid();
        if (comp.Status != CompetitionStatus.Active)
            return Problem("Only an active competition can be closed.", statusCode: 409);

        comp.Status = CompetitionStatus.Closed;
        await db.SaveChangesAsync();
        return NoContent();
    }
}