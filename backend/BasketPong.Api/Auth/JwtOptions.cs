namespace BasketPong.Api.Auth;

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "basket-pong";
    public string Audience { get; set; } = "basket-pong";
    public string Key { get; set; } = "";
    public int LifetimeDays { get; set; } = 30;
}
