using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Scoring
{
    public interface IMetric
    {
        public string Name { get; }
        bool HigherIsBetter { get; }
        double Score(IReadOnlyList<double> prediction, IReadOnlyList<double> truth);
    }
}