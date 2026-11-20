using BasketPong.Api.Contracts;
using BasketPong.Api.Data;
using BasketPong.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Endpoints;

public static class UserEndpoints
{
    public static void MapUserEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/players").WithTags("Players").RequireAuthorization("Coach");

        g.MapGet("/", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok((await db.Users
                    .Where(u => u.Role == UserRole.Player)
                    .OrderBy(u => u.DisplayName)
                    .ToListAsync(ct))
                .Select(u => u.ToDto())));

        g.MapPost("/", async (CreatePlayerRequest req, AppDbContext db, IPasswordHasher<User> hasher, CancellationToken ct) =>
        {
            var created = await UserFactory.CreatePlayerAsync(db, hasher, req.Email, req.Password, req.DisplayName, ct);
            return created.Error is not null
                ? Results.Problem(created.Error, statusCode: StatusCodes.Status400BadRequest)
                : Results.Created($"/api/players/{created.User!.Id}", created.User.ToDto());
        });
    }
}
