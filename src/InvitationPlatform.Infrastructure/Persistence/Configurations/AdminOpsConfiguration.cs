using InvitationPlatform.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace InvitationPlatform.Infrastructure.Persistence.Configurations;

public class GdprRequestConfiguration : IEntityTypeConfiguration<GdprRequest>
{
    public void Configure(EntityTypeBuilder<GdprRequest> builder)
    {
        builder.ToTable("GdprRequests");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasDefaultValueSql("NEWSEQUENTIALID()");
        builder.Property(x => x.Email).HasMaxLength(256).IsRequired();
        builder.Property(x => x.Notes).HasMaxLength(4000);
        builder.HasIndex(x => new { x.Status, x.DueAt });
    }
}

public class SupportRequestConfiguration : IEntityTypeConfiguration<SupportRequest>
{
    public void Configure(EntityTypeBuilder<SupportRequest> builder)
    {
        builder.ToTable("SupportRequests");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasDefaultValueSql("NEWSEQUENTIALID()");
        builder.Property(x => x.Email).HasMaxLength(256).IsRequired();
        builder.Property(x => x.Message).HasMaxLength(4000).IsRequired();
        builder.Property(x => x.PageUrl).HasMaxLength(500);
        builder.Property(x => x.UserAgent).HasMaxLength(500);
        builder.Property(x => x.AdminNotes).HasMaxLength(4000);
        builder.Property(x => x.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");
        builder.HasIndex(x => new { x.Status, x.CreatedAt });
    }
}

public class AdSpendEntryConfiguration : IEntityTypeConfiguration<AdSpendEntry>
{
    public void Configure(EntityTypeBuilder<AdSpendEntry> builder)
    {
        builder.ToTable("AdSpendEntries");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasDefaultValueSql("NEWSEQUENTIALID()");
        builder.Property(x => x.Month).HasMaxLength(7).IsRequired();
        builder.Property(x => x.Channel).HasMaxLength(100).IsRequired();
        builder.Property(x => x.AmountEur).HasPrecision(18, 2);
        builder.HasIndex(x => new { x.Month, x.Channel }).IsUnique();
    }
}
