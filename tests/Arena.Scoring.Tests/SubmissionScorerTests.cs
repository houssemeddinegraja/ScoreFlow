using System.Text;
using Arena.Scoring;

namespace Arena.Scoring.Tests;

public class SubmissionScorerTests
{
    private const string Solution = "id,target\n1,3\n2,5\n3,2\n";

    private static MemoryStream S(string csv) => new(Encoding.UTF8.GetBytes(csv));

    private static ScoreResult Run(string submission, string solution = Solution) =>
        SubmissionScorer.Score(S(solution), S(submission), new MaeMetric());

    [Fact]
    public void Valid_submission_gets_expected_score()
    {
        var r = Run("id,target\n1,2\n2,5\n3,4\n");
        Assert.True(r.IsValidated);
        Assert.NotNull(r.Score);
        Assert.Equal(1.0, r.Score!.Value, 6);
    }

    [Fact]
    public void Shuffled_rows_give_the_same_score()
    {
        var r = Run("id,target\n3,4\n1,2\n2,5\n");
        Assert.True(r.IsValidated);
        Assert.Equal(1.0, r.Score!.Value, 6);
    }

    [Fact]
    public void Perfect_submission_scores_zero()
    {
        var r = Run("id,target\n1,3\n2,5\n3,2\n");
        Assert.Equal(0.0, r.Score!.Value, 6);
    }

    [Fact]
    public void Missing_id_is_reported()
    {
        var r = Run("id,target\n1,3\n2,5\n");
        Assert.False(r.IsValidated);
        Assert.Null(r.Score);
        Assert.Contains(r.Errors, e => e.Contains("1 missing"));
    }

    [Fact]
    public void Extra_id_is_reported()
    {
        var r = Run("id,target\n1,3\n2,5\n3,2\n4,9\n");
        Assert.False(r.IsValidated);
        Assert.Null(r.Score);
        Assert.Contains(r.Errors, e => e.Contains("1 extra"));
    }

    [Fact]
    public void Missing_and_extra_at_once_do_not_throw()
    {
        var r = Run("id,target\n1,3\n2,5\n9,2\n");
        Assert.False(r.IsValidated);
        Assert.Contains(r.Errors, e => e.Contains("1 missing") && e.Contains("1 extra"));
    }

    [Fact]
    public void Wrong_header_is_rejected()
    {
        var r = Run("id,value\n1,3\n2,5\n3,2\n");
        Assert.False(r.IsValidated);
        Assert.Null(r.Score);
        Assert.Contains(r.Errors, e => e.Contains("Header"));
    }

    [Fact]
    public void Malformed_submission_returns_errors_instead_of_throwing()
    {
        var r = Run("id,target\n1,abc\n");
        Assert.False(r.IsValidated);
        Assert.Null(r.Score);
    }

    [Fact]
    public void Header_only_submission_is_rejected()
    {
        var r = Run("id,target\n");
        Assert.False(r.IsValidated);
        Assert.Null(r.Score);
    }

    [Fact]
    public void Malformed_solution_throws()
    {
        Assert.Throws<InvalidOperationException>(() =>
            Run("id,target\n1,3\n", solution: "id,target\n1,abc\n"));
    }

    [Fact]
    public void Errors_do_not_leak_solution_values()
    {
        var secret = "id,target\n1,31415\n2,27182\n";
        var r = Run("id,target\n1,5\n9,5\n", solution: secret);
        Assert.False(r.IsValidated);
        Assert.DoesNotContain(r.Errors, e => e.Contains("31415") || e.Contains("27182"));
    }
}