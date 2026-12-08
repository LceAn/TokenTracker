using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json.Nodes;
using TokenTrackerWin;
using Xunit;

namespace TokenTrackerWin.Tests;

/// <summary>
/// The reader's two choices beyond "which repository": the beta track, which
/// takes pre-releases, and the Gitee mirror, whose release payload differs from
/// GitHub's in one way that matters — it carries no asset size.
/// </summary>
public sealed class UpdateReleaseSourcesTests
{
    private const string GiteeList = "https://gitee.com/api/v5/repos/LceAn/TokenTracker/releases?per_page=10";
    private const string GitHubList = "https://api.github.com/repos/LceAn/TokenTracker/releases?per_page=10";
    private const string SetupUrl = "https://gitee.com/lcean/TokenTracker/releases/download/v2.1.2/TokenTracker-Setup.exe";
    private const long SetupSize = 86_938_397;

    [Fact]
    public async Task GiteeReleaseIsReadAndItsSizeTakenFromTheAddress()
    {
        var calls = new List<(HttpMethod Method, string Url)>();
        using var http = Http(request =>
        {
            calls.Add((request.Method, request.RequestUri!.AbsoluteUri));
            if (request.Method == HttpMethod.Head)
            {
                var head = new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent([]) };
                head.Content.Headers.ContentLength = SetupSize;
                head.Content.Headers.ContentType = new MediaTypeHeaderValue("application/vnd.microsoft.portable-executable");
                return head;
            }
            return Json(GiteeReleases(prerelease: false, withSize: false));
        });

        var client = new UpdateReleaseClient(http);
        var release = await client.FetchLatestAsync(UpdateChannel.Fork, allowPrerelease: false, UpdateReleaseClient.Source.Gitee, default);

