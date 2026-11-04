using BasketPong.Domain;
using BasketPong.Domain.Stats;

namespace BasketPong.Api.Contracts;

public sealed record LoginRequest(string Email, string Password);
public sealed record RegisterRequest(string Email, string Password, string DisplayName);
public sealed record CreatePlayerRequest(string Email, string Password, string DisplayName);
public sealed record UserDto(Guid Id, string Email, string DisplayName, string Role);
public sealed record AuthResponse(string Token, DateTimeOffset ExpiresAt, UserDto User);

public sealed record ShotDto(
    Guid Id,
    Guid PlayerId,
    Guid RecordedById,
    bool IsMade,
    DateTimeOffset TakenAt,
    string? DeviceId,
    bool IsDeleted,
    long Version);

/// <summary>Client-side change. Id is a client GUID; RecordedById/Version are set by the server.</summary>
public sealed record ShotChange(Guid Id, Guid PlayerId, bool IsMade, DateTimeOffset TakenAt, string? DeviceId, bool IsDeleted);

public sealed record PushRequest(IReadOnlyList<ShotChange> Shots);
/// <summary>Result of a push. Clients must NOT advance their pull cursor from this; changes come back via pull.</summary>
public sealed record PushResult(IReadOnlyList<Guid> Accepted, IReadOnlyList<PushRejection> Rejected);
public sealed record PushRejection(Guid Id, string Reason);

public sealed record PullResponse(IReadOnlyList<ShotDto> Shots, long Cursor, bool HasMore);

/// <summary>View mode: what an anonymous visitor may see.</summary>
public sealed record PublicPlayerDto(Guid Id, string DisplayName);
public sealed record PublicShotDto(DateTimeOffset TakenAt, bool IsMade);
public sealed record PublicShotsResponse(Guid PlayerId, IReadOnlyList<PublicShotDto> Shots);

public sealed record StatsResponse(Guid PlayerId, ShotSummary Total, IReadOnlyList<DailySummary> Days);

public static class Mapping
{
    public static UserDto ToDto(this User u) => new(u.Id, u.Email, u.DisplayName, u.Role.ToString());

    public static ShotDto ToDto(this Shot s) =>
        new(s.Id, s.PlayerId, s.RecordedById, s.IsMade, s.TakenAt, s.DeviceId, s.IsDeleted, s.Version);
}
