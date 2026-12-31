using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Xunit;

namespace TokenTrackerWin;

public sealed class SmallUpdateTests : IDisposable
{
    private const string Setup = UpdateReleaseClient.SetupAssetName;
    private const string Version = "2.5.3";
    private static readonly InstalledRelease Installed = new(UpdateChannel.Fork, "2.2.0", null);
    private static readonly string Prefix = UpdateChannel.Fork.DownloadBase + "v" + Version + "/";
    private readonly string _root = Path.Combine(Path.GetTempPath(), "tracker-" + Guid.NewGuid().ToString("N"));
    private string Cache => Path.Combine(_root, "updates");
    private string Dashboard => Path.Combine(_root, "EmbeddedServer", "tokentracker", "dashboard");
    private readonly Dictionary<string, byte[]> _assets = new();
    private readonly List<string> _downloads = new();
    private readonly string _ui = UpdatePackages.DashboardPrefix + new string('a', 64) + ".zip";
    private readonly string _app;
    private readonly HttpClient _http;
    private readonly Dictionary<string, string> _sums = new();

    public SmallUpdateTests()
    {
        Directory.CreateDirectory(Dashboard);
        File.WriteAllText(Path.Combine(_root, "unins000.exe"), "installed");
        var runtime = WriteManifest("TokenTracker.runtime.json", new Dictionary<string, string>
        {
            ["EmbeddedServer/node.exe"] = Put("EmbeddedServer/node.exe", "pinned runtime")
        });
        WriteManifest("TokenTracker.host.json", new
        {
            Key = new string('a', 64),
            RuntimeKey = runtime,
            Files = new Dictionary<string, string> { ["TokenTracker.dll"] = Put("TokenTracker.dll", "host") }
        });
        _app = UpdatePackages.AppPrefix + runtime + ".exe";
        _assets[Setup] = new byte[16000];
        _assets[_app] = new byte[4000];
        _assets[_ui] = Zip("index.html", "pet.html", "quota.html", "assets/new.js");
        foreach (var (name, body) in _assets) _sums[name] = Hash(body);
        _http = new HttpClient(new Transport(Respond));
    }

    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    private string WriteManifest(string name, object value) => Put(name, JsonSerializer.Serialize(value));
    private string Put(string name, string value)
    {
        File.WriteAllText(Path.Combine(_root, name), value);
        return Hash(Encoding.UTF8.GetBytes(value));
    }

    private static byte[] Zip(params string[] entries)
    {
        using var memory = new MemoryStream();
        using (var zip = new ZipArchive(memory, ZipArchiveMode.Create, true))
        {
            foreach (var name in entries)
            {
                using var stream = new StreamWriter(zip.CreateEntry(name).Open());
                stream.Write("new " + name);
            }
        }
        return memory.ToArray();
    }

    private sealed class Transport(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
            => Task.FromResult(respond(request));
    }

    private HttpResponseMessage Respond(HttpRequestMessage request)
    {
        var uri = request.RequestUri!.AbsoluteUri;
        if (uri.Contains("/repos/"))
        {
            var release = new
            {
                tag_name = "v" + Version,
                assets = new[] { Setup, "SHA256SUMS" }.Select(name => new
                {
                    name, browser_download_url = Prefix + name, size = _assets[Setup].Length
                })
            };
            return new(HttpStatusCode.OK) { Content = new StringContent(uri.Contains("?")
                ? JsonSerializer.Serialize(new[] { release }) : JsonSerializer.Serialize(release)) };
        }
        Assert.StartsWith(Prefix, uri);
        var name = uri[Prefix.Length..];
        if (name == "SHA256SUMS")
            return new(HttpStatusCode.OK) { Content = new StringContent(string.Join("\n", _sums.Select(pair => $"{pair.Value}  {pair.Key}"))) };
        if (!_assets.TryGetValue(name, out var bytes)) return new(HttpStatusCode.NotFound);
        if (request.Method == HttpMethod.Get) _downloads.Add(name);
        return new(HttpStatusCode.OK) { Content = new ByteArrayContent(bytes) };
    }

    private UpdateChecker Checker() => new(_http, installed: Installed, root: _root, directory: Cache);

    private async Task<UpdateChecker> Download()
    {
        var checker = Checker();
        Assert.Equal(UpdateChecker.CheckOutcome.UpdateAvailable, await checker.CheckAsync(silent: false));
        Assert.True(await checker.DownloadAsync());
        Assert.Equal(UpdateChecker.UpdateState.ReadyToInstall, checker.State);
        return checker;
    }

    [Fact]
    public async Task HotUpdateWaitsForConfirmationAndPersistsWithoutQuitting()
    {
        var checker = await Download();
        Assert.Equal([_ui], _downloads);
        Assert.True(checker.IsDashboardUpdate);
        Assert.Equal(_assets[_ui].Length, checker.DownloadBytes);
        Assert.True(UpdateStaging.Find(Cache, UpdateChannel.Fork)!.IsDashboard);
        Assert.False(File.Exists(Path.Combine(Dashboard, "active.json")));
        int refresh = 0, quit = 0;
        checker.QuitRequested += () => quit++;
        checker.DashboardUpdated += () => refresh++;
        Assert.True(await checker.InstallAsync());
        Assert.Equal((1, 0), (refresh, quit));
        Assert.Equal(UpdateChecker.UpdateState.Idle, checker.State);
        Assert.Equal(Version, checker.CurrentVersion);
        Assert.Null(UpdateStaging.Find(Cache, UpdateChannel.Fork));
        Assert.Equal(Version, Checker().DisplayVersion);
        Assert.Equal(UpdateChecker.CheckOutcome.UpToDate, await Checker().CheckAsync(silent: false));
        Assert.Null(new DashboardUpdate(_root, "2.4.0").CurrentVersion());
        File.Delete(Directory.GetFiles(Dashboard, "index.html", SearchOption.AllDirectories).Single());
        Assert.Equal(Installed.Version, Checker().CurrentVersion);
    }

