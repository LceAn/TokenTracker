using System.Globalization;
using TokenTrackerWin;
using Xunit;

namespace TokenTrackerWin.Tests;

/// <summary>
/// The host's one log belongs to the installed app: it is what a maintainer
/// reads to see what an update or a sign-in really did. The code under test
/// writes to it too, unless the test assembly is pointed elsewhere.
/// </summary>
public class DiagTests
{
    [Fact]
    public void LinesWrittenUnderTestStayOutOfTheInstalledAppsLog()
    {
        var installed = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "TokenTracker", "windows-host.log");

        Assert.NotEqual(installed, Diag.LogPath);
    }

    [Fact]
    public void ALineCarriesItsTimeAndItsComponent()
    {
        var message = "written by the test " + Guid.NewGuid().ToString("N");

        Diag.Log("diag-tests", message);

        var line = Assert.Single(File.ReadLines(Diag.LogPath), candidate => candidate.EndsWith("[diag-tests] " + message, StringComparison.Ordinal));
        var writtenAt = DateTimeOffset.TryParseExact(line.Substring(0, line.IndexOf(' ')), "O", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
        Assert.True(writtenAt, "the line starts with the time it was written");
    }
}
