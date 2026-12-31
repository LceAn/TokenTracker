using System.IO;
using System.IO.Compression;
using System.Text.Json;

namespace TokenTrackerWin;

/// <summary>
/// The loopback server reads active.json once per static request. Unpack to
/// a new directory and replace only that pointer. An interrupted extraction
/// leaves the previous dashboard (or the bundled dist) usable.
/// </summary>
internal sealed class DashboardUpdate(string root, string nativeVersion)
{
    private readonly string _dashboard = Path.Combine(root, "EmbeddedServer", "tokentracker", "dashboard");
    private string Marker => Path.Combine(_dashboard, "active.json");
    private string Hot => Path.Combine(_dashboard, "hot");
    private sealed record Active(string Base, string Version, string Directory);
    private static readonly string[] Entries = ["index.html", "pet.html", "quota.html"];

    internal static bool IsVersion(string? value)
        => Version.TryParse(value, out var v) && v.Build >= 0 && v.Revision < 0 && v.ToString() == value;

    internal string? CurrentVersion() => ReadActive()?.Version;

    private Active? ReadActive()
    {
        try
        {
            var active = JsonSerializer.Deserialize<Active>(File.ReadAllBytes(Marker));
            return active?.Base == nativeVersion && IsVersion(active.Version)
                && UpdateChecker.CompareVersions(active.Version, nativeVersion) > 0
                && Guid.TryParseExact(active.Directory, "N", out _)
                && Entries.All(name => File.Exists(Path.Combine(Hot, active.Directory, name))) ? active : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            return null;
        }
    }

    internal void Activate(string archive, string version)
    {
        var previous = ReadActive();
        if (!IsVersion(version) || UpdateChecker.CompareVersions(version, previous?.Version ?? nativeVersion) <= 0)
            throw new InvalidDataException("Dashboard update does not advance the installed version.");
        var next = new Active(nativeVersion, version, Guid.NewGuid().ToString("N"));
        var target = Path.Combine(Hot, next.Directory);
        var pending = Marker + ".tmp";
        Directory.CreateDirectory(target);
        try
        {
            using var zip = ZipFile.OpenRead(archive);
            if (zip.Entries.Count > 4096) throw new InvalidDataException("Too many dashboard files.");
            long remaining = 128 * 1024 * 1024;
            var buffer = new byte[81920];
            foreach (var entry in zip.Entries)
            {
                // New-Zip emits files only, with '/' separators. Reject aliases,
                // alternate data streams and traversal before touching the path.
                var parts = entry.FullName.Split('/');
                if (parts.Any(p => p.Length == 0 || p.EndsWith('.') || p.EndsWith(' ')
                    || p.Contains('\\') || p.Contains(':') || p.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
                    || (remaining -= entry.Length) < 0)
                    throw new InvalidDataException("Invalid dashboard entry.");
                var file = Path.Combine(target, entry.FullName);
                Directory.CreateDirectory(Path.GetDirectoryName(file)!);
                using var input = entry.Open();
                using var output = new FileStream(file, FileMode.CreateNew, FileAccess.Write);
                long left = entry.Length;
                while (left > 0)
                {
                    var count = input.Read(buffer, 0, (int)Math.Min(buffer.Length, left));
                    if (count == 0) throw new InvalidDataException("Truncated dashboard entry.");
                    output.Write(buffer, 0, count);
                    left -= count;
                }
                if (input.ReadByte() != -1) throw new InvalidDataException("Oversize dashboard entry.");
            }
            if (!Entries.All(name => new FileInfo(Path.Combine(target, name)) is { Exists: true, Length: > 0 }))
                throw new InvalidDataException("Incomplete dashboard package.");
            File.WriteAllBytes(pending, JsonSerializer.SerializeToUtf8Bytes(next));
            File.Move(pending, Marker, overwrite: true);
        }
        catch
        {
            try { File.Delete(pending); } catch { }
            try { Directory.Delete(target, recursive: true); } catch { }
            throw;
        }

        // Keep one previous generation for requests already in flight.
        try
        {
            foreach (var path in Directory.EnumerateDirectories(Hot))
            {
                var name = Path.GetFileName(path);
                if (Guid.TryParseExact(name, "N", out _) && name != next.Directory && name != previous?.Directory)
                    Directory.Delete(path, recursive: true);
            }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
