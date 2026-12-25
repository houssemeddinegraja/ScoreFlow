using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Api.Models;

public class Submission
{
    public Guid Id { get; set; }

    public required Guid CompetitionId { get; set; }
    public Competition? Competition { get; set; }

    public required string UserId { get; set; }        
    public AppUser? User { get; set; }

    public string StorageKey { get; set; } = "";

    public SubmissionStatus Status { get; set; } = SubmissionStatus.Pending;
    public FailureKind? Failure { get; set; }         
    public string? ErrorMessage { get; set; }
    public double? Score { get; set; }                 

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ScoredAt { get; set; }

    public DateTime? LockedUntil { get; set; }         // worker's lease (step 10)
    public int AttemptCount { get; set; }
}