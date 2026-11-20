using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using System.Security.Claims;
using System.Text.Json;
using BasketPong.Api.Auth;
using BasketPong.Api.Data;
using BasketPong.Api.Realtime;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Endpoints;

public static class EventsEndpoints
{
    public const string Path = "/api/events/stream";
    private static readonly TimeSpan Heartbeat = TimeSpan.FromSeconds(20);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void MapEventsEndpoints(this IEndpointRouteBuilder app)
    {
        // EventSource cannot send headers, so the JWT comes as ?access_token= (see Program.cs).
        app.MapGet(Path, (ClaimsPrincipal principal, ShotEventBroker broker, AppDbContext db, CancellationToken ct) =>
                TypedResults.ServerSentEvents(Stream(principal.UserId(), principal.IsCoach(), broker, db, ct)))
            .WithTags("Events")
            .RequireAuthorization();
    }

    private static async IAsyncEnumerable<SseItem<string>> Stream(
        Guid userId, bool isCoach, ShotEventBroker broker, AppDbContext db, [EnumeratorCancellation] CancellationToken ct)
    {
        var (subId, reader) = broker.Subscribe(userId, isCoach);
        try
        {
            // Tell the client where the server is so it can pull anything it missed while disconnected.
            var q = db.Shots.AsNoTracking();
            if (!isCoach) q = q.Where(s => s.PlayerId == userId);
            var latest = await q.MaxAsync(s => (long?)s.Version, ct) ?? 0;
            yield return new SseItem<string>(JsonSerializer.Serialize(new { version = latest }, Json), "hello");

            while (!ct.IsCancellationRequested)
            {
                bool hasData;
                using (var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct))
                {
                    timeout.CancelAfter(Heartbeat);
                    try { hasData = await reader.WaitToReadAsync(timeout.Token); }
                    catch (OperationCanceledException) when (!ct.IsCancellationRequested) { hasData = false; }
                }

                if (!hasData)
                {
                    if (reader.Completion.IsCompleted) yield break;
                    yield return new SseItem<string>("{}", "ping");
                    continue;
                }

                while (reader.TryRead(out var evt))
                {
                    yield return new SseItem<string>(JsonSerializer.Serialize(evt, Json), "shots-changed")
                    {
                        EventId = evt.Version.ToString(),
                    };
                }
            }
        }
        finally
        {
            broker.Unsubscribe(subId);
        }
    }
}
