using BasketPong.Domain;
using Microsoft.EntityFrameworkCore;

namespace BasketPong.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public const string ShotVersionSequence = "shot_version_seq";

    public DbSet<User> Users => Set<User>();
    public DbSet<Shot> Shots => Set<Shot>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasSequence<long>(ShotVersionSequence);

        b.Entity<User>(e =>
        {
            e.ToTable("users");
            e.HasKey(x => x.Id);
            e.Property(x => x.Email).HasMaxLength(256).IsRequired();
            e.HasIndex(x => x.Email).IsUnique();
            e.Property(x => x.DisplayName).HasMaxLength(100).IsRequired();
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
        });

        b.Entity<Shot>(e =>
        {
            e.ToTable("shots");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.DeviceId).HasMaxLength(64);
            e.HasOne(x => x.Player).WithMany().HasForeignKey(x => x.PlayerId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => x.Version).IsUnique();
            e.HasIndex(x => new { x.PlayerId, x.TakenAt });
        });
    }

    /// <summary>
    /// Allocates <paramref name="count"/> new versions. Must run inside a transaction that already
    /// holds <see cref="LockShotWritesAsync"/>, so versions become visible in commit order and a
    /// pull with cursor N can never miss a row with version &lt;= N.
    /// </summary>
    public async Task<long[]> NextVersionsAsync(int count, CancellationToken ct)
    {
        if (count == 0) return [];
        return await Database
            .SqlQueryRaw<long>($"SELECT nextval('{ShotVersionSequence}') AS \"Value\" FROM generate_series(1, {{0}})", count)
            .ToArrayAsync(ct);
    }

    public Task LockShotWritesAsync(CancellationToken ct) =>
        Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(724001)", ct);
}
