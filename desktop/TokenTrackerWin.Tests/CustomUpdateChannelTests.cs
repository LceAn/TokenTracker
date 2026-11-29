using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Nodes;
using TokenTrackerWin;
using Xunit;

namespace TokenTrackerWin.Tests;

/// <summary>
/// The custom update channel: a GitHub repository the user named. Nobody has
/// vouched for what it ships, so its name is read strictly, only a higher
/// number is offered, and every address its release yields is checked.
/// </summary>
public sealed class CustomUpdateChannelTests
{
    private const string Repo = "someone/TokenTracker-Build";
    private const string Downloads = "https://github.com/someone/TokenTracker-Build/releases/download/v2.1.0/";
    private const string Setup = Downloads + "TokenTracker-Setup.exe";
    private const string Checksums = Downloads + "SHA256SUMS";
    private static readonly UpdateChannel Custom = UpdateChannel.Custom(Repo);
    private static readonly InstalledRelease ForkBuild = new(UpdateChannel.Fork, "2.0.0", null);
    private static readonly InstalledRelease LegacyForkBuild = new(UpdateChannel.Fork, "1.5.29", 1);

    // ── the repository name ───────────────────────────────────────────

    [Theory]
    [InlineData("someone/TokenTracker-Build", "someone/TokenTracker-Build")]
    [InlineData("  Someone/tokentracker-build  ", "Someone/tokentracker-build")]   // the typed case is kept: GitHub answers to either
    [InlineData("someone/TokenTracker-Build/", "someone/TokenTracker-Build")]
    [InlineData("github.com/someone/TokenTracker-Build", "someone/TokenTracker-Build")]
    [InlineData("https://github.com/someone/TokenTracker-Build", "someone/TokenTracker-Build")]
    [InlineData("http://github.com/someone/TokenTracker-Build/", "someone/TokenTracker-Build")]
    [InlineData("https://GitHub.com/someone/TokenTracker-Build.git", "someone/TokenTracker-Build")]
    [InlineData("a-b/c.d_e-f", "a-b/c.d_e-f")]
    public void ARepositoryIsReadFromItsNameOrItsGitHubAddress(string input, string expected)
    {
        Assert.True(UpdateChannel.TryNormalizeCustomRepo(input, out var ownerRepo));
        Assert.Equal(expected, ownerRepo);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("someone")]                                    // no repository
    [InlineData("someone/")]
    [InlineData("/TokenTracker-Build")]
    [InlineData("someone/TokenTracker-Build/extra")]
    [InlineData("someone/TokenTracker-Build/releases")]
    [InlineData("https://github.com/someone/TokenTracker-Build/releases/latest")]
    [InlineData("gitlab.com/someone/TokenTracker-Build")]
    [InlineData("https://gitlab.com/someone/TokenTracker-Build")]
    [InlineData("ftp://github.com/someone/TokenTracker-Build")]
    [InlineData("www.github.com/someone/TokenTracker-Build")]
    [InlineData("-someone/Repo")]                              // an account name cannot start with a hyphen
    [InlineData("someone-/Repo")]
    [InlineData("someone/Repo-Extra-That-Goes-On-For-Far-More-Than-One-Hundred-Characters-In-Its-Name-And-Then-Some-More-And-Still-More")]
    [InlineData("xiufengsun/TokenTracker")]                    // a channel of its own, picked from the list
    [InlineData("LceAn/TokenTracker")]
    [InlineData("https://github.com/lcean/tokentracker")]
    public void AnythingElseIsNotARepositoryThisBuildWillFollow(string? input)
    {
        Assert.False(UpdateChannel.TryNormalizeCustomRepo(input, out _));
    }

    // ── the persisted choice ──────────────────────────────────────────

    [Theory]
    [InlineData("custom", "someone/TokenTracker-Build", true, "someone/TokenTracker-Build")]
    [InlineData("custom", "https://github.com/someone/TokenTracker-Build", true, "someone/TokenTracker-Build")]
    [InlineData("custom", null, false, "xiufengsun/TokenTracker")]
    [InlineData("custom", "", false, "xiufengsun/TokenTracker")]
    [InlineData("custom", "not a repository", false, "xiufengsun/TokenTracker")]
    [InlineData("custom", "LceAn/TokenTracker", false, "xiufengsun/TokenTracker")]
    [InlineData("fork", "someone/TokenTracker-Build", false, "LceAn/TokenTracker")]
    [InlineData("fork", null, false, "LceAn/TokenTracker")]
    [InlineData("official", "nonsense", false, "xiufengsun/TokenTracker")]
    [InlineData("Custom", "someone/TokenTracker-Build", false, "xiufengsun/TokenTracker")]
    public void APersistedCustomChannelResolvesOnlyWithItsRepository(string? id, string? repo, bool isCustom, string ownerRepo)
    {
        var resolved = UpdateChannel.TryFromId(id, repo, out var channel);

        // "fork" and "official" resolve whatever is stored beside them; "custom" needs its repository.
        Assert.Equal(id is "fork" or "official" || isCustom, resolved);
        Assert.Equal(isCustom, channel.IsCustom);
        Assert.Equal(ownerRepo, channel.OwnerRepo);
    }

