using TokenTrackerWin;
using Xunit;

namespace TokenTrackerWin.Tests;

/// <summary>
/// A fetched installer is only staged once its record says what it is and what
/// it was verified against. The next launch trusts that record and nothing
/// else in the updates folder, so these cover what Find admits and what it
/// sweeps away.
/// </summary>
public class UpdateStagingTests : IDisposable
{
    private readonly string _directory = Path.Combine(Path.GetTempPath(), "tokentracker-staging-" + Guid.NewGuid().ToString("N"));

    public UpdateStagingTests() => Directory.CreateDirectory(_directory);

    public void Dispose()
    {
        try { Directory.Delete(_directory, recursive: true); } catch { }
    }

    private string Stage(string file, string version, string digest, UpdateChannel channel, string content = "installer bytes")
    {
        var path = Path.Combine(_directory, file);
        File.WriteAllText(path, content);
        UpdateStaging.Write(path, version, digest, channel);
        return path;
    }

    private static string DigestOf(string text)
        => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    [Fact]
    public void ARecordReadsBackAsItWasWritten()
    {
        var digest = DigestOf("installer bytes");
        var path = Stage("TokenTracker-Setup-2.1.0.exe", "2.1.0", digest.ToUpperInvariant(), UpdateChannel.Fork);

        var staged = UpdateStaging.Read(path);

        Assert.NotNull(staged);
        Assert.Equal(path, staged.Path);
        Assert.Equal("2.1.0", staged.Version);
        Assert.Equal(digest, staged.Digest);
        Assert.Equal("fork", staged.ChannelId);
        Assert.Null(staged.CustomRepo);
        Assert.True(UpdateStaging.IsFromChannel(staged, UpdateChannel.Fork));
        Assert.False(UpdateStaging.IsFromChannel(staged, UpdateChannel.Official));
    }

    [Fact]
    public void ACustomChannelsRecordNamesItsRepository()
    {
        var custom = new UpdateChannel(UpdateChannel.CustomId, "Someone/TokenTracker-build");
        var path = Stage("TokenTracker-Setup-9.9.9.exe", "9.9.9", new string('a', 64), custom);

        var staged = UpdateStaging.Read(path);

        Assert.NotNull(staged);
        Assert.Equal("Someone/TokenTracker-build", staged.CustomRepo);
        // The owner's case is not part of a repository's name.
        Assert.True(UpdateStaging.IsFromChannel(staged, new UpdateChannel(UpdateChannel.CustomId, "someone/tokentracker-build")));
        Assert.False(UpdateStaging.IsFromChannel(staged, new UpdateChannel(UpdateChannel.CustomId, "someone-else/TokenTracker-build")));
    }

    [Fact]
    public void AFileWithoutARecordOrWithOneThatCannotBeReadIsNothing()
    {
        var bare = Path.Combine(_directory, "TokenTracker-Setup-2.1.0.exe");
        File.WriteAllText(bare, "installer bytes");
        Assert.Null(UpdateStaging.Read(bare));

        File.WriteAllText(UpdateStaging.RecordPath(bare), "{ not json");
        Assert.Null(UpdateStaging.Read(bare));

        File.WriteAllText(UpdateStaging.RecordPath(bare), "{\"version\":\"2.1.0\",\"sha256\":\"\",\"channel\":\"fork\",\"customRepo\":null}");
        Assert.Null(UpdateStaging.Read(bare));
    }

    [Fact]
    public void FindGivesTheNewestPackageOfTheChannelAndSweepsTheRest()
    {
        var older = Stage("TokenTracker-Setup-2.0.1.exe", "2.0.1", new string('1', 64), UpdateChannel.Fork);
        var newest = Stage("TokenTracker-Setup-2.1.0.exe", "2.1.0", new string('2', 64), UpdateChannel.Fork);
        var otherChannel = Stage("TokenTracker-Setup-1.5.34.exe", "1.5.34", new string('3', 64), UpdateChannel.Official);
        var unrecorded = Path.Combine(_directory, "TokenTracker-Setup-3.0.0.exe");
        File.WriteAllText(unrecorded, "who knows");

        var found = UpdateStaging.Find(_directory, UpdateChannel.Fork);

        Assert.NotNull(found);
        Assert.Equal(newest, found.Path);
        Assert.Equal("2.1.0", found.Version);
        Assert.False(File.Exists(older));
        Assert.False(File.Exists(otherChannel));
        Assert.False(File.Exists(unrecorded));
        Assert.False(File.Exists(UpdateStaging.RecordPath(older)));
        Assert.True(File.Exists(UpdateStaging.RecordPath(newest)));
    }

    [Fact]
    public void FindSaysSoForAFolderThatHasNothingStaged()
    {
        Assert.Null(UpdateStaging.Find(_directory, UpdateChannel.Fork));
        Assert.Null(UpdateStaging.Find(Path.Combine(_directory, "not-there"), UpdateChannel.Fork));
    }

    [Fact]
    public void DiscardRemovesThePackageItsResumeStateAndItsRecord()
    {
        var path = Stage("TokenTracker-Setup-2.1.0.exe", "2.1.0", new string('4', 64), UpdateChannel.Fork);
        File.WriteAllText(path + ".part", "half");
        File.WriteAllText(path + ".resume.json", "{}");

        UpdateStaging.Discard(path);

        Assert.False(File.Exists(path));
        Assert.False(File.Exists(path + ".part"));
        Assert.False(File.Exists(path + ".resume.json"));
        Assert.False(File.Exists(UpdateStaging.RecordPath(path)));
        Assert.Empty(Directory.GetFiles(_directory));
    }

    [Fact]
    public void DiscardToleratesAFileThatIsAlreadyGone()
    {
        UpdateStaging.Discard(Path.Combine(_directory, "TokenTracker-Setup-never-there.exe"));
    }
}
