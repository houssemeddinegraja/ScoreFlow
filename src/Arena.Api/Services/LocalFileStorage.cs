namespace Arena.Api.Services;

public class LocalFileStorage : IFileStorage
{
    private readonly string _root;

    public LocalFileStorage(IConfiguration config, IWebHostEnvironment env)
    {
        var configured = config["Storage:Root"]
            ?? throw new InvalidOperationException("Missing config 'Storage:Root'");
        _root = Path.GetFullPath(Path.IsPathRooted(configured)
            ? configured
            : Path.Combine(env.ContentRootPath, configured));
        Directory.CreateDirectory(_root);
    }

    public async Task<string> SaveAsync(StorageArea area, Stream content, CancellationToken ct = default)
    {
        var key = $"{area.ToString().ToLowerInvariant()}/{Guid.NewGuid():N}.csv";
        var path = Resolve(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        try
        {
            await using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            await content.CopyToAsync(file, ct);
        }
        catch
        {
            if (File.Exists(path)) File.Delete(path);   // never keep a half-written file
            throw;
        }
        return key;
    }

    public Stream OpenRead(string key) =>
        new FileStream(Resolve(key), FileMode.Open, FileAccess.Read, FileShare.Read);

    public bool Exists(string key) => File.Exists(Resolve(key));

    public void Delete(string key)
    {
        var path = Resolve(key);
        if (File.Exists(path)) File.Delete(path);
    }

    // Turns a key into a full path, and refuses anything that escapes the root folder.
    private string Resolve(string key)
    {
        var full = Path.GetFullPath(Path.Combine(_root, key));
        if (!full.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
            throw new InvalidOperationException("Invalid storage key");
        return full;
    }
}