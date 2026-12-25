using Arena.Api.Models;
using Microsoft.AspNetCore.Identity;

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
}