    [Fact]
    public void AStoredCustomChannelIsFollowedOnlyWithAUsableRepository()
    {
        var stored = JsonNode.Parse(
            $"{{\"{UpdateChannelPolicy.ChannelKey}\":\"custom\",\"{UpdateChannelPolicy.CustomRepoKey}\":\"{Repo}\"}}")!.AsObject();
        var chosen = UpdateChannelPolicy.ResolveSelected(stored, UpdateChannel.Fork);

        Assert.True(chosen.IsCustom);
        Assert.Equal(Repo, chosen.OwnerRepo);
        Assert.Equal("https://api.github.com/repos/someone/TokenTracker-Build/releases/latest", chosen.ApiUrl);
        Assert.Equal("https://github.com/someone/TokenTracker-Build/releases/download/", chosen.DownloadBase);

        // Without a usable repository the choice falls back to this build's own
        // channel, as a damaged entry does, rather than to a guess.
        foreach (var damaged in new[]
                 {
                     $"{{\"{UpdateChannelPolicy.ChannelKey}\":\"custom\"}}",
                     $"{{\"{UpdateChannelPolicy.ChannelKey}\":\"custom\",\"{UpdateChannelPolicy.CustomRepoKey}\":\"not a repo\"}}",
                     $"{{\"{UpdateChannelPolicy.ChannelKey}\":\"custom\",\"{UpdateChannelPolicy.CustomRepoKey}\":true}}",
                     $"{{\"{UpdateChannelPolicy.CustomRepoKey}\":\"{Repo}\"}}",
                 })
        {
            var settings = JsonNode.Parse(damaged)?.AsObject();
            Assert.Equal(UpdateChannel.Fork, UpdateChannelPolicy.ResolveSelected(settings, UpdateChannel.Fork));
            Assert.Equal(UpdateChannel.Official, UpdateChannelPolicy.ResolveSelected(settings, UpdateChannel.Official));
        }

        // Another choice leaves the stored repository alone: it is what the
        // user typed, kept for when they come back to the custom channel.
        var official = JsonNode.Parse(
            $"{{\"{UpdateChannelPolicy.ChannelKey}\":\"official\",\"{UpdateChannelPolicy.CustomRepoKey}\":\"{Repo}\"}}")!.AsObject();
        Assert.Equal(UpdateChannel.Official, UpdateChannelPolicy.ResolveSelected(official, UpdateChannel.Fork));
    }

    // ── what is offered ───────────────────────────────────────────────

    [Theory]
    [InlineData("2.0.1", true)]
    [InlineData("3.0.0", true)]
    [InlineData("2.0.0", false)]       // this very number
    [InlineData("1.5.34", false)]      // a lower one, whatever it means to its own project
    public void ACustomRepositoryIsOfferedOnlyWhenItsNumberIsHigher(string version, bool expected)
    {
        Assert.Equal(expected, UpdateDecision.IsUpdate(ForkBuild, Custom, version, null));
    }

    [Fact]
    public void TheOtherChannelsKeepOfferingWhateverTheyPublish()
    {
        // The rule is the custom channel's alone: the two channels of this
        // project number independently, and following one is the user's word
        // that its next release replaces this build.
        Assert.True(UpdateDecision.IsUpdate(ForkBuild, UpdateChannel.Official, "1.5.27", null));
        Assert.False(UpdateDecision.IsUpdate(ForkBuild, Custom, "1.5.27", null));
    }

    [Theory]
    [InlineData("1.5.30", true)]       // the upstream part is what a legacy build is compared by
    [InlineData("2.0.0", true)]
    [InlineData("1.5.29", false)]
    public void ALegacyForkBuildIsComparedByItsUpstreamPart(string version, bool expected)
    {
        Assert.Equal(expected, UpdateDecision.IsUpdate(LegacyForkBuild, Custom, version, null));
    }

    // ── release lookup ────────────────────────────────────────────────

    [Fact]
    public async Task ACustomReleaseIsReadFromItsRepositoryWithBothAssetsPinnedToItsTag()
    {
        var calls = new List<string>();
        using var http = Http(request =>
        {
            calls.Add(request.RequestUri!.AbsoluteUri);
            return ApiRelease("v2.1.0", Setup, Checksums);
        });
        var release = await new UpdateReleaseClient(http).FetchLatestAsync(Custom, CancellationToken.None);

        Assert.Equal([Custom.ApiUrl], calls);
        Assert.Equal(Custom, release.Channel);
        Assert.Null(release.ForkRevision);
        Assert.Equal("2.1.0", release.Version);
        Assert.Equal(Setup, release.SetupUrl);
        Assert.Equal(Checksums, release.ChecksumsUrl);
    }

