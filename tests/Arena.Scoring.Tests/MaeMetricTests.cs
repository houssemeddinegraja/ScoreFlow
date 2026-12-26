using Arena.Scoring;

namespace Arena.Scoring.Tests;

public class MaeMetricTests
{
    private readonly MaeMetric _mae = new();

    [Fact]
    public void Hand_computed_case_gives_one()
    {
        // errors: |2-3|=1, |5-5|=0, |4-2|=2 -> (1+0+2)/3 = 1.0
        var score = _mae.Score(new[] { 2.0, 5.0, 4.0 }, new[] { 3.0, 5.0, 2.0 });
        Assert.Equal(1.0, score, 6);
    }

    [Fact]
    public void Perfect_prediction_gives_zero()
    {
        var score = _mae.Score(new[] { 1.0, 2.0 }, new[] { 1.0, 2.0 });
        Assert.Equal(0.0, score, 6);
    }

    [Fact]
    public void Lower_is_better_and_name_is_mae()
    {
        Assert.False(_mae.HigherIsBetter);
        Assert.Equal("MAE", _mae.Name);
    }

    [Fact]
    public void Different_lengths_throw()
    {
        Assert.Throws<ArgumentException>(() =>
            _mae.Score(new[] { 1.0, 2.0 }, new[] { 1.0 }));
    }

    [Fact]
    public void Empty_lists_throw()
    {
        Assert.Throws<ArgumentException>(() =>
            _mae.Score(Array.Empty<double>(), Array.Empty<double>()));
    }
}