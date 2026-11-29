using InvitationPlatform.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace InvitationPlatform.Infrastructure.Persistence.Configurations;

public class FunnelEventConfiguration : IEntityTypeConfiguration<FunnelEvent>
{
    public void Configure(EntityTypeBuilder<FunnelEvent> builder)
    {
        builder.ToTable("FunnelEvents");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).HasDefaultValueSql("NEWSEQUENTIALID()");
        builder.Property(x => x.Name).HasMaxLength(50).IsRequired();
        builder.Property(x => x.Key).HasMaxLength(64).IsRequired();
        builder.Property(x => x.Detail).HasMaxLength(200);
        builder.Property(x => x.OccurredAt).HasDefaultValueSql("SYSUTCDATETIME()");
        // A step happens once per tenant + event + key; the index enforces it under concurrency.
        builder.HasIndex(x => new { x.Name, x.TenantId, x.EventId, x.Key }).IsUnique();
        builder.HasIndex(x => x.OccurredAt);
    }
}
