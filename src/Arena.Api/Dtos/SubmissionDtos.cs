using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

using Arena.Api.Models;
namespace Arena.Api.Dtos;

public record SubmissionDto(
    Guid Id, 
    SubmissionStatus Status, 
    double? Score,
    FailureKind? Failure, 
    string? Error, 
    DateTime CreatedAt, 
    DateTime? ScoredAt
);