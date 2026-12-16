using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Reflection;

namespace TokenTrackerWin;

/// <summary>
/// Windows counterpart of <c>TokenTrackerBar/Services/UpdateChecker.swift</c>.
///
/// Checks the GitHub "latest release" for a newer version and downloads the
/// <c>TokenTracker-Setup.exe</c> asset. The reader decides when it is
/// installed: the package is fetched and verified in the background, the
/// dashboard's What's new page offers "Restart to update", and the next
/// launch installs a package an earlier run left ready. A silent Inno install
/// does not relaunch the app (its <c>[Run]</c> postinstall is
/// <c>skipifsilent</c>), so we drive the close → install → relaunch sequence
/// ourselves: a small detached <c>cmd /c</c> runs the installer and then
/// restarts this exe once the upgrade finishes (see <see cref="InstallAsync"/>).
///
/// This type does NO UI — it only manages state and raises <see cref="Changed"/>;
/// the tray context owns every dialog/balloon (mirrors how <see cref="UsagePoller"/>
/// stays UI-free). The HTTP client here, unlike the loopback ones in
/// <see cref="ServerManager"/>/<see cref="UsagePoller"/>, MUST honour the system /
/// env proxy: it talks to github.com (external), which CN proxy users can only
/// reach through their proxy — so it uses a default handler (UseProxy stays true).
/// </summary>
internal sealed class UpdateChecker
{
    public enum UpdateState { Idle, Checking, UpdateAvailable, Downloading, ReadyToInstall, Installing }
    public enum CheckOutcome { UpToDate, UpdateAvailable, Failed, Skipped }

    // The release uploads a stable, version-less "TokenTracker-Setup.exe"
    // (release-windows.yml renames the versioned Inno output before upload), and
    // the publish job lists that exact name in SHA256SUMS.
    private const string SetupAssetName = UpdateReleaseClient.SetupAssetName;

    /// <summary>
    /// Passed on the relaunch command line after a user-confirmed Windows update
    /// finishes installing so the new process opens the dashboard (even when
    /// Silent Start is enabled) and shows what changed in the update.
    /// Distinct from <c>--startup</c>, which remains dedicated to quiet boot-time starts.
    /// </summary>
    internal const string PostUpdateArgument = "--updated";

    // External host (github.com): keep the DEFAULT proxy behaviour so CN proxy/VPN
    // users can reach it. The long timeout covers the installer download; the quick
    // API check wraps its own short cancellation token instead.
    private static readonly HttpClient Http = CreateClient();

    private static HttpClient CreateClient()
    {
        var client = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("TokenTracker-Windows-Updater");
        return client;
    }

    /// <summary>Raised (off the UI thread) whenever <see cref="State"/> or <see cref="ProgressPercent"/> changes.</summary>
    public event Action? Changed;

    /// <summary>Raised once the installer has been spawned; the tray must quit so its files unlock.</summary>
    public event Action? QuitRequested;

    /// <summary>
    /// Raised (off the UI thread) when a downloaded installer failed its SHA-256 check
    /// and was discarded. Worth telling the user about: unlike a network error this is
    /// never transient noise — the bytes that arrived are not the bytes CI published.
    /// </summary>
    public event Action? IntegrityCheckFailed;

    public UpdateState State { get; private set; } = UpdateState.Idle;
    public string? LatestVersion { get; private set; }
    public int ProgressPercent { get; private set; }
    public DateTimeOffset? ApiRetryAt => _releaseClient.ApiRetryAt;

    private readonly UpdateReleaseClient _releaseClient;
    private readonly object _operationLock = new();
    private readonly InstalledRelease _installed;
    private readonly Func<InstalledRelease, UpdateChannel> _channel;

    /// <param name="releaseHttp">HTTP client for release lookups; the shared one when null.</param>
    /// <param name="channel">Decides which channel to follow. Defaults to the channel this build came from.</param>
    /// <param name="installed">The release this build came from. Read from the assembly when null.</param>
    public UpdateChecker(HttpClient? releaseHttp = null, Func<InstalledRelease, UpdateChannel>? channel = null, InstalledRelease? installed = null)
    {
        _releaseClient = new(releaseHttp ?? Http);
        _installed = installed ?? InstalledRelease.FromAssembly(Assembly.GetExecutingAssembly(), ResolveCurrentVersion());
        _channel = channel ?? (build => build.Channel);
    }

