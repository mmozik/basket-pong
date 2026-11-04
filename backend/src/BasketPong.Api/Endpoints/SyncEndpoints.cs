using System.Security.Claims;
using BasketPong.Api.Auth;
using BasketPong.Api.Contracts;
using BasketPong.Api.Data;
using BasketPong.Api.Realtime;
using BasketPong.Domain;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Endpoints;

public static class SyncEndpoints
{
    public const int MaxPushBatch = 500;
    public const int MaxPullBatch = 1000;

    public static void MapSyncEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/sync").WithTags("Sync").RequireAuthorization();

        g.MapPost("/push", PushAsync);
        g.MapGet("/pull", PullAsync);
    }

    /// <summary>
    /// Idempotent upsert of client changes. New shots are inserted; for existing shots only the
    /// transition to deleted is applied (shots are otherwise immutable).
    /// </summary>
    internal static async Task<IResult> PushAsync(
        PushRequest req, ClaimsPrincipal principal, AppDbContext db, ShotEventBroker broker, CancellationToken ct)
    {
        if (req.Shots is null || req.Shots.Count == 0) return Results.Ok(new PushResult([], []));
        if (req.Shots.Count > MaxPushBatch)
            return Results.Problem($"Najviše {MaxPushBatch} šuteva po zahtevu.", statusCode: StatusCodes.Status400BadRequest);

        var me = principal.UserId();
        var isCoach = principal.IsCoach();
        var now = DateTimeOffset.UtcNow;

        var accepted = new List<Guid>();
        var rejected = new List<PushRejection>();

        // Coaches may record only for existing Player accounts.
        var requestedPlayers = req.Shots.Select(s => s.PlayerId).Distinct().ToList();
        var validPlayers = (await db.Users
                .Where(u => requestedPlayers.Contains(u.Id) && u.Role == UserRole.Player)
                .Select(u => u.Id)
                .ToListAsync(ct))
            .ToHashSet();

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.LockShotWritesAsync(ct);

        var ids = req.Shots.Select(s => s.Id).Distinct().ToList();
        var existing = await db.Shots.Where(s => ids.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);

        var changed = new List<Shot>();
        foreach (var c in req.Shots.DistinctBy(s => s.Id))
        {
            var allowed = isCoach ? validPlayers.Contains(c.PlayerId) : c.PlayerId == me && validPlayers.Contains(me);
            if (!allowed) { rejected.Add(new(c.Id, "forbidden")); continue; }
            if (c.TakenAt > now.AddDays(1)) { rejected.Add(new(c.Id, "taken-at-in-future")); continue; }

            if (existing.TryGetValue(c.Id, out var shot))
            {
                if (shot.PlayerId != c.PlayerId) { rejected.Add(new(c.Id, "conflict")); continue; }
                if (c.IsDeleted && !shot.IsDeleted)
                {
                    shot.IsDeleted = true;
                    shot.UpdatedAt = now;
                    changed.Add(shot);
                }
                accepted.Add(c.Id); // already known => idempotent success
                continue;
            }

            var created = new Shot
            {
                Id = c.Id,
                PlayerId = c.PlayerId,
                RecordedById = me,
                IsMade = c.IsMade,
                TakenAt = c.TakenAt.ToUniversalTime(),
                DeviceId = c.DeviceId is { Length: > 64 } d ? d[..64] : c.DeviceId,
                IsDeleted = c.IsDeleted,
                CreatedAt = now,
                UpdatedAt = now,
            };
            db.Shots.Add(created);
            changed.Add(created);
            accepted.Add(c.Id);
        }

        var versions = await db.NextVersionsAsync(changed.Count, ct);
        for (var i = 0; i < changed.Count; i++) changed[i].Version = versions[i];

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        foreach (var grp in changed.GroupBy(s => s.PlayerId))
            broker.Publish(new ShotsChangedEvent(grp.Key, grp.Max(s => s.Version)));

        return Results.Ok(new PushResult(accepted, rejected));
    }

    /// <summary>Returns changes with Version &gt; since, ordered by Version. Players see only themselves.</summary>
    internal static async Task<IResult> PullAsync(
        ClaimsPrincipal principal, AppDbContext db, CancellationToken ct,
        long since = 0, int limit = 500, Guid? playerId = null)
    {
        limit = Math.Clamp(limit, 1, MaxPullBatch);
        var q = db.Shots.AsNoTracking().Where(s => s.Version > since);

        if (!principal.IsCoach()) q = q.Where(s => s.PlayerId == principal.UserId());
        else if (playerId is { } pid) q = q.Where(s => s.PlayerId == pid);

        var rows = await q.OrderBy(s => s.Version).Take(limit + 1).ToListAsync(ct);
        var hasMore = rows.Count > limit;
        if (hasMore) rows.RemoveAt(rows.Count - 1);

        var cursor = rows.Count > 0 ? rows[^1].Version : since;
        return Results.Ok(new PullResponse(rows.Select(r => r.ToDto()).ToList(), cursor, hasMore));
    }
}
