using TokenTrackerWin;
using Xunit;

public sealed class DesktopExecutableTests : IDisposable
{
    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory("dunetally-host-");
    private string Current => Path.Combine(_folder.FullName, "DuneTally.exe");
    private string Alias => Path.Combine(_folder.FullName, "TokenTracker.exe");

    public void Dispose() => _folder.Delete(recursive: true);

    [Fact]
    public void InPlaceUpgradePreservesBothLauncherPaths()
    {
        File.WriteAllText(Current, "new host");
        File.Copy(Current, Alias);
        Assert.True(DesktopExecutable.Matches(Current, Alias));
        Assert.True(DesktopExecutable.Matches(Alias, Current));
        Assert.True(DesktopExecutable.Matches(Current, Current.ToUpperInvariant()));
        Assert.Equal(Current, DesktopExecutable.Preferred(Alias));
        Assert.Equal(Current, DesktopExecutable.AfterInstall(Alias, UpdateChannel.Fork.Id));
    }

    [Fact]
    public void AStaleOrAbsentHostDoesNotCountAsOurLoginEntry()
    {
        File.WriteAllText(Current, "new host");
        Assert.False(DesktopExecutable.Matches(Current, Alias));
        File.WriteAllText(Alias, "old host");
        Assert.False(DesktopExecutable.Matches(Current, Alias));
        Assert.Equal(Alias, DesktopExecutable.Preferred(Alias));
        Assert.False(DesktopExecutable.Matches(Current, "TokenTracker.exe"));
        Assert.False(DesktopExecutable.Matches(Current, Current + ".backup"));
        Assert.False(DesktopExecutable.Matches(Current, "bad\0path"));
    }

    [Fact]
    public void ASecondInstallationWithIdenticalBytesIsNotAnAlias()
    {
        var second = _folder.CreateSubdirectory("second");
        var other = Path.Combine(second.FullName, "TokenTracker.exe");
        File.WriteAllText(Current, "new host");
        File.Copy(Current, other);
        Assert.False(DesktopExecutable.Matches(Current, other));
    }

    [Fact]
    public void RestartMatchesTheStagedChannelAndStaysInTheSameDirectory()
    {
        Assert.Equal(Alias, DesktopExecutable.AfterInstall(Current, UpdateChannel.Official.Id));
        Assert.Equal(Current, DesktopExecutable.AfterInstall(Current, UpdateChannel.Fork.Id));
        Assert.Equal(Current, DesktopExecutable.AfterInstall(Current, UpdateChannel.CustomId));
        Assert.Equal(Alias, DesktopExecutable.AfterInstall(Alias, UpdateChannel.CustomId));
    }
}
