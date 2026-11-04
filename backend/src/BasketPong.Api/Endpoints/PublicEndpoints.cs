using BasketPong.Api.Contracts;
using BasketPong.Api.Data;
using BasketPong.Domain;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Endpoints;

/// <summary>
/// View mode: anonymous, read-only access to every player's shots so statistics can be shown without logging in.
/// Deliberately exposes only the display name (no e-mail) and only non-deleted shots (no recorder / device ids).
/// </summary>
public static class PublicEndpoints
{
    public static void MapPublicEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/public").WithTags("Public (view mode)").AllowAnonymous();

        g.MapGet("/players", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Users.AsNoTracking()
                .Where(u => u.Role == UserRole.Player)
                .OrderBy(u => u.DisplayName)
                .Select(u => new PublicPlayerDto(u.Id, u.DisplayName))
                .ToListAsync(ct)));

        g.MapGet("/players/{playerId:guid}/shots", async (Guid playerId, AppDbContext db, CancellationToken ct) =>
        {
            var isPlayer = await db.Users.AnyAsync(u => u.Id == playerId && u.Role == UserRole.Player, ct);
            if (!isPlayer) return Results.NotFound();

            var shots = await db.Shots.AsNoTracking()
                .Where(s => s.PlayerId == playerId && !s.IsDeleted)
                .OrderBy(s => s.TakenAt)
                .Select(s => new PublicShotDto(s.TakenAt, s.IsMade))
                .ToListAsync(ct);
            return Results.Ok(new PublicShotsResponse(playerId, shots));
        });
    }
}
