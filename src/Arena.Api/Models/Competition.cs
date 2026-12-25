using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Api.Models
{
    public class Competition
    {
        public Guid Id { get; set; }
        public required string HostId { get; set; }
        public AppUser? Host { get; set; }
        public string Slug { get; set; } = "";
        public string Title { get; set; } = "";
        public string Description { get; set; } = "";
        public string Rules { get; set; } = "";
        public DateTime StartsAt { get; set; }
        public DateTime EndsAt { get; set; }
        public int DailyLimit { get; set; } = 5;
        public string Status { get; set; } = CompetitionStatus.Draft.ToString();
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public List<CompetitionFile> Files { get; set; } = new();
        public List<Submission> Submissions { get; set; } = new();
    }
}