using Arena.Api.Models;
using Microsoft.AspNetCore.Identity;
using System.Text;
using Arena.Api.Services;
using Microsoft.EntityFrameworkCore;
namespace Arena.Api.Data;

public static class Seeder
{
    private static string Need(IConfiguration c, string key) =>
    c[key] ?? throw new InvalidOperationException($"Missing config '{key}'");
    public static async Task SeedAsync(IServiceProvider services, IConfiguration config)
    {
        var roles = services.GetRequiredService<RoleManager<IdentityRole>>();
        var users = services.GetRequiredService<UserManager<AppUser>>();

        foreach (var role in new[] { "Admin", "Host", "Player" })
        {
            if (await roles.RoleExistsAsync(role)) continue;

            var result = await roles.CreateAsync(new IdentityRole(role));
            if (!result.Succeeded)
                throw new InvalidOperationException(
                    $"Could not create role '{role}': " +
                    string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        await CreateUserAsync(users, "admin", Need(config, "Seed:AdminEmail"), Need(config, "Seed:AdminPassword"), "Admin");
        await CreateUserAsync(users, "host", Need(config, "Seed:HostEmail"), Need(config, "Seed:HostPassword"), "Host");
        await CreateUserAsync(users, "player", Need(config, "Seed:PlayerEmail"), Need(config, "Seed:PlayerPassword"), "Player");
    }

    private static async Task CreateUserAsync(UserManager<AppUser> users,
        string name, string email, string password, string role)
    {
        if (await users.FindByEmailAsync(email) is not null) return;

        var user = new AppUser { UserName = name, Email = email };
        var result = await users.CreateAsync(user, password);
        if (!result.Succeeded)
            throw new InvalidOperationException(string.Join("; ", result.Errors.Select(e => e.Description)));

        await users.AddToRoleAsync(user, role);
    }

    public static async Task SeedDemoAsync(IServiceProvider services, IConfiguration config)
    {
        var db = services.GetRequiredService<AppDbContext>();
        var storage = services.GetRequiredService<IFileStorage>();
        var users = services.GetRequiredService<UserManager<AppUser>>();

        if (await db.Competitions.AnyAsync(c => c.Slug == "demo")) return;     // idempotent

        // two extra demo players, same password as 'player' (dev only)
        var pw = Need(config, "Seed:PlayerPassword");
        await CreateUserAsync(users, "alice", "alice@arena.local", pw, "Player");
        await CreateUserAsync(users, "bob", "bob@arena.local", pw, "Player");

        async Task<AppUser> Get(string name) =>
            await users.FindByNameAsync(name) ?? throw new InvalidOperationException($"User '{name}' missing.");
        var host = await Get("host");

        // --- data: target = 3 * feature + 5 ---
        static int Truth(int i) => 3 * i + 5;
        static string Csv(string header, IEnumerable<string> rows) => header + "\n" + string.Join("\n", rows) + "\n";
        var ids = Enumerable.Range(1, 20).ToList();

        var train    = Csv("id,feature,target", Enumerable.Range(101, 40).Select(i => $"{i},{i - 100},{Truth(i - 100)}"));
        var test     = Csv("id,feature", ids.Select(i => $"{i},{i}"));
        var sample   = Csv("id,target", ids.Select(i => $"{i},0"));
        var solution = Csv("id,target", ids.Select(i => $"{i},{Truth(i)}"));

        async Task<string> Store(StorageArea area, string csv)
        {
            await using var s = new MemoryStream(Encoding.UTF8.GetBytes(csv));
            return await storage.SaveAsync(area, s);
        }

        var comp = new Competition
        {
            Id = Guid.NewGuid(),
            HostId = host.Id,
            Slug = "demo",
            Title = "Demo: Predict the Target",
            Description = "Each row has one feature. Predict the target for ids 1 to 20.",
            Rules = "One CSV per attempt with columns id,target. Lower MAE wins. Up to 5 submissions per day.",
            StartsAt = DateTime.UtcNow.AddDays(-7),          // in the past: no time-zone traps
            EndsAt = DateTime.UtcNow.AddYears(1),
            DailyLimit = 5,
            Status = CompetitionStatus.Active
        };
        db.Competitions.Add(comp);

        async Task AddFile(FileKind kind, string name, string csv, StorageArea area)
        {
            var key = await Store(area, csv);
            db.CompetitionFiles.Add(new CompetitionFile
            {
                CompetitionId = comp.Id, FileKind = kind, FileName = name,
                StorageKey = key, SizeInBytes = Encoding.UTF8.GetByteCount(csv)
            });
        }
        await AddFile(FileKind.Train, "train.csv", train, StorageArea.CompetitionFiles);
        await AddFile(FileKind.Test, "test.csv", test, StorageArea.CompetitionFiles);
        await AddFile(FileKind.SampleSubmission, "sample_submission.csv", sample, StorageArea.CompetitionFiles);
        await AddFile(FileKind.Solution, "solution.csv", solution, StorageArea.Solutions);

        // Pending submissions: the worker scores them for real once the app is running.
        // Every prediction is off by exactly k, so MAE = k (easy to explain).
        foreach (var (name, offset) in new[] { ("alice", 1), ("bob", 3), ("player", 6) })
        {
            var user = await Get(name);
            var key = await Store(StorageArea.Submissions,
                Csv("id,target", ids.Select(i => $"{i},{Truth(i) + offset}")));
            db.Submissions.Add(new Submission
            {
                CompetitionId = comp.Id, UserId = user.Id, StorageKey = key,
                CreatedAt = DateTime.UtcNow.AddHours(-offset)
            });
        }

        await db.SaveChangesAsync();
    }
}