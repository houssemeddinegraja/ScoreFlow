using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Arena.Api.Services;

public enum StorageArea { CompetitionFiles, Submissions, Solutions }

public interface IFileStorage
{
    Task<string> SaveAsync(StorageArea area, Stream content, CancellationToken ct = default);
    Stream OpenRead(string key);
    bool Exists(string key);
    void Delete(string key);
}