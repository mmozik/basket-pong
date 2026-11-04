using System.Security.Claims;
using BasketPong.Api.Auth;
using BasketPong.Api.Contracts;
using BasketPong.Api.Data;
using BasketPong.Domain.Stats;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Endpoints;

public static class StatsEndpoints
{
    public static void MapStatsEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/stats/{playerId:guid}", async (
            Guid playerId, ClaimsPrincipal principal, AppDbContext db, CancellationToken ct, string? tz = null) =>
        {
            if (!principal.CanAccessPlayer(playerId)) return Results.Forbid();

            TimeZoneInfo zone;
            try { zone = string.IsNullOrWhiteSpace(tz) ? TimeZoneInfo.Utc : TimeZoneInfo.FindSystemTimeZoneById(tz); }
            catch (TimeZoneNotFoundException) { return Results.Problem($"Nepoznata vremenska zona: {tz}", statusCode: 400); }

            var shots = (await db.Shots.AsNoTracking()
                    .Where(s => s.PlayerId == playerId && !s.IsDeleted)
                    .Select(s => new { s.TakenAt, s.IsMade })
                    .ToListAsync(ct))
                .Select(s => new ShotPoint(s.TakenAt, s.IsMade))
                .ToList();

            return Results.Ok(new StatsResponse(playerId, ShotStats.Summarize(shots), ShotStats.ByDay(shots, zone)));
        }).WithTags("Stats").RequireAuthorization();
    }
}
