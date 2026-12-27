using System.ComponentModel.DataAnnotations;
using Arena.Api.Models;
namespace Arena.Api.Dtos;

public class CreateCompetitionRequest
{
    [Required, StringLength(200, MinimumLength = 3)] public string Title { get; set; } = "";
    [StringLength(5000)]  public string Description { get; set; } = "";
    [StringLength(10000)] public string Rules { get; set; } = "";
    [Required] public DateTime? StartsAt { get; set; }
    [Required] public DateTime? EndsAt { get; set; }
    [Range(1, 50)] public int DailyLimit { get; set; } = 5;
}

public record CompetitionSummary(string Slug, string Title, CompetitionStatus Status,
    DateTime StartsAt, DateTime EndsAt, string Host);
public record CompetitionFileInfo(Guid Id, FileKind Kind, string FileName, long SizeBytes);
public record CompetitionDetail(string Slug, string Title, string Description, string Rules,
    CompetitionStatus Status, DateTime StartsAt, DateTime EndsAt, int DailyLimit,
    string Host, List<CompetitionFileInfo> Files);
public record PagedResult<T>(List<T> Items, int Page, int PageSize, int Total);