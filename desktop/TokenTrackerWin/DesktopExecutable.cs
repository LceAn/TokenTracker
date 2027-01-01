using System.IO;

namespace TokenTrackerWin;

/// <summary>
/// The 2.x updater relaunches TokenTracker.exe. On an in-place upgrade the
/// installer provides an identical apphost at that path. Treat only that copy
/// as the same program, never an unrelated installation or an old host.
/// </summary>
internal static class DesktopExecutable
{
    internal const string Name = "DuneTally.exe";
    private const string LegacyName = "TokenTracker.exe";
    private const StringComparison IgnoreCase = StringComparison.OrdinalIgnoreCase;

    internal static bool Matches(string current, string registered)
    {
        try
        {
            if (!Path.IsPathFullyQualified(registered)) return false;
            current = Path.GetFullPath(current);
            registered = Path.GetFullPath(registered);
            if (current.Equals(registered, IgnoreCase)) return true;
            var file = Path.GetFileName(current);
            var other = file.Equals(Name, IgnoreCase) ? LegacyName :
                        file.Equals(LegacyName, IgnoreCase) ? Name : null;
            if (other is null || !Path.Combine(Path.GetDirectoryName(current)!, other).Equals(registered, IgnoreCase))
                return false;

            // Compare only the small, local apphosts. Neither a matching
            // filename nor a matching version proves that this is the alias.
            var size = new FileInfo(current).Length;
            var candidate = new FileInfo(registered);
            return size is > 0 and <= 2 * 1024 * 1024 && candidate.Length == size &&
                   candidate.LinkTarget is null &&
                   File.ReadAllBytes(current).AsSpan().SequenceEqual(File.ReadAllBytes(registered));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return false;
        }
    }

    internal static string Preferred(string path)
    {
        if (!Path.GetFileName(path).Equals(LegacyName, IgnoreCase)) return path;
        var candidate = Path.Combine(Path.GetDirectoryName(path) ?? "", Name);
        return Matches(path, candidate) ? candidate : path;
    }

    internal static string AfterInstall(string path, string channelId)
    {
        // Switching back to the upstream installer restores its original filename.
        // The channel comes from the verified staged package, not a live preference.
        if (channelId == UpdateChannel.Official.Id && Path.GetFileName(path).Equals(Name, IgnoreCase))
            return Path.Combine(Path.GetDirectoryName(path) ?? "", LegacyName);
        return channelId == UpdateChannel.Fork.Id ? Preferred(path) : path;
    }
}
