using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Arena.Api.Models;

namespace Arena.Api.Data
{
    public class AppDbContext : IdentityDbContext<AppUser>
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }
        public DbSet<Competition> Competitions => Set<Competition>();
        public DbSet<CompetitionFile> CompetitionFiles => Set<CompetitionFile>();
        public DbSet<Submission> Submissions => Set<Submission>();

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            builder.Entity<Competition>(e =>
            {
                e.HasIndex(c => c.Slug).IsUnique();
                e.Property(c => c.Status).HasConversion<string>();
                e.HasOne(c => c.Host)
                    .WithMany()
                    .HasForeignKey(c => c.HostId)
                    .OnDelete(DeleteBehavior.Restrict);
                e.Property(c => c.Slug).HasMaxLength(100);
            });
            builder.Entity<CompetitionFile>(e =>
            {
                e.HasIndex(cf => cf.StorageKey).IsUnique();
                e.Property(cf => cf.FileKind).HasConversion<string>();
                e.HasOne(cf => cf.Competition)
                    .WithMany(c => c.Files)
                    .HasForeignKey(cf => cf.CompetitionId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            builder.Entity<Submission>(e =>
            {
                e.HasIndex(s => s.StorageKey).IsUnique();
                e.Property(s => s.Status).HasConversion<string>();
                e.Property(s => s.Failure).HasConversion<string>();
                e.HasOne(s => s.Competition)
                    .WithMany(c => c.Submissions)
                    .HasForeignKey(s => s.CompetitionId)
                    .OnDelete(DeleteBehavior.Cascade);
                e.HasOne(s => s.User)
                    .WithMany()
                    .HasForeignKey(s => s.UserId)
                    .OnDelete(DeleteBehavior.Restrict);
                e.HasIndex(s => new { s.CompetitionId, s.UserId });
            });
        }
    }
}