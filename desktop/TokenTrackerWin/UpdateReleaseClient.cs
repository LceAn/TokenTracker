using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;

namespace TokenTrackerWin;

/// <summary>
/// Resolves a release without downloading or executing an installer. A throttled
/// REST API falls back to the release redirect, with both assets pinned to that
/// tag. Kept UI-free so the HTTP flow can be tested without an app install.
/// Releases are looked up per <see cref="UpdateChannel"/>; the channel-less
/// entry point keeps resolving the official repository.
/// </summary>
internal sealed class UpdateReleaseClient(HttpClient http, Func<DateTimeOffset>? utcNow = null)
{
    internal const string ReleasePageUrl = "https://github.com/xiufengsun/TokenTracker/releases/latest";
    internal const string SetupAssetName = "TokenTracker-Setup.exe";
    private readonly Func<DateTimeOffset> _utcNow = utcNow ?? (() => DateTimeOffset.UtcNow);
    // One cooldown for both channels: the unauthenticated API limit is per client IP.
    private DateTimeOffset? _apiNotBefore;

    /// <param name="Version">Version to show the user: "1.5.28", "2.0.0", or "1.5.29-fork.1" for a legacy fork release.</param>
    /// <param name="Channel">The channel the release was found in.</param>
    /// <param name="BaseVersion">Version compared against the installed one: the release's version without a legacy fork suffix.</param>
    /// <param name="ForkRevision">Legacy fork revision, when the release carries one.</param>
    internal readonly record struct ReleaseInfo(
        string Version, string SetupUrl, long SetupSize, string? ChecksumsUrl,
        UpdateChannel Channel, string BaseVersion, int? ForkRevision);

    public DateTimeOffset? ApiRetryAt { get; private set; }
    public bool UsedFallback { get; private set; }

    /// <summary>Latest official release.</summary>
    public Task<ReleaseInfo> FetchLatestAsync(CancellationToken cancellationToken = default)
        => FetchLatestAsync(UpdateChannel.Official, cancellationToken);

    /// <summary>Latest release of <paramref name="channel"/>.</summary>
    public async Task<ReleaseInfo> FetchLatestAsync(UpdateChannel channel, CancellationToken cancellationToken)
    {
        UsedFallback = false;
        if (_apiNotBefore is not { } retryAt || retryAt <= _utcNow())
        {
            ApiRetryAt = null;
            using var request = new HttpRequestMessage(HttpMethod.Get, channel.ApiUrl);
            request.Headers.Accept.ParseAdd("application/vnd.github+json");
            using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            Diag.Log("update", $"github api status {(int)response.StatusCode}");
            if (response.IsSuccessStatusCode)
                return await ReadApiReleaseAsync(response, channel, cancellationToken);

            if (response.StatusCode is not (HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests))
                response.EnsureSuccessStatusCode();

            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            var exhausted = Header(response, "x-ratelimit-remaining") == "0";
            if (response.StatusCode != HttpStatusCode.TooManyRequests && !exhausted
                && response.Headers.RetryAfter is null
                && !body.Contains("rate limit", StringComparison.OrdinalIgnoreCase))
                response.EnsureSuccessStatusCode();

            ApiRetryAt = ResolveRetryAt(response, exhausted);
            _apiNotBefore = ApiRetryAt ?? _utcNow().AddMinutes(1);
            Diag.Log("update", $"github api rate limited; retry_at={_apiNotBefore:O}");
        }

        UsedFallback = true;
        Diag.Log("update", $"checking {channel.Id} release page (api cooldown)");
        return await ReadReleasePageAsync(channel, cancellationToken);
    }

