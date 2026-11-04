using BasketPong.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Data;

public static class DbSeeder
{
    public static async Task InitializeAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        // TODO: switch to EF migrations (dotnet ef migrations add Initial) once the schema settles.
        await db.Database.EnsureCreatedAsync();

        if (await db.Users.AnyAsync(u => u.Role == UserRole.Coach)) return;

        var email = config["Seed:CoachEmail"];
        var password = config["Seed:CoachPassword"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password)) return;

        var coach = new User
        {
            Email = email.Trim().ToLowerInvariant(),
            DisplayName = config["Seed:CoachName"] ?? "Trener",
            Role = UserRole.Coach,
        };
        coach.PasswordHash = hasher.HashPassword(coach, password);
        db.Users.Add(coach);
        await db.SaveChangesAsync();
    }
}
