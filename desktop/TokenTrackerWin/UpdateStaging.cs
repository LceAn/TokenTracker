using System.IO;
using System.Text.Json;

namespace TokenTrackerWin;

/// <summary>A setup file with the record kept beside it.</summary>
internal sealed record StagedSetup(string Path, string Version, string Digest, string ChannelId, string? CustomRepo);

/// <summary>
/// The record kept beside a fetched installer: which version it is, the digest
/// it was verified against, and the channel it came from. The next launch reads
/// it to tell a package that may be installed from a file that merely sits in
/// the updates folder, and hashes the file again against that digest.
/// </summary>
internal static class UpdateStaging
{
    private const string RecordSuffix = ".verified.json";
    private const string SetupPattern = "TokenTracker-Setup-*.exe";

    private sealed record Record(string Version, string Sha256, string Channel, string? CustomRepo);

    internal static string RecordPath(string setupPath) => setupPath + RecordSuffix;

    internal static void Write(string setupPath, string version, string digest, UpdateChannel channel)
    {
        var record = new Record(version, digest.ToLowerInvariant(), channel.Id, channel.IsCustom ? channel.OwnerRepo : null);
        File.WriteAllText(RecordPath(setupPath), JsonSerializer.Serialize(record));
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
            return new StagedSetup(setupPath, record.Version, record.Sha256, record.Channel, record.CustomRepo);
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
        foreach (var path in Directory.EnumerateFiles(directory, SetupPattern))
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
        foreach (var path in new[] { setupPath, setupPath + ".part", setupPath + ".resume.json", RecordPath(setupPath) })
        {
            try { File.Delete(path); }
            catch { /* nothing to remove, or it will go with the next download */ }
        }
    }
}
