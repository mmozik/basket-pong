using System.Security.Claims;
using BasketPong.Domain;

namespace BasketPong.Api.Auth;

public static class ClaimsExtensions
{
    public static Guid UserId(this ClaimsPrincipal p) =>
        Guid.Parse(p.FindFirstValue(ClaimTypes.NameIdentifier) ?? p.FindFirstValue("sub")
            ?? throw new InvalidOperationException("No user id claim."));

    public static bool IsCoach(this ClaimsPrincipal p) => p.IsInRole(nameof(UserRole.Coach));

    /// <summary>Players may access only themselves; coaches may access any player.</summary>
    public static bool CanAccessPlayer(this ClaimsPrincipal p, Guid playerId) =>
        p.IsCoach() || p.UserId() == playerId;
}