    private async Task<ReleaseInfo> ReadApiReleaseAsync(
        HttpResponseMessage response, UpdateChannel channel, CancellationToken cancellationToken)
    {
        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        return await WithSizeAsync(ParseRelease(doc.RootElement, channel), cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// The download needs an expected size to resume and to verify. GitHub
    /// sends one with each asset; Gitee does not, so the address is asked for
    /// its Content-Length before anything is downloaded.
    /// </summary>
    private async Task<ReleaseInfo> WithSizeAsync(ReleaseInfo release, CancellationToken cancellationToken)
    {
        if (release.SetupSize > 0) return release;
        using var request = new HttpRequestMessage(HttpMethod.Head, release.SetupUrl);
        using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        response.EnsureSuccessStatusCode();
        var length = response.Content.Headers.ContentLength ?? 0;
        if (length <= 0)
            throw new InvalidDataException("The release's installer did not say how large it is.");
        Diag.Log("update", $"installer size from its address: {length}");
        return release with { SetupSize = length };
    }

    /// <summary>One release object, as GitHub and Gitee both spell it.</summary>
    private static ReleaseInfo ParseRelease(JsonElement root, UpdateChannel channel)
    {
        var tag = root.TryGetProperty("tag_name", out var t) ? t.GetString() ?? "" : "";
        var (baseVersion, forkRevision) = ParseTag(tag, channel);
        string? setupUrl = null;
        long setupSize = 0;
        string? checksumsUrl = null;
        if (root.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
        {
            foreach (var asset in assets.EnumerateArray())
            {
                var name = asset.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "";
                if (!asset.TryGetProperty("browser_download_url", out var u)) continue;
                if (name.Equals(SetupAssetName, StringComparison.OrdinalIgnoreCase))
                {
                    setupUrl = u.GetString();
                    setupSize = asset.TryGetProperty("size", out var s) && s.TryGetInt64(out var size) ? size : 0;
                }
                else if (name.Equals(UpdateIntegrity.ChecksumsAssetName, StringComparison.OrdinalIgnoreCase))
                    checksumsUrl = u.GetString();
            }
        }

        if (string.IsNullOrWhiteSpace(setupUrl))
            throw new InvalidDataException("The release has no usable Windows installer asset.");
        if (channel.IsCustom)
        {
            // The built-in channels are this project's own repositories, and
            // their asset addresses come from GitHub's API. A custom channel is
            // whatever the user typed, so each address its release yields is
            // checked against that repository, and it must carry checksums:
            // nothing from it is ever installed unverified.
            RequireOwnedDownloadUrl(channel, tag, setupUrl, SetupAssetName);
            RequireOwnedDownloadUrl(channel, tag, checksumsUrl, UpdateIntegrity.ChecksumsAssetName);
        }
        return Release(channel, baseVersion, forkRevision, setupUrl, setupSize, checksumsUrl);
    }

    /// <summary>Where a check reads releases from. Auto is GitHub, with the mirror as its fallback.</summary>
    public enum Source { Auto, GitHub, Gitee }

    /// <summary>
    /// The newest release of <paramref name="channel"/> under the reader's
    /// choices: a pre-release counts only when <paramref name="allowPrerelease"/>
    /// (the beta track), and the Gitee mirror is read instead of GitHub when it
    /// is the chosen source.
    /// </summary>
    public async Task<ReleaseInfo> FetchLatestAsync(
        UpdateChannel channel, bool allowPrerelease, Source source, CancellationToken cancellationToken)
    {
        async Task<ReleaseInfo> FromGitee() => await FetchFromListAsync(
            channel,
            $"https://gitee.com/api/v5/repos/{channel.OwnerRepo}/releases?per_page=10",
            allowPrerelease,
            cancellationToken).ConfigureAwait(false);

        if (source == Source.Gitee) return await FromGitee();

        try
        {
            // /releases/latest never carries a pre-release, so the beta track
            // reads the list and takes the newest entry that fits.
            if (allowPrerelease)
            {
                return await FetchFromListAsync(
                    channel,
                    $"https://api.github.com/repos/{channel.OwnerRepo}/releases?per_page=10",
                    true,
                    cancellationToken).ConfigureAwait(false);
            }
            return await FetchLatestAsync(channel, cancellationToken).ConfigureAwait(false);
        }
        catch (Exception) when (source == Source.Auto && !cancellationToken.IsCancellationRequested)
        {
            // Auto means "whichever answers": the mirror is asked when GitHub
            // could not be, and its own failure is reported if that fails too.
            Diag.Log("update", "github could not answer; asking the gitee mirror");
            return await FromGitee();
        }
    }

    private async Task<ReleaseInfo> FetchFromListAsync(
        UpdateChannel channel, string url, bool allowPrerelease, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Accept.ParseAdd("application/json");
        using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        Diag.Log("update", $"{new Uri(url).Host} releases status {(int)response.StatusCode}");
        response.EnsureSuccessStatusCode();

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        if (doc.RootElement.ValueKind != JsonValueKind.Array)
            throw new InvalidDataException("The release list is not a list.");

        foreach (var release in doc.RootElement.EnumerateArray())
        {
            if (release.TryGetProperty("draft", out var draft) && draft.ValueKind == JsonValueKind.True) continue;
            var prerelease = release.TryGetProperty("prerelease", out var pre) && pre.ValueKind == JsonValueKind.True;
            if (prerelease && !allowPrerelease) continue;
            UsedFallback = false;
            return await WithSizeAsync(ParseRelease(release, channel), cancellationToken).ConfigureAwait(false);
        }
        throw new InvalidDataException("No release to install was found.");
    }

    /// <summary>
    /// A release asset's address must be the given file of the given tag under
    /// the channel's own releases on github.com, over https, with nothing else
    /// on the URL. Compared without case: GitHub spells the repository in the
    /// owner's case, which may differ from the user's.
    /// </summary>
    internal static void RequireOwnedDownloadUrl(UpdateChannel channel, string tag, string? url, string assetName)
    {
        // The path GitHub serves the asset from, under this repository, this tag.
        var expectedPath = new Uri(channel.DownloadBase).AbsolutePath + tag + "/" + assetName;
        if (url is null
            || !Uri.TryCreate(url, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort
            || !uri.Host.Equals("github.com", StringComparison.OrdinalIgnoreCase)
            || uri.UserInfo.Length != 0 || uri.Query.Length != 0 || uri.Fragment.Length != 0
            || !uri.AbsolutePath.Equals(expectedPath, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException($"The release's {assetName} is not a download from this repository.");
    }

    private async Task<ReleaseInfo> ReadReleasePageAsync(UpdateChannel channel, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Head, channel.ReleasePageUrl);
        request.Headers.Accept.ParseAdd("text/html");
        using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        Diag.Log("update", $"release page status {(int)response.StatusCode}");
        response.EnsureSuccessStatusCode();
        var uri = response.RequestMessage?.RequestUri;
        if (uri is null || uri.Scheme != Uri.UriSchemeHttps
            || !uri.Host.Equals("github.com", StringComparison.OrdinalIgnoreCase) || !uri.IsDefaultPort
            || uri.UserInfo.Length != 0 || uri.Query.Length != 0 || uri.Fragment.Length != 0
            || !uri.AbsolutePath.StartsWith(channel.TagPath, StringComparison.Ordinal))
            throw new InvalidDataException("The release page did not resolve to a release tag of this update channel.");

        var tag = uri.AbsolutePath[channel.TagPath.Length..];
        var (baseVersion, forkRevision) = ParseTag(tag, channel);
        var setupUrl = channel.DownloadBase + tag + "/" + SetupAssetName;
        var checksumsUrl = channel.DownloadBase + tag + "/" + UpdateIntegrity.ChecksumsAssetName;
        using var setupRequest = new HttpRequestMessage(HttpMethod.Head, setupUrl);
        using var setupResponse = await http.SendAsync(setupRequest, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        Diag.Log("update", $"release installer metadata status {(int)setupResponse.StatusCode}");
        setupResponse.EnsureSuccessStatusCode();
        var setupSize = setupResponse.Content.Headers.ContentLength ?? 0;
        if (setupSize <= 0)
            throw new InvalidDataException("The release installer size is unavailable.");

        using var checksumsResponse = await http.GetAsync(checksumsUrl, cancellationToken);
        Diag.Log("update", $"release checksums status {(int)checksumsResponse.StatusCode}");
        checksumsResponse.EnsureSuccessStatusCode();
        var checksums = await checksumsResponse.Content.ReadAsStringAsync(cancellationToken);
        if (UpdateIntegrity.FindDigest(checksums, SetupAssetName) is null)
            throw new InvalidDataException("The release has no usable Windows installer checksum.");

        Diag.Log("update", $"{channel.Id} release page resolved version={Display(baseVersion, forkRevision)}");
        return Release(channel, baseVersion, forkRevision, setupUrl, setupSize, checksumsUrl);
    }

    private static ReleaseInfo Release(
        UpdateChannel channel, string baseVersion, int? forkRevision, string setupUrl, long setupSize, string? checksumsUrl)
        => new(Display(baseVersion, forkRevision), setupUrl, setupSize, checksumsUrl, channel, baseVersion, forkRevision);

    private static string Display(string baseVersion, int? forkRevision)
        => forkRevision is { } revision ? $"{baseVersion}-fork.{revision}" : baseVersion;

    private DateTimeOffset? ResolveRetryAt(HttpResponseMessage response, bool exhausted)
    {
        var now = _utcNow();
        DateTimeOffset? retryAt = response.Headers.RetryAfter?.Date;
        if (response.Headers.RetryAfter?.Delta is { } delta)
            retryAt = now + delta;
        if (exhausted && long.TryParse(Header(response, "x-ratelimit-reset"), NumberStyles.None,
                CultureInfo.InvariantCulture, out var epoch)
            && epoch is >= 0 and <= 253402300799)
        {
            var resetAt = DateTimeOffset.FromUnixTimeSeconds(epoch);
            if (retryAt is null || resetAt > retryAt) retryAt = resetAt;
        }
        return retryAt is { } candidate && candidate > now ? candidate : null;
    }

    private static string? Header(HttpResponseMessage response, string name)
        => response.Headers.TryGetValues(name, out var values) ? values.FirstOrDefault() : null;

    /// <summary>
    /// Official releases are tagged <c>vX.Y.Z</c>. The fork numbers its releases
    /// the same way, starting at <c>v2.0.0</c>. Its single earlier release was
    /// tagged with the upstream version plus a <c>-fork.N</c> suffix, which is
    /// still accepted so the fallback keeps working for it.
    /// </summary>
    private static (string BaseVersion, int? ForkRevision) ParseTag(string tag, UpdateChannel channel)
    {
        var version = tag.StartsWith('v') ? tag[1..] : tag;
        int? forkRevision = null;
        if (channel == UpdateChannel.Fork)
        {
            const string suffix = "-fork.";
            var at = version.LastIndexOf(suffix, StringComparison.Ordinal);
            if (at >= 0)
            {
                var digits = version[(at + suffix.Length)..];
                if (digits.Length is 0 or > 9 || digits[0] == '0' || !digits.All(char.IsAsciiDigit))
                    throw new InvalidDataException("The release tag is not a stable fork version.");
                forkRevision = int.Parse(digits, CultureInfo.InvariantCulture);
                version = version[..at];
            }
        }
        if (!Version.TryParse(version, out var parsed) || parsed.Build < 0 || parsed.Revision >= 0)
            throw new InvalidDataException("The release tag is not a stable three-part version.");
        return (version, forkRevision);
    }
}
