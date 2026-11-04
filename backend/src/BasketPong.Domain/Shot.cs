namespace BasketPong.Domain;

/// <summary>
/// One attempt. Append-only: after creation only <see cref="IsDeleted"/> may change.
/// The Id is generated on the client so pushes are idempotent.
/// </summary>
public class Shot
{
    public Guid Id { get; set; }
    /// <summary>The player the shot belongs to.</summary>
    public Guid PlayerId { get; set; }
    /// <summary>Who recorded it: the player or a coach.</summary>
    public Guid RecordedById { get; set; }
    public bool IsMade { get; set; }
    public DateTimeOffset TakenAt { get; set; }
    public string? DeviceId { get; set; }
    public bool IsDeleted { get; set; }
    /// <summary>Server-assigned, strictly increasing change number; the sync cursor.</summary>
    public long Version { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    public User? Player { get; set; }
}
