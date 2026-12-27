using System.Text.RegularExpressions;
namespace Arena.Api.Services;

public static class SlugGenerator
{
    public static string From(string title)
    {
        var s = Regex.Replace(title.Trim().ToLowerInvariant(), "[^a-z0-9]+", "-").Trim('-');
        if (s.Length > 60) s = s[..60].Trim('-');
        return s.Length == 0 ? "competition" : s;
    }
}