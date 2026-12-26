using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Scoring
{
    public class MaeMetric : IMetric
    {
        public string Name => "MAE";
        public bool HigherIsBetter => false;

        public double Score(IReadOnlyList<double> prediction, IReadOnlyList<double> truth)
        {
            if (prediction.Count == 0) throw new ArgumentException("Lists must not be empty.");
            if (prediction.Count != truth.Count)
                throw new ArgumentException("Prediction and truth lists must have the same length.");

            double sum = 0;
            for (int i = 0; i < prediction.Count; i++)
            {
                sum += Math.Abs(prediction[i] - truth[i]);
            }
            return sum / prediction.Count;
        }        
    }
}