using System.IO;
using System.Text.Json;

namespace TokenTrackerWin;

/// <summary>A setup file with the record kept beside it.</summary>
internal sealed record StagedSetup(string Path, string Version, string Digest, string ChannelId, string? CustomRepo,
    string? Asset = null)
{
    public bool IsDashboard => Asset?.StartsWith(UpdatePackages.DashboardPrefix, StringComparison.Ordinal) == true;
}

/// <summary>
/// The record kept beside a fetched installer: which version it is, the digest
/// it was verified against, and the channel it came from. The next launch reads
/// it to tell a package that may be installed from a file that merely sits in
/// the updates folder, and hashes the file again against that digest.
/// </summary>
internal static class UpdateStaging
{
    private const string RecordSuffix = ".verified.json";
    private static readonly string[] Patterns = ["TokenTracker-Setup-*.exe", "TokenTracker-Update-*.exe", "TokenTracker-Dashboard-*.zip"];

    private sealed record Record(string Version, string Sha256, string Channel, string? CustomRepo, string? Asset);

    internal static string RecordPath(string setupPath) => setupPath + RecordSuffix;

    internal static StagedSetup Write(string setupPath, string version, string digest, UpdateChannel channel, string? asset = null)
    {
        var record = new Record(version, digest.ToLowerInvariant(), channel.Id, channel.IsCustom ? channel.OwnerRepo : null, asset);
        var path = RecordPath(setupPath);
        File.WriteAllBytes(path + ".tmp", JsonSerializer.SerializeToUtf8Bytes(record));
        File.Move(path + ".tmp", path, overwrite: true);
        return new StagedSetup(setupPath, version, record.Sha256, channel.Id, record.CustomRepo, asset);
    }

    /// <summary>The record beside a setup file; null when there is none or it cannot be read.</summary>
    internal static StagedSetup? Read(string setupPath)
    {
        try
        {
            var record = JsonSerializer.Deserialize<Record>(File.ReadAllText(RecordPath(setupPath)));
            if (record is null
                || string.IsNullOrWhiteSpace(record.Version)
                || string.IsNullOrWhiteSpace(record.Sha256)
                || string.IsNullOrWhiteSpace(record.Channel))
                return null;
            var staged = new StagedSetup(setupPath, record.Version, record.Sha256, record.Channel, record.CustomRepo, record.Asset);
            if (staged.IsDashboard != setupPath.EndsWith(".zip", StringComparison.OrdinalIgnoreCase)
                || (staged.Asset is null && !Path.GetFileName(setupPath).StartsWith("TokenTracker-Setup-", StringComparison.OrdinalIgnoreCase)))
                return null;
            return staged;
        }
        catch
        {
            return null;
        }
    }

    /// <summary>Whether a record names the given channel: its id, and for a custom one its repository too.</summary>
    internal static bool IsFromChannel(StagedSetup staged, UpdateChannel channel)
        => staged.ChannelId == channel.Id
           && (channel.IsCustom
               ? string.Equals(staged.CustomRepo, channel.OwnerRepo, StringComparison.OrdinalIgnoreCase)
               : staged.CustomRepo is null);

    /// <summary>
    /// The newest recorded package in <paramref name="directory"/> that came from
    /// <paramref name="channel"/>. A record for another channel, or a package an
    /// older one left beside a newer, is discarded on the way.
    /// </summary>
    internal static StagedSetup? Find(string directory, UpdateChannel channel)
    {
        StagedSetup? newest = null;
        if (!Directory.Exists(directory)) return null;
        foreach (var path in Patterns.SelectMany(pattern => Directory.EnumerateFiles(directory, pattern)))
        {
            var staged = Read(path);
            if (staged is null || !IsFromChannel(staged, channel))
            {
                Discard(path);
                continue;
            }
            if (newest is null || UpdateChecker.CompareVersions(staged.Version, newest.Version) > 0)
            {
                if (newest is not null) Discard(newest.Path);
                newest = staged;
            }
            else
            {
                Discard(path);
            }
        }
        return newest;
    }

    /// <summary>
    /// Remove a setup file with its resume state and its record, so nothing
    /// executable is left staged and a retry starts from zero.
    /// </summary>
    internal static void Discard(string setupPath)
    {
        foreach (var path in new[] { setupPath, setupPath + ".part", setupPath + ".resume.json", RecordPath(setupPath), RecordPath(setupPath) + ".tmp" })
        {
            try { File.Delete(path); }
            catch { /* nothing to remove, or it will go with the next download */ }
        }
    }
}
