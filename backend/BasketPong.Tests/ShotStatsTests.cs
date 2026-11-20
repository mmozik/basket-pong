using BasketPong.Domain.Stats;

namespace BasketPong.Tests;

public class ShotStatsTests
{
    private static readonly DateTimeOffset T0 = new(2026, 11, 4, 10, 0, 0, TimeSpan.Zero);

    private static List<ShotPoint> Seq(string pattern, DateTimeOffset? start = null) =>
        pattern.Select((c, i) => new ShotPoint((start ?? T0).AddSeconds(i), c == 'x')).ToList();

    [Fact]
    public void Empty_returns_zeroes()
    {
        Assert.Equal(ShotStats.Empty, ShotStats.Summarize([]));
    }

    [Fact]
    public void Counts_percentage_and_streaks()
    {
        // x = make, o = miss
        var s = ShotStats.Summarize(Seq("xxooxxxo"));
        Assert.Equal(8, s.Attempts);
        Assert.Equal(5, s.Made);
        Assert.Equal(3, s.Missed);
        Assert.Equal(62.5, s.Percentage);
        Assert.Equal(3, s.LongestMadeStreak);
        Assert.Equal(2, s.LongestMissStreak);
        Assert.Equal(-1, s.CurrentStreak);
    }

    [Fact]
    public void Current_streak_positive_for_makes()
    {
        Assert.Equal(4, ShotStats.Summarize(Seq("oxxxx")).CurrentStreak);
    }

    [Fact]
    public void Order_is_by_time_not_input_order()
    {
        var shots = Seq("xxo");
        shots.Reverse(); // o, x, x by input; by time still x, x, o
        Assert.Equal(-1, ShotStats.Summarize(shots).CurrentStreak);
    }

    [Fact]
    public void Groups_by_local_day_in_time_zone()
    {
        var tz = TimeZoneInfo.FindSystemTimeZoneById("Europe/Belgrade");
        // 22:30 UTC on 3 Nov = 23:30 local (3 Nov); 23:30 UTC = 00:30 local (4 Nov).
        var shots = new List<ShotPoint>
        {
            new(new DateTimeOffset(2026, 11, 3, 22, 30, 0, TimeSpan.Zero), true),
            new(new DateTimeOffset(2026, 11, 3, 23, 30, 0, TimeSpan.Zero), false),
        };
        var days = ShotStats.ByDay(shots, tz);
        Assert.Equal(2, days.Count);
        Assert.Equal(new DateOnly(2026, 11, 4), days[0].Date);
        Assert.Equal(0, days[0].Summary.Made);
        Assert.Equal(new DateOnly(2026, 11, 3), days[1].Date);
        Assert.Equal(1, days[1].Summary.Made);
    }
}
