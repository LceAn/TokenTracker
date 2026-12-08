# Update channels and sources

How this fork decides what counts as an update, and how to publish a beta. The
rule is small but it has bitten before, so it is written down here rather than
left in the code.

## The two channels

| Channel | What it takes | Who it is for |
| --- | --- | --- |
| Stable (default) | Releases with **no** pre-release flag | Everyone |
| Beta | The same, plus releases **marked as pre-release** | People who want the next build early |

The channel is a local preference (`tt.update.channel`), not an account
setting: two people on one machine may want different answers.

## The rule that decides what is a version

`desktop/dashboard/src/lib/release-version.js` accepts exactly two tag shapes:

- `v1.2.3` (the `v` optional), and
- `v1.5.29-fork.1` — the fork's first numbering, before it counted on its own.

**Any other suffix is not a version.** `v2.2.0-beta.1`, `v2.2.0-rc1`,
`nightly` and `latest` all parse to nothing, and a tag that parses to nothing
never becomes an update prompt. This is deliberate: an unreadable tag must not
be able to talk a user into installing something.

So a beta is **not** a tag suffix. A beta is a normal `x.y.z` tag whose GitHub
release is ticked **"Set as a pre-release"**.

## Publishing a beta

1. Tag the release `vX.Y.Z` as usual — no `-beta` suffix.
2. When creating the GitHub release, tick *Set as a pre-release*.
3. On the stable channel nobody sees it; on the beta channel it is offered as
   soon as the release is published.

When the build proves itself, edit the release and clear the pre-release flag.
Nothing else changes: same tag, same assets, same checksums.

## Where releases are read from

| Source | What it asks | Notes |
| --- | --- | --- |
| Auto (default) | GitHub, then the Gitee mirror | The first source's error is the one reported |
| GitHub | `api.github.com/repos/<owner>/<repo>/releases` | The canonical feed |
| Gitee (mirror) | `gitee.com/api/v5/repos/<owner>/<repo>/releases` | Needs the mirror to exist and to be synced |

The mirror is a convenience for networks that cannot reach GitHub, not a second
source of truth: it must carry the same tags and the same release notes. A
mirror that falls behind simply offers older versions; one that is missing is
skipped by *Auto* and reported as an error when chosen on its own.

## What an update looks like from the inside

With automatic updates on (the default), a release from this build's own
channel is fetched and staged in the background without interrupting your session:

1. the background check finds it;
2. the package is downloaded and its SHA-256 checked and recorded in staging;
3. clicking **Restart to update** (or starting the app the next time) runs the
   verified installer with `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /FORCECLOSEAPPLICATIONS`,
   which closes the app, replaces it, and starts it again with `--startup`;
4. the dashboard sees a version it has not run before and opens the "what
   changed" sheet once, showing `vOld → vNew` and the release notes grouped
   into new / improved / fixed.

The sheet has a "don't show this again" box. Ticking it, or turning off
*Show what changed after an update* in Settings → About → Updates, keeps it closed;
the switch turns it back on. Nothing else about the update changes.

A release from **another** channel is never fetched or installed unattended:
that replaces the build family, so the tray asks first.

## Check interval

Local preference (`tt.update.interval`): at startup only, 6 h, 12 h, daily, or
weekly. The dashboard stores it locally and pushes `updateEnabled`,
`updateIntervalHours`, `updateTrack`, and `updateSource` to the Windows tray
(`desktop/TokenTrackerWin/UpdateSettings.cs` and `TrayApplicationContext.cs`),
so background checks follow the same settings even while the dashboard is closed.
