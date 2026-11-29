using InvitationPlatform.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace InvitationPlatform.Infrastructure.Persistence.Configurations;

public class WaitlistEntryConfiguration : IEntityTypeConfiguration<WaitlistEntry>
{
    public void Configure(EntityTypeBuilder<WaitlistEntry> builder)
    {
        builder.ToTable("WaitlistEntries");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasDefaultValueSql("NEWSEQUENTIALID()");
        builder.Property(x => x.Email).HasMaxLength(256).IsRequired();
        builder.HasIndex(x => x.Email).IsUnique();
        builder.Property(x => x.EventType).HasMaxLength(50);
        builder.Property(x => x.EventMonth).HasMaxLength(7);
        builder.Property(x => x.Locale).HasMaxLength(10).IsRequired();
        builder.Property(x => x.Token).HasMaxLength(64).IsRequired();
        builder.HasIndex(x => x.Token).IsUnique();
        builder.Property(x => x.ConsentVersion).HasMaxLength(50);
        builder.Property(x => x.UtmSource).HasMaxLength(100);
        builder.Property(x => x.UtmMedium).HasMaxLength(100);
        builder.Property(x => x.UtmCampaign).HasMaxLength(100);
        builder.Property(x => x.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");
    }
}
