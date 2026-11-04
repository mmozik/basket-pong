using System.Collections.Concurrent;
using System.Threading.Channels;

namespace BasketPong.Api.Realtime;

/// <summary>Payload of the "shots-changed" SSE event. Clients react by pulling since their cursor.</summary>
public sealed record ShotsChangedEvent(Guid PlayerId, long Version);

/// <summary>
/// In-memory fan-out of change notifications to open SSE connections.
/// Single-instance only; for several API instances put Redis pub/sub (or Postgres LISTEN/NOTIFY) behind this.
/// </summary>
public sealed class ShotEventBroker
{
    private sealed record Subscriber(Guid UserId, bool IsCoach, Channel<ShotsChangedEvent> Channel);

    private readonly ConcurrentDictionary<Guid, Subscriber> _subs = new();

    public (Guid Id, ChannelReader<ShotsChangedEvent> Reader) Subscribe(Guid userId, bool isCoach)
    {
        var channel = Channel.CreateBounded<ShotsChangedEvent>(new BoundedChannelOptions(64)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
        });
        var id = Guid.NewGuid();
        _subs[id] = new Subscriber(userId, isCoach, channel);
        return (id, channel.Reader);
    }

    public void Unsubscribe(Guid subscriptionId)
    {
        if (_subs.TryRemove(subscriptionId, out var s)) s.Channel.Writer.TryComplete();
    }

    /// <summary>Notifies the player's own connections and every coach.</summary>
    public void Publish(ShotsChangedEvent evt)
    {
        foreach (var s in _subs.Values)
        {
            if (s.IsCoach || s.UserId == evt.PlayerId)
                s.Channel.Writer.TryWrite(evt);
        }
    }

    public int ConnectionCount => _subs.Count;
}
