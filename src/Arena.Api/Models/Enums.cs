using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Api.Models
{
    public enum CompetitionStatus
    {
        Draft,
        Active,
        Closed
    }
    public enum FileKind
    {
        Train,
        Test,
        SampleSubmission,
        Solution
    }
    public enum SubmissionStatus
    {
        Pending,
        Scoring,
        Scored,
        Failed
    }
    public enum FailureKind
    {
        InvalidFile,
        PlatformError
    }
}