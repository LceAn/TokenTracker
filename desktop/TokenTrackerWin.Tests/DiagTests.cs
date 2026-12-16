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

        var line = Assert.Single(LinesOfTheLog(), candidate => candidate.EndsWith("[diag-tests] " + message, StringComparison.Ordinal));
        var writtenAt = DateTimeOffset.TryParseExact(line.Substring(0, line.IndexOf(' ')), "O", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
        Assert.True(writtenAt, "the line starts with the time it was written");
    }

    // xUnit runs the test classes side by side, and the others log while this
    // one reads: the update checker's tests write a dozen lines in the time it
    // takes to open the file. File.ReadLines shares the log with readers only,
    // so an open while one of them holds it is refused and the test fails. The
    // log is read the way it is tailed, sharing it with whoever writes to it,
    // and with the rotation that may move it.
    private static IEnumerable<string> LinesOfTheLog()
    {
        using var log = new FileStream(Diag.LogPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        using var reader = new StreamReader(log);
        while (reader.ReadLine() is { } line) yield return line;
    }
}
