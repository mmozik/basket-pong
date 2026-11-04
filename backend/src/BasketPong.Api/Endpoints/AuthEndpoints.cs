using BasketPong.Api.Auth;
using BasketPong.Api.Contracts;
using BasketPong.Api.Data;
using BasketPong.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/auth").WithTags("Auth");

        g.MapPost("/login", async (LoginRequest req, AppDbContext db, IPasswordHasher<User> hasher, TokenService tokens, CancellationToken ct) =>
        {
            var email = req.Email.Trim().ToLowerInvariant();
            var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email, ct);
            if (user is null || hasher.VerifyHashedPassword(user, user.PasswordHash, req.Password) == PasswordVerificationResult.Failed)
                return Results.Problem("Pogrešan email ili lozinka.", statusCode: StatusCodes.Status401Unauthorized);

            var (token, exp) = tokens.Issue(user);
            return Results.Ok(new AuthResponse(token, exp, user.ToDto()));
        });

        // Self-registration always creates a Player account.
        g.MapPost("/register", async (RegisterRequest req, AppDbContext db, IPasswordHasher<User> hasher, TokenService tokens, CancellationToken ct) =>
        {
            var created = await UserFactory.CreatePlayerAsync(db, hasher, req.Email, req.Password, req.DisplayName, ct);
            if (created.Error is not null) return Results.Problem(created.Error, statusCode: StatusCodes.Status400BadRequest);

            var (token, exp) = tokens.Issue(created.User!);
            return Results.Ok(new AuthResponse(token, exp, created.User!.ToDto()));
        });

        g.MapGet("/me", async (System.Security.Claims.ClaimsPrincipal p, AppDbContext db, CancellationToken ct) =>
        {
            var user = await db.Users.FindAsync([p.UserId()], ct);
            return user is null ? Results.Unauthorized() : Results.Ok(user.ToDto());
        }).RequireAuthorization();
    }
}

public static class UserFactory
{
    public static async Task<(User? User, string? Error)> CreatePlayerAsync(
        AppDbContext db, IPasswordHasher<User> hasher, string email, string password, string displayName, CancellationToken ct)
    {
        email = (email ?? "").Trim().ToLowerInvariant();
        displayName = (displayName ?? "").Trim();
        if (!email.Contains('@')) return (null, "Neispravan email.");
        if (string.IsNullOrEmpty(password) || password.Length < 6) return (null, "Lozinka mora imati bar 6 karaktera.");
        if (displayName.Length is 0 or > 100) return (null, "Ime je obavezno (do 100 karaktera).");
        if (await db.Users.AnyAsync(u => u.Email == email, ct)) return (null, "Nalog sa tim emailom već postoji.");

        var user = new User { Email = email, DisplayName = displayName, Role = UserRole.Player };
        user.PasswordHash = hasher.HashPassword(user, password);
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        return (user, null);
    }
}
