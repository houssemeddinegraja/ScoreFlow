using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Scoring
{
    public class ScoreResult
    {
        public double? Score { get; set; }
        public List<string> Errors { get; set; } = new List<string>();
        public bool IsValidated => Errors.Count == 0;
    }
}