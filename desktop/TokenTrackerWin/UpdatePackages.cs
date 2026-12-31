using System.IO;
using System.Security.Cryptography;
using System.Text.Json;

namespace TokenTrackerWin;

/// <summary>
/// An optional package is addressed by the files it can reuse, not by the
/// previous version. Skipping releases costs no extra downloads. Only local
/// build manifests supply paths, never a release asset or a URL.
/// </summary>
internal sealed class UpdatePackages(string root)
{
    internal const string DashboardPrefix = "TokenTracker-Dashboard-";
    internal const string AppPrefix = "TokenTracker-Update-";
    private sealed record Host(string Key, string RuntimeKey, Dictionary<string, string> Files);

    // The fork's release script publishes both optional assets next to Setup.
    // Only derive a sibling URL for an exact, same-channel GitHub release.
    internal static string? ReleaseBase(InstalledRelease installed, UpdateChannel? channel,
        string version, string setupUrl, string? sumsUrl)
    {
        if (installed.Channel != UpdateChannel.Fork || installed.HasLegacyNumbering
            || channel != installed.Channel || !DashboardUpdate.IsVersion(version)) return null;
        var prefix = channel.DownloadBase + "v" + version + "/";
        return string.Equals(setupUrl, prefix + UpdateReleaseClient.SetupAssetName, StringComparison.OrdinalIgnoreCase)
            && string.Equals(sumsUrl, prefix + UpdateIntegrity.ChecksumsAssetName, StringComparison.OrdinalIgnoreCase)
            ? prefix : null;
    }

    internal IEnumerable<string> CompatibleAssets(Func<string, bool> advertised)
    {
        var manifestPath = Path.Combine(root, "TokenTracker.runtime.json");
        if (!File.Exists(manifestPath)) yield break;
        var runtime = File.ReadAllBytes(manifestPath);
        var runtimeKey = Hash(runtime);
        var appName = AppPrefix + runtimeKey + ".exe";
        var appAvailable = advertised(appName) && File.Exists(Path.Combine(root, "unins000.exe"));
        var host = ReadHost();
        var uiName = DashboardPrefix + host?.Key + ".zip";
        var uiAvailable = host?.RuntimeKey == runtimeKey && host.Files is not null
            && UpdateIntegrity.IsSha256Hex(host.Key) && advertised(uiName);
        if (!uiAvailable && !appAvailable) yield break;

        // Check the actual installation, including the bundled Node executable,
        // .NET and node_modules. A matching manifest alone is not sufficient.
        var files = JsonSerializer.Deserialize<Dictionary<string, string>>(runtime);
        if (files is null || !files.ContainsKey("EmbeddedServer/node.exe") || !Matches(files)) yield break;
        if (uiAvailable && host?.Files is { } appFiles && appFiles.ContainsKey("TokenTracker.dll") && Matches(appFiles))
            yield return uiName;
        if (appAvailable) yield return appName;
    }

    private Host? ReadHost()
    {
        var path = Path.Combine(root, "TokenTracker.host.json");
        return File.Exists(path) ? JsonSerializer.Deserialize<Host>(File.ReadAllBytes(path)) : null;
    }

    private bool Matches(Dictionary<string, string> files)
    {
        foreach (var (relative, digest) in files)
        {
            if (relative.Contains('\\') || relative.Contains(':')
                || relative.Split('/').Any(p => p is "" or "." or "..")) return false;
            var path = Path.Combine(root, relative);
            if (!File.Exists(path)) return false;
            using var stream = File.OpenRead(path);
            if (!UpdateIntegrity.Matches(digest, Convert.ToHexString(SHA256.HashData(stream)))) return false;
        }
        return true;
    }

    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
}
