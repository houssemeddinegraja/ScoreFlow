using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Api.Dtos;

public record LeaderboardEntry(
    int Rank, 
    string UserName, 
    double Score, 
    int Entries, 
    DateTime LastSubmissionAt
);