    private string? _setupUrl;
    private long _setupSize;
    private string? _checksumsUrl;
    private UpdateChannel? _pendingChannel;
    // The installer fetched and verified, waiting for the restart that installs it.
    private string? _stagedSetupPath;

    /// <summary>
    /// The version this build is compared against releases with: the fork's own
    /// number for a fork build ("2.0.0"), upstream's for an official one. A
    /// legacy fork build ("1.5.28-fork.1") reports its upstream part here.
    /// </summary>
    public string CurrentVersion => _installed.Version;

    /// <summary>Version to show the user. Differs from <see cref="CurrentVersion"/> only on a legacy fork build.</summary>
    public string DisplayVersion => _installed.DisplayVersion;

    /// <summary>The channel the next check follows.</summary>
    public UpdateChannel Channel => _channel(_installed);

    /// <summary>
    /// Whether the user may pick a channel. Only a fork build knows the fork
    /// exists; an official build keeps a single channel.
    /// </summary>
    public bool CanChooseChannel => _installed.Channel == UpdateChannel.Fork;

    /// <summary>
    /// The prepared release comes from another channel than this build.
    /// Installing it replaces the build family, so it is never installed unattended.
    /// </summary>
    internal bool PreparedReleaseCrossesChannels
        => _pendingChannel is { } prepared && prepared != _installed.Channel;

    /// <summary>
    /// The pending release comes from another channel than this build and is
    /// still waiting for the user (see <see cref="PreparedReleaseCrossesChannels"/>).
    /// </summary>
    public bool PendingReleaseCrossesChannels
        => State == UpdateState.UpdateAvailable && PreparedReleaseCrossesChannels;

    /// <summary>
    /// The channel the prepared release was found in, for the words the tray
    /// uses about it: a switch to the official release, or to a repository the
    /// user named, is not an ordinary update.
    /// </summary>
    public UpdateChannel? PendingChannel => _pendingChannel;

    public string ReleasePageUrl => Channel.ReleasePageUrl;

    // ── Public API ─────────────────────────────────────────────────────

