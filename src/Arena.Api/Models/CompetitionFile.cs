using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Api.Models
{
    public class CompetitionFile
    {
        public Guid Id { get; set; }
        public required Guid CompetitionId { get; set; }
        public Competition? Competition { get; set; }
        public string FileName { get; set; } = "";
        public FileKind FileKind { get; set; }
        public string StorageKey { get; set; } = "";
        public long SizeInBytes { get; set; }
        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    }
}