        Assert.Equal("2.1.2", release.Version);
        Assert.Equal(SetupUrl, release.SetupUrl);
        Assert.Equal(SetupSize, release.SetupSize);
        Assert.Equal("https://gitee.com/lcean/TokenTracker/releases/download/v2.1.2/SHA256SUMS", release.ChecksumsUrl);
        // The list first, then the address for the length GitHub would have sent.
        Assert.Equal([(HttpMethod.Get, GiteeList), (HttpMethod.Head, SetupUrl)], calls);
    }

    [Fact]
    public async Task BetaTrackTakesThePreReleaseAtTheTopOfTheList()
    {
        using var http = Http(request =>
            request.RequestUri!.AbsoluteUri == GitHubList
                ? Json(GitHubReleases(prerelease: true))
                : throw new InvalidOperationException("unexpected " + request.RequestUri));

        var client = new UpdateReleaseClient(http);
        var release = await client.FetchLatestAsync(UpdateChannel.Fork, allowPrerelease: true, UpdateReleaseClient.Source.GitHub, default);

        Assert.Equal("2.2.0", release.Version);
        Assert.Equal(900, release.SetupSize);
    }

    [Fact]
    public async Task StableTrackKeepsToTheLatestEndpoint()
    {
        // The stable track never reads the list: /releases/latest is the
        // release proper, and a pre-release cannot appear in it at all.
        var calls = new List<string>();
        using var http = Http(request =>
        {
            calls.Add(request.RequestUri!.AbsoluteUri);
            return Json("""
            {
              "tag_name": "v2.1.5",
              "prerelease": false,
              "draft": false,
              "assets": [
                { "name": "TokenTracker-Setup.exe", "size": 900, "browser_download_url": "https://github.com/LceAn/TokenTracker/releases/download/v2.1.5/TokenTracker-Setup.exe" }
              ]
            }
            """);
        });

        var client = new UpdateReleaseClient(http);
        var release = await client.FetchLatestAsync(UpdateChannel.Fork, allowPrerelease: false, UpdateReleaseClient.Source.GitHub, default);

        Assert.Equal("2.1.5", release.Version);
        Assert.Equal("https://api.github.com/repos/LceAn/TokenTracker/releases/latest", calls[^1]);
    }

    [Fact]
    public async Task AutoAsksGitHubAndFallsBackToTheMirror()
    {
        var calls = new List<string>();
        using var http = Http(request =>
        {
            calls.Add(request.RequestUri!.AbsoluteUri);
            if (request.RequestUri.Host == "api.github.com")
                return new HttpResponseMessage(HttpStatusCode.BadGateway);
            if (request.Method == HttpMethod.Head)
            {
                var head = new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent([]) };
                head.Content.Headers.ContentLength = SetupSize;
                return head;
            }
            return Json(GiteeReleases(prerelease: false, withSize: false));
        });

        var client = new UpdateReleaseClient(http);
        var release = await client.FetchLatestAsync(UpdateChannel.Fork, allowPrerelease: false, UpdateReleaseClient.Source.Auto, default);

        Assert.Equal("2.1.2", release.Version);
        // GitHub first, then the mirror's list, then its address for the size.
        Assert.Equal(GiteeList, calls[1]);
        Assert.Contains(calls, url => url.Contains("TokenTracker-Setup.exe"));
    }

    [Fact]
    public void UpdateSettingsResolveDefaultsAndRejectUnknownValues()
    {
        Assert.True(UpdateSettings.ResolveEnabled(null));
        Assert.Equal(6, UpdateSettings.ResolveInterval(null));
        Assert.Equal("stable", UpdateSettings.ResolveTrack(null));
        Assert.Equal("auto", UpdateSettings.ResolveSource(null));

        var custom = new JsonObject
        {
            [UpdateSettings.EnabledKey] = false,
            [UpdateSettings.IntervalKey] = 0,
            [UpdateSettings.TrackKey] = "beta",
            [UpdateSettings.SourceKey] = "gitee",
        };
        Assert.False(UpdateSettings.ResolveEnabled(custom));
        Assert.Equal(0, UpdateSettings.ResolveInterval(custom));
        Assert.Equal("beta", UpdateSettings.ResolveTrack(custom));
        Assert.Equal("gitee", UpdateSettings.ResolveSource(custom));

        var invalid = new JsonObject
        {
            [UpdateSettings.IntervalKey] = 999,
            [UpdateSettings.TrackKey] = "nightly",
            [UpdateSettings.SourceKey] = "ftp",
        };
        Assert.Equal(6, UpdateSettings.ResolveInterval(invalid));
        Assert.Equal("stable", UpdateSettings.ResolveTrack(invalid));
        Assert.Equal("auto", UpdateSettings.ResolveSource(invalid));
    }

    // A release list as each host sends it. Gitee omits the size.
    private static string GiteeReleases(bool prerelease, bool withSize)
    {
        var size = withSize ? ",\"size\":86938397" : "";
        return $$"""
        [{
          "id": 1424038,
          "tag_name": "v2.1.2",
          "name": "v2.1.2",
          "prerelease": {{(prerelease ? "true" : "false")}},
          "draft": false,
          "assets": [
            { "name": "TokenTracker-Setup.exe", "browser_download_url": "{{SetupUrl}}"{{size}} },
            { "name": "SHA256SUMS", "browser_download_url": "https://gitee.com/lcean/TokenTracker/releases/download/v2.1.2/SHA256SUMS" }
          ]
        }]
        """;
    }

    private static string GitHubReleases(bool prerelease)
    {
        const string asset = "https://github.com/LceAn/TokenTracker/releases/download/";
        return $$"""
        [{
          "tag_name": "v2.2.0",
          "prerelease": {{(prerelease ? "true" : "false")}},
          "draft": false,
          "assets": [
            { "name": "TokenTracker-Setup.exe", "size": 900, "browser_download_url": "{{asset}}v2.2.0/TokenTracker-Setup.exe" }
          ]
        },{
          "tag_name": "v2.1.5",
          "prerelease": false,
          "draft": false,
          "assets": [
            { "name": "TokenTracker-Setup.exe", "size": 900, "browser_download_url": "{{asset}}v2.1.5/TokenTracker-Setup.exe" }
          ]
        }]
        """;
    }

    private static HttpResponseMessage Json(string body) => new(HttpStatusCode.OK)
    {
        Content = new StringContent(body, Encoding.UTF8, "application/json"),
    };

    private static HttpClient Http(Func<HttpRequestMessage, HttpResponseMessage> respond)
        => new(new Handler((request, _) => Task.FromResult(respond(request))));

    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => respond(request, cancellationToken);
    }
}