    [Fact]
    public async Task AChangedHostStillReusesAnUnchangedRuntime()
    {
        Put("TokenTracker.dll", "other host");
        var checker = await Download();
        Assert.Equal([_app], _downloads);
        Assert.False(checker.IsDashboardUpdate);
        Assert.Equal(_app, UpdateStaging.Find(Cache, UpdateChannel.Fork)!.Asset);
        Assert.True(checker.Reset());
        Assert.Null(UpdateStaging.Find(Cache, UpdateChannel.Fork));
    }

    [Theory]
    [InlineData("runtime")]
    [InlineData("legacy")]
    [InlineData("missing")]
    [InlineData("oversize")]
    [InlineData("portable")]
    public async Task FallsBackToVerifiedSetup(string reason)
    {
        switch (reason)
        {
            case "runtime": Put("EmbeddedServer/node.exe", "changed"); break;
            case "legacy": _sums.Remove(_ui); _sums.Remove(_app); break;
            case "missing": _assets.Remove(_ui); _assets.Remove(_app); break;
            case "oversize": _assets[_ui] = _assets[_app] = _assets[Setup]; break;
            case "portable": _sums.Remove(_ui); File.Delete(Path.Combine(_root, "unins000.exe")); break;
        }
        var checker = await Download();
        Assert.Equal([Setup], _downloads);
        Assert.Equal(checker.FullBytes, checker.DownloadBytes);
        Assert.Null(UpdateStaging.Find(Cache, UpdateChannel.Fork)!.Asset);
    }

    [Fact]
    public async Task RuntimeManifestFromAnotherBuildCannotSelectTheOldDashboard()
    {
        WriteManifest("TokenTracker.runtime.json", new Dictionary<string, string>
        {
            ["EmbeddedServer/node.exe"] = Put("EmbeddedServer/node.exe", "different runtime")
        });
        await Download();
        Assert.Equal([Setup], _downloads);
    }

    [Fact]
    public async Task MissingFullDigestRefusesAllDownloads()
    {
        _sums.Remove(Setup);
        var checker = Checker();
        Assert.Equal(UpdateChecker.CheckOutcome.UpdateAvailable, await checker.CheckAsync(silent: false));
        Assert.False(await checker.DownloadAsync());
        Assert.Empty(_downloads);
        Assert.Equal(UpdateChecker.UpdateState.UpdateAvailable, checker.State);
    }

    [Fact]
    public async Task BadDigestNeverStagesThatPackage()
    {
        _sums[_ui] = _sums[_app] = new string('b', 64);
        await Download();
        Assert.Equal([_ui, _app, Setup], _downloads);
        Assert.Null(UpdateStaging.Find(Cache, UpdateChannel.Fork)!.Asset);
        Assert.Empty(Directory.GetFiles(Cache, "*.zip"));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task RechecksTheStagedBytesAndRuntimeBeforeApplying(bool changeRuntime)
    {
        var checker = await Download();
        if (changeRuntime) Put("EmbeddedServer/node.exe", "changed");
        else File.WriteAllText(UpdateStaging.Find(Cache, UpdateChannel.Fork)!.Path, "changed");
        Assert.False(await checker.InstallAsync());
        Assert.Null(UpdateStaging.Find(Cache, UpdateChannel.Fork));
        Assert.Equal(Installed.Version, checker.CurrentVersion);
        Assert.False(File.Exists(Path.Combine(Dashboard, "active.json")));
        Assert.True(await checker.DownloadAsync());
        Assert.Equal([_ui, Setup], _downloads);
    }

    [Theory]
    [InlineData("../../escape.js")]
    [InlineData(@"..\escape.js")]
    [InlineData("index.html:other")]
    [InlineData("/outside")]
    [InlineData("index.html")]
    public void InvalidArchivePreservesTheActiveGeneration(string badPath)
    {
        var ui = new DashboardUpdate(_root, Installed.Version);
        var file = Path.Combine(_root, "ui.zip");
        File.WriteAllBytes(file, _assets[_ui]);
        ui.Activate(file, Version);
        File.WriteAllBytes(file, Zip("index.html", "pet.html", "quota.html", badPath));
        if (badPath == "index.html")
            Assert.ThrowsAny<IOException>(() => ui.Activate(file, "2.5.4"));
        else
            Assert.Throws<InvalidDataException>(() => ui.Activate(file, "2.5.4"));
        Assert.Equal(Version, ui.CurrentVersion());
        Assert.False(File.Exists(Path.Combine(Dashboard, "escape.js")));
        Assert.Single(Directory.GetDirectories(Path.Combine(Dashboard, "hot")));
    }

    [Fact]
    public void SmallPackagesRequireTheExactForkAndTag()
    {
        string? Resolve(UpdateChannel channel, string prefix)
            => UpdatePackages.ReleaseBase(Installed, channel, Version, prefix + Setup, Prefix + "SHA256SUMS");
        Assert.Equal(Prefix, Resolve(UpdateChannel.Fork, Prefix));
        Assert.Null(Resolve(UpdateChannel.Official, Prefix));
        Assert.Null(Resolve(UpdateChannel.Custom("another/repo"), Prefix));
        Assert.Null(Resolve(UpdateChannel.Fork, Prefix.Replace(Version, "2.5.2")));
        Assert.Null(Resolve(UpdateChannel.Fork, Prefix.Replace("github.com", "other.test")));
    }

    public void Dispose()
    {
        _http.Dispose();
        Directory.Delete(_root, recursive: true);
    }
}