    [Fact]
    public async Task AssetAddressesMayDifferFromTheTypedRepositoryInCaseOnly()
    {
        // GitHub spells the repository in its owner's case.
        using var http = Http(_ => ApiRelease("v2.1.0",
            "https://github.com/Someone/TokenTracker-build/releases/download/v2.1.0/TokenTracker-Setup.exe",
            "https://github.com/Someone/TokenTracker-build/releases/download/v2.1.0/SHA256SUMS"));

        var release = await new UpdateReleaseClient(http).FetchLatestAsync(UpdateChannel.Custom("someone/tokentracker-build"), CancellationToken.None);

        Assert.Equal("2.1.0", release.Version);
    }

    [Theory]
    [InlineData("https://github.com/someone-else/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData("https://github.com/someone/TokenTracker-Build/releases/download/v2.0.9/TokenTracker-Setup.exe", Checksums)]   // another tag's installer
    [InlineData("https://github.com/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Other.exe", Checksums)]
    [InlineData("http://github.com/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData("https://github.com:444/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData("https://github.com.evil.example/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData("https://evil.example/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData("https://user@github.com/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData(Setup + "?download=1", Checksums)]
    [InlineData(Setup + "#x", Checksums)]
    [InlineData("/someone/TokenTracker-Build/releases/download/v2.1.0/TokenTracker-Setup.exe", Checksums)]
    [InlineData(Setup, "https://github.com/someone-else/TokenTracker-Build/releases/download/v2.1.0/SHA256SUMS")]
    [InlineData(Setup, "https://github.com/someone/TokenTracker-Build/releases/download/v2.1.0/SHA256SUMS.txt")]
    [InlineData(Setup, null)]
    public async Task AReleaseWhoseAssetsAreNotThisRepositorysOwnIsRefused(string? setupUrl, string? checksumsUrl)
    {
        using var http = Http(_ => ApiRelease("v2.1.0", setupUrl, checksumsUrl));
        var resolver = new UpdateReleaseClient(http);

        await Assert.ThrowsAsync<InvalidDataException>(() => resolver.FetchLatestAsync(Custom, CancellationToken.None));
    }

    [Theory]
    [InlineData("v2.1")]
    [InlineData("v2.1.0.0")]
    [InlineData("v2.1.0-rc.1")]
    [InlineData("v2.1.0-fork.1")]     // the fork's old numbering is the fork's alone
    [InlineData("nightly")]
    public async Task OnlyAStableThreePartTagIsRead(string tag)
    {
        using var http = Http(_ => ApiRelease(tag, Setup, Checksums));
        var resolver = new UpdateReleaseClient(http);

        await Assert.ThrowsAsync<InvalidDataException>(() => resolver.FetchLatestAsync(Custom, CancellationToken.None));
    }

    [Fact]
    public async Task TheBuiltInChannelsKeepTheirOwnRulesForAssetAddresses()
    {
        // Their addresses come from GitHub's API for repositories this project
        // owns, so a non-GitHub one in a test fixture is read as before.
        const string wherever = "https://assets.example.test/v2.0.1/";
        using var http = Http(_ => ApiRelease("v2.0.1", wherever + "TokenTracker-Setup.exe", null));
        var release = await new UpdateReleaseClient(http).FetchLatestAsync(UpdateChannel.Fork, CancellationToken.None);

        Assert.Equal("2.0.1", release.Version);
        Assert.Null(release.ChecksumsUrl);
    }

    [Fact]
    public async Task WithoutTheApiTheReleasePageIsFollowedOnlyIntoItsOwnRepository()
    {
        var calls = new List<(HttpMethod Method, string Url)>();
        using var http = Http(request =>
        {
            calls.Add((request.Method, request.RequestUri!.AbsoluteUri));
            return request.RequestUri.AbsoluteUri == Custom.ApiUrl
                ? RateLimited()
                : PageResponse(request, "https://github.com/someone/TokenTracker-Build/releases/tag/v2.1.0");
        });
        var resolver = new UpdateReleaseClient(http);

        var release = await resolver.FetchLatestAsync(Custom, CancellationToken.None);

        Assert.True(resolver.UsedFallback);
        Assert.Equal("2.1.0", release.Version);
        Assert.Equal(Setup, release.SetupUrl);
        Assert.Equal(Checksums, release.ChecksumsUrl);
        Assert.Equal(new[]
        {
            (HttpMethod.Get, Custom.ApiUrl),
            (HttpMethod.Head, Custom.ReleasePageUrl),
            (HttpMethod.Head, Setup),
            (HttpMethod.Get, Checksums),
        }, calls);
    }

    [Theory]
    [InlineData("https://github.com/someone-else/TokenTracker-Build/releases/tag/v2.1.0")]
    [InlineData("https://github.com/someone/TokenTracker-Build/releases/tag/v2.1.0-fork.1")]
    [InlineData("https://github.com/someone/TokenTracker-Build/releases")]
    public async Task AReleasePageLeadingElsewhereIsRefused(string redirect)
    {
        using var http = Http(request => request.RequestUri!.AbsoluteUri == Custom.ApiUrl
            ? RateLimited()
            : PageRedirect(redirect));
        var resolver = new UpdateReleaseClient(http);

        await Assert.ThrowsAsync<InvalidDataException>(() => resolver.FetchLatestAsync(Custom, CancellationToken.None));
    }

    // ── the checker ───────────────────────────────────────────────────

    [Fact]
    public async Task FollowingACustomRepositoryLeavesItsReleaseToTheUser()
    {
        using var http = Http(_ => ApiRelease("v2.1.0", Setup, Checksums));
        var checker = new UpdateChecker(http, _ => Custom, ForkBuild);

        Assert.Equal(Custom, checker.Channel);
        Assert.True(checker.CanChooseChannel);
        Assert.Equal(Custom.ReleasePageUrl, checker.ReleasePageUrl);
        Assert.Equal(UpdateChecker.CheckOutcome.UpdateAvailable, await checker.CheckAsync(silent: false));

        Assert.Equal("2.1.0", checker.LatestVersion);
        // It replaces this build with another project's, so it waits in the tray.
        Assert.True(checker.PreparedReleaseCrossesChannels);
        Assert.True(checker.PendingReleaseCrossesChannels);
        Assert.True(checker.PendingChannel?.IsCustom);
        Assert.Equal(Repo, checker.PendingChannel!.OwnerRepo);

        Assert.True(checker.Reset());
        Assert.False(checker.PreparedReleaseCrossesChannels);
        Assert.Null(checker.PendingChannel);
    }

    [Theory]
    [InlineData("v2.1.0", true)]
    [InlineData("v2.0.0", false)]
    [InlineData("v1.5.34", false)]
    public async Task TheCheckerOffersACustomReleaseOnlyWhenItsNumberIsHigher(string tag, bool expectedUpdate)
    {
        // Assets of that very tag: the address carries the tag it belongs to.
        var downloads = $"https://github.com/someone/TokenTracker-Build/releases/download/{tag}/";
        using var http = Http(_ => ApiRelease(tag, downloads + "TokenTracker-Setup.exe", downloads + "SHA256SUMS"));
        var checker = new UpdateChecker(http, _ => Custom, ForkBuild);

        var outcome = await checker.CheckAsync(silent: false);

        Assert.Equal(expectedUpdate ? UpdateChecker.CheckOutcome.UpdateAvailable : UpdateChecker.CheckOutcome.UpToDate, outcome);
        Assert.Equal(expectedUpdate, checker.PendingReleaseCrossesChannels);
    }

    // ── helpers ────────────────────────────────────────────────────────

    private static HttpResponseMessage ApiRelease(string tag, string? setupUrl, string? checksumsUrl)
    {
        var assets = new List<object>();
        if (setupUrl is not null)
            assets.Add(new { name = "TokenTracker-Setup.exe", browser_download_url = setupUrl, size = 900 });
        if (checksumsUrl is not null)
            assets.Add(new { name = "SHA256SUMS", browser_download_url = checksumsUrl, size = 90 });
        return new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(JsonSerializer.Serialize(new { tag_name = tag, assets })),
        };
    }

    private static HttpResponseMessage RateLimited()
        => new(HttpStatusCode.Forbidden) { Content = new StringContent("API rate limit exceeded") };

    private static HttpResponseMessage PageRedirect(string redirect)
        => new(HttpStatusCode.OK) { RequestMessage = new HttpRequestMessage(HttpMethod.Head, redirect) };

    private static HttpResponseMessage PageResponse(HttpRequestMessage request, string tagPage)
    {
        var url = request.RequestUri!.AbsoluteUri;
        if (url == Custom.ReleasePageUrl) return PageRedirect(tagPage);
        if (url == Setup)
        {
            var response = new HttpResponseMessage(HttpStatusCode.OK);
            response.Content.Headers.ContentLength = 900;
            return response;
        }
        if (url == Checksums)
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(new string('a', 64) + "  TokenTracker-Setup.exe\n") };
        throw new InvalidOperationException("Unexpected test request: " + request.RequestUri.AbsoluteUri);
    }

    private static HttpClient Http(Func<HttpRequestMessage, HttpResponseMessage> respond)
        => new(new Handler((request, _) => Task.FromResult(respond(request))));

    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => respond(request, cancellationToken);
    }
}