    /// <summary>
    /// Check GitHub for a newer version. <paramref name="silent"/> launch checks
    /// are skipped for dev builds (no embedded server next to the exe) so a developer run
    /// is never nudged to "update" to an official release. An installed build fetches a
    /// release of its own channel in the background when the preference is enabled;
    /// installing it waits for the reader (or for the next launch). Manual checks
    /// remain available regardless of the preference.
    /// </summary>
    public async Task<CheckOutcome> CheckAsync(bool silent)
    {
        // Update work must not resume on the WinForms SynchronizationContext.
        // An await started on the tray/UI thread posts its continuation via
        // Control.BeginInvoke; after QuitRequested tears the host down — or if
        // the context's control never got a handle — that throw is fatal and
        // aborts the process mid-update (#1115).
        if (SynchronizationContext.Current is not null)
            return await Task.Run(() => CheckAsync(silent)).ConfigureAwait(false);

        if (silent && !AutoUpdatePolicy.IsEnabled())
        {
            Diag.Log("update", "silent check skipped: automatic updates disabled");
            return CheckOutcome.Skipped;
        }
        if (silent && !IsInstalledBuild())
        {
            Diag.Log("update", "silent check skipped: not an installed build");
            return CheckOutcome.Skipped;
        }

        // The launch-time check is also the moment an update an earlier run
        // fetched gets installed: nothing interrupts a running app, and a
        // start is the reader coming back.
        if (silent && await InstallStagedAsync().ConfigureAwait(false))
            return CheckOutcome.UpdateAvailable;

        // Admission and its busy state must be one atomic transition: checks
        // and downloads now run on worker threads, not a serialized UI context.
        bool hadPendingUpdate;
        lock (_operationLock)
        {
            if (State is UpdateState.Checking or UpdateState.Downloading or UpdateState.ReadyToInstall or UpdateState.Installing)
                return CheckOutcome.Skipped;
            hadPendingUpdate = _setupUrl is not null && LatestVersion is not null;
            SetState(UpdateState.Checking);
        }
        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            // The reader's choices decide what counts: the beta track takes
            // pre-releases, and the source decides which host is asked.
            var source = UpdateSettings.Source() switch
            {
                "gitee" => UpdateReleaseClient.Source.Gitee,
                "github" => UpdateReleaseClient.Source.GitHub,
                _ => UpdateReleaseClient.Source.Auto,
            };
            var release = await _releaseClient
                .FetchLatestAsync(Channel, UpdateSettings.Track() == "beta", source, cts.Token)
                .ConfigureAwait(false);
            var latest = release.Version;
            if (UpdateDecision.IsUpdate(_installed, release.Channel, release.BaseVersion, release.ForkRevision))
            {
                LatestVersion = latest;
                _setupUrl = release.SetupUrl;
                _setupSize = release.SetupSize;
                _checksumsUrl = release.ChecksumsUrl;
                _pendingChannel = release.Channel;
                SetState(UpdateState.UpdateAvailable);
                Diag.Log("update", $"update available current={DisplayVersion} latest={latest} channel={release.Channel.Id}");
                // The launch-time check is the unattended path, and it goes as
                // far as fetching: the same resumable installer flow the tray
                // action starts, stopping once the package is verified. A
                // release from another channel is never fetched this way: it
                // stays pending in the tray until the user confirms it. That
                // goes doubly for a custom channel, which is never this
                // build's own, whoever publishes it.
                if (silent && AutoUpdatePolicy.IsEnabled() && release.Channel == _installed.Channel && !release.Channel.IsCustom)
                {
                    _ = DownloadAsync();
                }
                return CheckOutcome.UpdateAvailable;
            }

            LatestVersion = null;
            _setupUrl = null;
            _setupSize = 0;
            _checksumsUrl = null;
            SetState(UpdateState.Idle);
            Diag.Log("update", $"up to date current={DisplayVersion} latest={latest}");
            return CheckOutcome.UpToDate;
        }
        catch (Exception ex)
        {
            Diag.Log("update", $"check failed: {ex.Message}");
            SetState(hadPendingUpdate ? UpdateState.UpdateAvailable : UpdateState.Idle);
            return CheckOutcome.Failed;
        }
    }

    /// <summary>
    /// Forget a pending release so the next check starts over, for instance after the
    /// channel changed: a package that was fetched for the old channel is discarded with
    /// it. Returns false, changing nothing, while a check, download or installation is
    /// in flight.
    /// </summary>
    public bool Reset()
    {
        lock (_operationLock)
        {
            if (State is UpdateState.Checking or UpdateState.Downloading or UpdateState.Installing) return false;
            var staged = _stagedSetupPath;
            LatestVersion = null;
            _setupUrl = null;
            _setupSize = 0;
            _checksumsUrl = null;
            _pendingChannel = null;
            _stagedSetupPath = null;
            SetState(UpdateState.Idle);
            if (staged is not null) UpdateStaging.Discard(staged);
            return true;
        }
    }

    /// <summary>Whether launch-time checks may download and install releases.</summary>
    public bool AutoUpdateEnabled
    {
        get => AutoUpdatePolicy.IsEnabled();
        set => AutoUpdatePolicy.SetEnabled(value);
    }

    /// <summary>
    /// Whether the app should automatically open the dashboard window after an
    /// update finishes installing and relaunches. Off by default (#1096).
    /// </summary>
    public bool OpenAfterUpdateEnabled
    {
        get => AutoUpdatePolicy.IsOpenAfterUpdateEnabled();
        set => AutoUpdatePolicy.SetOpenAfterUpdateEnabled(value);
    }

    /// <summary>
    /// Fetch the prepared setup asset and verify it, then hold it: nothing is
    /// replaced until the reader restarts into it (<see cref="InstallAsync"/>) or
    /// the next launch finds it (<see cref="InstallStagedAsync"/>). Must be called
    /// only after a check left <see cref="State"/> == UpdateAvailable.
    /// Returns false (and surfaces nothing) if there is no pending asset or the
    /// download fails.
    /// </summary>
    public async Task<bool> DownloadAsync()
    {
        if (SynchronizationContext.Current is not null)
            return await Task.Run(() => DownloadAsync()).ConfigureAwait(false);

        lock (_operationLock)
        {
            if (State != UpdateState.UpdateAvailable || _setupUrl is null) return false;
            SetState(UpdateState.Downloading);
        }
        ProgressPercent = 0;
        Changed?.Invoke();

        string setupPath;
        try
        {
            setupPath = await DownloadSetupAsync(_setupUrl, _setupSize, LatestVersion ?? "unknown").ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            Diag.Log("update", $"download failed: {ex.Message}");
            SetState(UpdateState.UpdateAvailable);   // let the user retry
            return false;
        }

        // Verify BEFORE anyone runs it: the size check inside ResumableDownloader
        // cannot catch a mis-stitched resume (the length is correct by construction).
        var digest = await VerifySetupIntegrityAsync(setupPath).ConfigureAwait(false);
        if (digest is null)
        {
            SetState(UpdateState.UpdateAvailable);   // the discarded file is re-downloaded on retry
            return false;
        }

        // Remember what was verified, so the next launch can tell this package
        // is the one that was checked, and not a file that changed since.
        UpdateStaging.Write(setupPath, LatestVersion ?? "unknown", digest, _pendingChannel ?? _installed.Channel);
        _stagedSetupPath = setupPath;
        Diag.Log("update", $"update fetched and verified: {setupPath}");
        SetState(UpdateState.ReadyToInstall);
        return true;
    }

    /// <summary>
    /// Run the staged installer silently, then ask the tray to quit so the
    /// installer can overwrite the running files and relaunch us. Only after
    /// <see cref="DownloadAsync"/> left <see cref="State"/> == ReadyToInstall, or
    /// <see cref="InstallStagedAsync"/> found a package from an earlier run.
    /// Returns false (and surfaces nothing) when nothing is staged or the installer
    /// cannot be started.
    /// </summary>
    public async Task<bool> InstallAsync()
    {
        if (SynchronizationContext.Current is not null)
            return await Task.Run(() => InstallAsync()).ConfigureAwait(false);

        lock (_operationLock)
        {
            if (State != UpdateState.ReadyToInstall || _stagedSetupPath is null) return false;
            SetState(UpdateState.Installing);
        }
        try
        {
            LaunchSilentInstaller(_stagedSetupPath, OpenAfterUpdateEnabled);
        }
        catch (Exception ex)
        {
            Diag.Log("update", $"installer launch failed: {ex.Message}");
            SetState(UpdateState.ReadyToInstall);
            return false;
        }

        // The channel choice has done its job once it hands over to another
        // channel's installer: this build is about to be replaced and the
        // incoming one does not read the choice. Put this build's own channel
        // back, so a later return to it does not start out with a stale request
        // to leave it again.
        if (PreparedReleaseCrossesChannels)
        {
            Diag.Log("update", $"leaving channel={_installed.Channel.Id}; restoring it as the update channel");
            UpdateChannelPolicy.SetSelected(_installed.Channel);
        }

        QuitRequested?.Invoke();
        return true;
    }

    /// <summary>
    /// Fetch the prepared setup asset, verify it, install it and ask the tray to
    /// quit so the installer can overwrite the running files and relaunch us. For a
    /// release the reader has just said yes to and does not need to read about
    /// first: one from another channel, which the tray asks about before this runs.
    /// Must be called only after a check left <see cref="State"/> == UpdateAvailable.
    /// Returns false (and surfaces nothing) if there is no pending asset or the download fails.
    /// </summary>
    public async Task<bool> DownloadAndInstallAsync()
    {
        if (SynchronizationContext.Current is not null)
            return await Task.Run(() => DownloadAndInstallAsync()).ConfigureAwait(false);

        return await DownloadAsync().ConfigureAwait(false) && await InstallAsync().ConfigureAwait(false);
    }

    /// <summary>
    /// An installer an earlier run fetched and verified, for a version newer than
    /// this one and from this build's own channel while that is still the selected
    /// one: the next launch is the other moment an update gets installed, as the
    /// launch-time check used to install right away. The file is hashed again
    /// against what the download verified before anything runs it.
    /// </summary>
    public async Task<bool> InstallStagedAsync()
    {
        if (SynchronizationContext.Current is not null)
            return await Task.Run(() => InstallStagedAsync()).ConfigureAwait(false);

        if (!AutoUpdatePolicy.IsEnabled() || !IsInstalledBuild()) return false;
        // The reader picked another channel in Settings: a package fetched for
        // this one is not what they asked for any more.
        if (_channel(_installed) != _installed.Channel) return false;
        lock (_operationLock)
        {
            if (State != UpdateState.Idle) return false;
        }
        try
        {
            var staged = UpdateStaging.Find(UpdatesDirectory(), _installed.Channel);
            if (staged is null || CompareVersions(staged.Version, _installed.Version) <= 0)
            {
                if (staged is not null) UpdateStaging.Discard(staged.Path);
                return false;
            }
            lock (_operationLock) SetState(UpdateState.Checking);
            var actual = await UpdateIntegrity.ComputeSha256Async(staged.Path).ConfigureAwait(false);
            if (!UpdateIntegrity.Matches(staged.Digest, actual))
            {
                Diag.Log("update", $"staged setup changed since it was verified — discarding {staged.Path}");
                UpdateStaging.Discard(staged.Path);
                SetState(UpdateState.Idle);
                return false;
            }
            LatestVersion = staged.Version;
            _pendingChannel = _installed.Channel;
            _stagedSetupPath = staged.Path;
            Diag.Log("update", $"installing the package an earlier run fetched: {staged.Version}");
            SetState(UpdateState.ReadyToInstall);
            return await InstallAsync().ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            Diag.Log("update", $"staged install failed: {ex.Message}");
            SetState(UpdateState.Idle);
            return false;
        }
    }

    // ── Download ───────────────────────────────────────────────────────

    /// <summary>Where fetched installers wait: %LOCALAPPDATA%\TokenTracker\updates.</summary>
    internal static string UpdatesDirectory()
        => Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "TokenTracker", "updates");

    private async Task<string> DownloadSetupAsync(string url, long expectedSize, string version)
    {
        var dir = UpdatesDirectory();
        Directory.CreateDirectory(dir);
        var safeVersion = string.Concat(version.Select(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' ? c : '_'));
        var dest = Path.Combine(dir, $"TokenTracker-Setup-{safeVersion}.exe");
        try { File.Delete(Path.Combine(dir, "TokenTracker-Setup.exe")); } catch { }
        foreach (var stalePath in Directory.EnumerateFiles(dir, "TokenTracker-Setup-*"))
        {
            if (string.Equals(stalePath, dest, StringComparison.OrdinalIgnoreCase)
                || string.Equals(stalePath, dest + ".part", StringComparison.OrdinalIgnoreCase)
                || string.Equals(stalePath, dest + ".resume.json", StringComparison.OrdinalIgnoreCase))
                continue;
            // Everything else goes, an earlier run's verified package and its
            // record with it: a new download supersedes whatever was staged.
            try { File.Delete(stalePath); } catch { }
        }
        var lastPct = -1;
        var downloader = new ResumableDownloader(Http);
        await downloader.DownloadAsync(
            new Uri(url),
            dest,
            expectedSize,
            onProgress: (received, total) =>
            {
                if (total <= 0) return;
                var pct = (int)Math.Min(99, received * 100 / total);
                if (pct == lastPct) return;
                lastPct = pct;
                ProgressPercent = pct;
                Changed?.Invoke();
            },
            onRetry: (attempt, error) =>
                Diag.Log("update", $"download retry {attempt}: {error.Message}")).ConfigureAwait(false);

        Diag.Log("update", $"downloaded setup -> {dest}");
        return dest;
    }

    // ── Integrity ──────────────────────────────────────────────────────

    /// <summary>
    /// Gate the downloaded installer on the release's <c>SHA256SUMS</c> before we
    /// execute it. Until now the only check was the byte count, which a resumed
    /// download cannot fail even when the pieces were stitched together wrong — the
    /// length is right by construction. The digest is the real gate.
    ///
    /// It always runs on the FINAL assembled file (<see cref="ResumableDownloader"/>
    /// has already moved <c>.part</c> into place), never on a chunk.
    ///
    /// Back-compat: releases published before the checksum asset existed carry no
    /// <c>SHA256SUMS</c>. Refusing to install from them would strand every user on an
    /// older build, so a release WITHOUT the asset logs a line and installs exactly as
    /// it does today. A release WITH the asset must produce a matching digest — and if
    /// the file is there but unreadable/unparsable we fail rather than fall back,
    /// because that path is retryable and strands nobody. Once no supported release
    /// predates the asset, the missing-asset branch can be tightened to fail closed.
    ///
    /// Returns the file's digest once it passed (for the record the next launch
    /// checks the package against), or null when the file was refused and discarded.
    /// </summary>
    private async Task<string?> VerifySetupIntegrityAsync(string setupPath)
    {
        string? expected = null;
        if (_checksumsUrl is null)
        {
            // A custom channel's release is already refused at lookup when it
            // carries no checksums. Should one still arrive here, it is not
            // installed: nothing from a repository the user named runs on
            // this machine unverified, whoever published it.
            if (_pendingChannel is { IsCustom: true })
            {
                Diag.Log("update", "a release from a custom channel without a checksums asset is never installed");
                DiscardDownload(setupPath);
                IntegrityCheckFailed?.Invoke();
                return null;
            }

            Diag.Log("update", $"no {UpdateIntegrity.ChecksumsAssetName} asset on this release — installing unverified (legacy release)");
        }
        else
        {
            try
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(30));
                var body = await Http.GetStringAsync(_checksumsUrl, cts.Token).ConfigureAwait(false);
                expected = UpdateIntegrity.FindDigest(body, SetupAssetName);
            }
            catch (Exception ex)
            {
                Diag.Log("update", $"{UpdateIntegrity.ChecksumsAssetName} fetch failed: {ex.Message}");
                expected = null;
            }

            if (expected is null)
            {
                // The release advertises checksums but we could not obtain the installer's
                // line: transient network failure, or a publishing bug. Either way, don't
                // run an unverified installer when the release says one is verifiable.
                Diag.Log("update", $"no usable {UpdateIntegrity.ChecksumsAssetName} entry for {SetupAssetName} — refusing to install");
                DiscardDownload(setupPath);
                IntegrityCheckFailed?.Invoke();
                return null;
            }
        }

        string actual;
        try
        {
            actual = await UpdateIntegrity.ComputeSha256Async(setupPath).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            Diag.Log("update", $"sha256 computation failed: {ex.Message}");
            DiscardDownload(setupPath);
            IntegrityCheckFailed?.Invoke();
            return null;
        }

        if (expected is null || UpdateIntegrity.Matches(expected, actual))
        {
            Diag.Log("update", $"sha256 verified {actual}");
            return actual;
        }

        Diag.Log("update", $"sha256 MISMATCH expected={expected} actual={actual} — discarding download");
        DiscardDownload(setupPath);
        IntegrityCheckFailed?.Invoke();
        return null;
    }

    /// <summary>
    /// Delete a rejected download along with its resume state, so a retry starts from
    /// zero instead of resuming the same bad bytes (and so nothing executable is left
    /// lying in the updates folder).
    /// </summary>
    private static void DiscardDownload(string setupPath)
        => UpdateStaging.Discard(setupPath);

    // ── Install + relaunch ─────────────────────────────────────────────

    /// <summary>
    /// Build the detached <c>cmd /c</c> argument for a silent upgrade.
    /// <c>&amp;&amp;</c> relaunches only if the installer exits 0, so a failed
    /// upgrade does not start the old exe and loop (#1115). <c>/FORCECLOSEAPPLICATIONS</c>
    /// asks Inno to kill a still-running host or EmbeddedServer\node.exe that
    /// holds file locks. By default (<paramref name="openDashboardAfterUpdate"/> = false)
    /// relaunch passes <c>--startup</c> to stay quiet in the tray (#1096); when the
    /// user opts in via Settings, pass <see cref="PostUpdateArgument"/> (<c>--updated</c>)
    /// so the relaunched app opens the dashboard and surfaces the post-update changelog.
    /// The leading-quote shape matches the argument this method has always
    /// passed to <c>cmd /c</c>; only the operator and flags change.
    /// Use the <c>--startup</c> literal (same value as LaunchAtStartup.StartupArgument)
    /// because TokenTrackerWin.Tests compiles this file without LaunchAtStartup.cs.
    /// </summary>
    internal static string BuildSilentInstallerArguments(
        string setupPath,
        string appExe,
        bool openDashboardAfterUpdate = false)
    {
        var relaunchArg = openDashboardAfterUpdate ? PostUpdateArgument : "--startup";
        return $"/c \"\"{setupPath}\" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /FORCECLOSEAPPLICATIONS && start \"\" \"{appExe}\" {relaunchArg}\"";
    }

    internal static bool HasPostUpdateArgument(IEnumerable<string> args)
        => args.Any(a => string.Equals(a, PostUpdateArgument, StringComparison.OrdinalIgnoreCase));

    /// <summary>
    /// Decide whether a primary Windows process launch should open the dashboard.
    /// Deep links handle their own navigation; explicit post-update relaunches
    /// (<c>--updated</c>) always open the dashboard so the user sees confirmation
    /// and release notes; boot-time <c>--startup</c> and Silent Start stay quiet.
    /// </summary>
    internal static bool ShouldOpenDashboardOnLaunch(
        bool hasDeepLink,
        bool launchedAtStartup,
        bool silentStartEnabled,
        bool launchedAfterUpdate)
    {
        if (hasDeepLink) return false;
        if (launchedAfterUpdate) return true;
        return !launchedAtStartup && !silentStartEnabled;
    }

    /// <summary>
    /// Run the installer fully silently and restart this exe once it finishes. The
    /// <c>cmd</c> we spawn is detached from this process (and from the server's job
    /// object), so it survives the tray quitting; the installer's
    /// <c>CloseApplications=force</c> and this command's <c>/FORCECLOSEAPPLICATIONS</c>
    /// are the backstop for any instance still holding a file lock. We restart via
    /// the current exe path so an in-place upgrade relaunches the same install location.
    /// </summary>
    private static void LaunchSilentInstaller(string setupPath, bool openDashboardAfterUpdate)
    {
        var appExe = Environment.ProcessPath
                     ?? Path.Combine(AppContext.BaseDirectory, "TokenTracker.exe");

        var arguments = BuildSilentInstallerArguments(setupPath, appExe, openDashboardAfterUpdate);

        var psi = new ProcessStartInfo
        {
            FileName = "cmd.exe",
            Arguments = arguments,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
            WorkingDirectory = Path.GetTempPath(),
        };
        Process.Start(psi);
        Diag.Log("update", $"silent installer spawned: {setupPath} -> relaunch {appExe}");
    }

    // ── Helpers ────────────────────────────────────────────────────────

    private void SetState(UpdateState state)
    {
        if (State == state) return;
        State = state;
        Changed?.Invoke();
    }

    /// <summary>Installed builds ship the embedded server next to the exe; dev runs do not.</summary>
    private static bool IsInstalledBuild()
        => File.Exists(Path.Combine(AppContext.BaseDirectory, "EmbeddedServer", "node.exe"));

    private static string ResolveCurrentVersion()
    {
        var info = Assembly.GetExecutingAssembly()
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion;
        if (string.IsNullOrWhiteSpace(info))
            return Assembly.GetExecutingAssembly().GetName().Version?.ToString(3) ?? "0.0.0";
        // Strip the "+<sha>" / "-<suffix>" build metadata: "0.42.0+abc123" -> "0.42.0".
        return info.Split('+', '-')[0];
    }

    /// <summary>Numeric dotted compare. Returns &lt;0 if a&lt;b, 0 if equal, &gt;0 if a&gt;b.</summary>
    internal static int CompareVersions(string a, string b)
    {
        var pa = a.Split('.');
        var pb = b.Split('.');
        var count = Math.Max(pa.Length, pb.Length);
        for (var i = 0; i < count; i++)
        {
            var va = i < pa.Length && int.TryParse(pa[i], out var x) ? x : 0;
            var vb = i < pb.Length && int.TryParse(pb[i], out var y) ? y : 0;
            if (va != vb) return va < vb ? -1 : 1;
        }
        return 0;
    }
}
