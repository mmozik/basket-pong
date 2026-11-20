namespace BasketPong.Domain.Stats;

/// <param name="CurrentStreak">Positive = consecutive makes, negative = consecutive misses, 0 = no shots.</param>
public sealed record ShotSummary(
    int Attempts,
    int Made,
    int Missed,
    double Percentage,
    int CurrentStreak,
    int LongestMadeStreak,
    int LongestMissStreak);

public sealed record DailySummary(DateOnly Date, ShotSummary Summary);

public readonly record struct ShotPoint(DateTimeOffset TakenAt, bool IsMade);

public static class ShotStats
{
    public static readonly ShotSummary Empty = new(0, 0, 0, 0, 0, 0, 0);

    /// <summary>Summary over the given shots (ordered by time internally; deleted shots must be filtered out by the caller).</summary>
    public static ShotSummary Summarize(IEnumerable<ShotPoint> shots)
    {
        int attempts = 0, made = 0, current = 0, longestMade = 0, longestMiss = 0;

        foreach (var s in shots.OrderBy(s => s.TakenAt))
        {
            attempts++;
            if (s.IsMade)
            {
                made++;
                current = current > 0 ? current + 1 : 1;
                longestMade = Math.Max(longestMade, current);
            }
            else
            {
                current = current < 0 ? current - 1 : -1;
                longestMiss = Math.Max(longestMiss, -current);
            }
        }

        if (attempts == 0) return Empty;
        var pct = Math.Round(made * 100.0 / attempts, 1);
        return new ShotSummary(attempts, made, attempts - made, pct, current, longestMade, longestMiss);
    }

    /// <summary>Per-day summaries, where "day" is the calendar date in <paramref name="timeZone"/>. Newest day first.</summary>
    public static IReadOnlyList<DailySummary> ByDay(IEnumerable<ShotPoint> shots, TimeZoneInfo timeZone) =>
        shots
            .GroupBy(s => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(s.TakenAt, timeZone).DateTime))
            .OrderByDescending(g => g.Key)
            .Select(g => new DailySummary(g.Key, Summarize(g)))
            .ToList();
}
