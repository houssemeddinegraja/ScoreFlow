using System.Text;
using Arena.Scoring;
namespace Arena.Scoring.Tests;

public class CsvValidatorTests
{
    private static ParsedCsv Parse(string csv) =>
        CsvValidator.Parse(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

    [Fact]
    public void Valid_file_is_valid_and_keeps_order()
    {
        var r = Parse("id,target\nb,2\na,1\n");
        Assert.True(r.IsValid);
        Assert.Equal(new[] { "b", "a" }, r.Ids);
    }

    [Fact]
    public void Text_value_is_rejected()
    {
        Assert.False(Parse("id,target\n1,abc\n").IsValid);
    }

    [Fact]
    public void Empty_file_is_rejected()
    {
        var r = Parse("");
        Assert.False(r.IsValid);
        Assert.Contains("Your file is empty", r.Errors[0]);
    }

    [Fact]
    public void File_with_wrong_number_of_columns_is_rejected()
    {
        var r = Parse("id,target,extra\n1,2,3\n");
        Assert.False(r.IsValid);
        Assert.Contains("Your file must have exactly 2 columns", r.Errors[0]);
    }

    [Fact]
    public void File_with_missing_values_is_rejected()
    {
        var r = Parse("id,target\n1,\n");
        Assert.False(r.IsValid);
        Assert.Contains("Row 2", r.Errors[0]);
        Assert.Contains("empty", r.Errors[0]);
    }

    [Fact]
    public void Id_duplicates_are_rejected()
    {
        var r = Parse("id,target\n1,2\n1,3\n");
        Assert.False(r.IsValid);
        Assert.Contains("Row 3", r.Errors[0]);
        Assert.Contains("duplicate", r.Errors[0], StringComparison.OrdinalIgnoreCase);

    }

    [Fact]
    public void File_with_invalid_target_values_is_rejected()
    {
        var r = Parse("id,target\n1,abc\n");
        Assert.False(r.IsValid);
        Assert.Contains("Row 2", r.Errors[0]);
        Assert.Contains("not a valid", r.Errors[0]);
    }

    [Fact]
    public void File_with_header_only_is_rejected()
    {
        var r = Parse("id,target\n");
        Assert.False(r.IsValid);
        Assert.Equal("Your file has no data rows", r.Errors[0]);
    }

    [Fact]
    public void NaN_and_Infinity_are_rejected()
    {
        var r = Parse("id,target\n1,NaN\n2,Infinity\n3,-Infinity\n");
        Assert.False(r.IsValid);
        Assert.Contains("Row 2", r.Errors[0]);
        Assert.Contains("Row 3", r.Errors[1]);
        Assert.Contains("Row 4", r.Errors[2]);
    }
}