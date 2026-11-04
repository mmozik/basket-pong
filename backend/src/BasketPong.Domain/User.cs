namespace BasketPong.Domain;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Email { get; set; }
    public required string DisplayName { get; set; }
    public string PasswordHash { get; set; } = "";
    public UserRole Role { get; set; } = UserRole.Player;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
