# TokenTracker · community fork

[简体中文](README.md) · **English**

This repository is a community-maintained fork of [xiufengsun/TokenTracker](https://github.com/xiufengsun/TokenTracker) (by [@xiufengsun](https://github.com/xiufengsun)), maintained by [@LceAn](https://github.com/LceAn) under the MIT license.

> **This is the community edition, not the original project's repository.** It has its own version numbers, its own builds and its own hosted cloud, and it is entirely free — no subscription, no in-app purchase. The original project, its official cloud and the official npm package are run by the original author and are separate from everything here. "This fork" and "community edition" mean the same thing below.

Everything Token Tracker can do comes from the original author. **For the full feature tour, screenshots and usage guides, see the upstream repository**: [English](https://github.com/xiufengsun/TokenTracker) · [中文](https://github.com/xiufengsun/TokenTracker/blob/main/README.zh-CN.md) · [日本語](https://github.com/xiufengsun/TokenTracker/blob/main/README.ja.md) · [한국어](https://github.com/xiufengsun/TokenTracker/blob/main/README.ko.md) · [Deutsch](https://github.com/xiufengsun/TokenTracker/blob/main/README.de.md). This page covers only two things: what the tool is, and what this fork adds.

## What the tool is

Token Tracker is a local-first usage tracker for AI coding tools. It reads the records that tools such as Claude Code, Codex, Cursor and Gemini CLI leave on your machine, counts the tokens and the cost, and shows trends and spending in one dashboard.

- **Runs locally.** Parsing and aggregation happen on your own computer. No cloud account, no API key.
- **Usage only.** It records token counts, timestamps and model names. It never reads the conversation.
- **Several forms.** A command-line tool (npm package), a web dashboard, and desktop apps for Windows, macOS and Linux.

## What this fork adds

When the official cloud became a paid subscription, users who wanted cloud sync without paying were pointed at self-hosting. The client, however, only ever recognised the official cloud: switching the backend meant environment variables, and Settings had no entry for it. This fork exists to close that gap. Background: upstream issue [#1119](https://github.com/xiufengsun/TokenTracker/issues/1119).

| Addition | What it does |
| --- | --- |
| **Switch the cloud backend in Settings** | A dropdown under Settings → Cloud lists each server's name and domain: the official cloud, this fork's hosted instance (`token.lcean.com`), or a self-hosted server (address + anon key), and back again at any time. New installs start on the hosted instance. |
| **Test the connection before saving** | From 2.2.5 on, the page itself sends one request to the address and any answer counts as reachable (the earlier probe, made by the local server and able to point at a certificate, went with upstream's implementation after #1084 was merged). |
| **A guided switch** | Switching servers signs you out, so it says so first; while signed in you can create an account on the new server right there (name and email filled in), or say you already have one. When the switch is done and you are not signed in, the sign-in window opens by itself, the email filled in — no looking for where to sign in (from 2.2.5 on; before, there was only a note on the account page). |
| **Show the active server's status** | Opening Settings checks the backend and shows Connected or Server unreachable; an address without a scheme gets `https://` added. |
| **Account page and public profile** | From 2.2.5 on the section called Profile is named Account — that is where signing in is, and signed out its card is a Sign in button. It has two pages: Account (your current account, with custom profile picture upload and square cropping, and the official cloud account) and Public profile (toggle "Show me on the leaderboard", switch to anonymous mode, or open and copy your `/u/<user id>` profile link). Cloud is a section of its own in the sidebar again, so changing servers takes no digging: it opens on Server, and has Account & devices and Tools & sync under it, with a manual "Sync now" button when cloud sync is on. Old addresses redirect to the new places. |
| **The leaderboard's profile page and the share card** | From 2.2.4 on, the public profile at `/u/<user ID>` is laid out again — the picture, the name and the rank on a band, then four numbers and five cards (Usage trend, Tools, Activity, At a glance, Models); a signed-in reader of someone else's page can go to their own from there, and one who is not signed in can join the board. The Share dialog has three cards: Stats and Orbit (upstream's, from v1.5.49) and Neon (this fork's annual report), and the months on the cards follow the page's language. The hosted instance already has the profile page; the two new posters need no server. |
| **A tidier interface, model prices, and sidebar management** | Settings is grouped as General, Account, and Other, with sub-pages under Appearance, Usage & Limits, Cloud, and About; Settings → Model prices is a searchable pricing reference across 2,200+ models, and from 2.2.1 on it holds prices of your own: price a model as another one, enter its four rates yourself, or set a multiplier, on this device only; local rescanning is renamed "Refresh usage now" under Data, and limit-reset alerts/confetti merge under Appearance → Alerts & effects. Under Settings → Appearance → Sidebar you can hide the sidebar, hide or show individual pages, drag items across groups to reorder them, or reset to defaults — synced across the sidebar, drawer, and command palette. Opening the leaderboard no longer opens the sign-in window by itself. The top of the sidebar is the app's brand — its icon, the name Token Tracker, and a mark that says this is the community edition — with the Star button beside it and, when there is a newer release, a round green update button under the brand (with no version on it; the version shows on hover); the bottom row holds the account, the collapse control and the theme switch. Sidebar layout on the same page has three layouts, switched at any time and at once: Community V2 (the default, the one described here), Community V1 (as in 2.2.2–2.2.4, with the versioned update mark under the brand) and Original (the original project's layout). From 2.2.4 on, the Star button sits beside the brand at the top left and the collapse control beside the theme switch at the bottom; from 2.2.5 on the update mark under the brand is a round button without the version; Account, Achievements and Settings no longer take room in the sidebar's list — they are in the menu the account at the bottom left opens — and the account is named there. From 2.2.6 on, Appearance has a Theme page: six themes come with the app (forest green, Sea Salt, Amber, Violet, Sakura and Graphite, the high-contrast one), and the accent, the radius, the density, the strength, transparency and blur of the liquid glass and the backdrop are yours to set; a theme is one piece of JSON that can be exported and imported. Cards, dialogs and the sidebar are liquid glass too, and the Windows and macOS apps' windows follow the transparency. The website has a themes page, [`/themes`](https://token.lcean.com/themes). |
| **Usage by time of day, and several accounts' limits** | From 2.2.5 on, the custom date range on the Usage page takes a start time and an end time as well (from that day at that time to that day at that time, to the half hour), and the data details have an Analysis table (by tool and by model, with the cache hit rate and an estimated speed, and a CSV to copy out); "Accounts on this device" on the Limits page takes the folders of Codex, Qoder and Qoder CN accounts, to name and to refresh on their own (and from 2.2.1 on the Sessions page has a table by model with each model's speed). The "only between these hours, every day" filter and the other Codex accounts listed under `scanRoots.codex` in the config file went with upstream's implementations in 2.2.5. From 2.2.6 on, the date range on the Usage page has a Year (the last 12 months), Total is all the usage drawn from the first month that has any, and Custom offers Today, Last 7 days, This month, This year and more; on the Limits page providers that are not connected are hidden by default (a switch under Settings), the list can be a grid or compact or ordered by what runs out first, and the cards are dragged into order on the page. |
| **Achievements that do more** | From 2.2.6 on there is a notice when a badge is earned or moves up a tier, the achievements page and the Dashboard say how far the next one is, and the wall can be made into a picture to share (downloaded or copied). Three themes ask for a badge: Sakura for Veteran · Bronze, Amber for On Fire · Silver and Violet for Token Titan · Silver. The twelve achievements an instance works out, the title, the showcase and the README badge are in the Self-hosted leaderboard row below. |
| **Merge duplicate device records** | From 2.2.2 on, when one machine was renamed, or its history was imported from another server, the device card on the Usage page gains a merge action: it lists what the merge would do first and acts only on confirmation, and the account total no longer counts the same usage twice. It takes a server on the 2.2.2 bundle; the hosted instance already is. |
| **Link an official cloud account** | On a self-hosted server, the account page can link an official cloud account: the password goes to the official sign-in API only, and your server stores just the official user ID. Today the link is all it keeps; "sync to the official cloud" has not shipped. |
| **Bring a history over from the official cloud** | From 2.2.4 on, inside the desktop app, under Settings → Account, sign in to the official cloud once and tick the devices to bring over, and the usage kept there comes to this server a day at a time; a device that already uploads to the server is left out by default, and bringing it over again only adds the days since. No server upgrade is needed. |
| **Bring a history over from a file** | From 2.2.4 on. Choose a file a desktop app saved with "Export this device" — the official app's or this app's — and that machine's usage, hour by hour, comes to this server as one new record. The official cloud is not involved, so it works for an account the official cloud opens no history to, and it works on the web; when the file is this computer's own export, only the days this computer no longer has come over. Where the official cloud's import cannot read the history, or cannot reach the official cloud from this computer, its window points to this road. No server upgrade is needed. |
| **Update preferences and channel** | Toggle update checks, set the check interval, pick Stable or Beta (pre-releases), and choose Auto / GitHub / Gitee mirror fallback; on Windows, also choose between this fork, the official release, or a custom GitHub repository under Settings → About → Updates, where Windows has the "Open dashboard after updates" switch too (bring the dashboard to the front once an update is installed; off by default). See below. |
| **What's new dialog** | When a newer release exists, a round green button (an upward arrow, with no version on it; the version shows on hover) appears at the bottom of the sidebar beside the theme switch in the Original layout, and under the brand at the top left in the community layout (where it was in 2.2.4; from 2.2.5 on it is a round button and no longer the pill with the version). The dialog it opens first sums the release up as New, Improved and Fixed, with the full notes folded below (the Chinese or the English half, by interface language). The update channel, automatic updates and the release notes of every version are under Settings → About → Updates, whether or not a newer one exists. |
| **About page** | Settings → Other → About has five pages. About: the project introduction, version, license and contributors. Updates: the update channel, automatic updates and the release notes of every version. Compare: this fork's nine highlights first (each with the version it came in), then the local apps, the community cloud and the official cloud side by side, one row per capability with a line on what it is and a word wherever a mark alone would mislead, and last which way is for whom; it is also a public page of the hosted instance, [`/features`](https://token.lcean.com/features), to send people to instead of saying it all again. Pull requests: every pull request this fork has proposed upstream with its state, read from GitHub, or from the list built into the app when GitHub cannot be reached. Roadmap: what comes next. |
| **Self-hosted leaderboard and deployment guide** | A new [`server/README.md`](server/README.md) (English: [`server/README.en.md`](server/README.en.md)): how to deploy your own cloud (the 2.2.2 bundle carries 20 functions, including an instance-local leaderboard, public profile pages, achievements that follow the account and the merging of device records; the hosted instance is deployed the same way), and how to point a client at it. From 2.2.4 on, the leaderboard has a column for each tool the instance uses, instead of folding most of the usage into "other"; from 2.2.5 on it has tool rankings: click a tool to rank developers by their usage of it, and choose the table's columns (a self-hosted instance has to deploy the two leaderboard functions again); from 2.2.6 on, the twelve achievements worked out from uploaded usage are worked out by the instance itself and each row of the board carries a user's best three, a badge can be worn as a title with a few more shown first on the profile page, and a profile page has a badge and a card to put in a README (a self-hosted instance has to run the install file once more — it gains steps 20 and 21 — then deploy the functions again, twenty-two in all). |
| **Hosted instance** | This fork runs an instance of its own: [token.lcean.com](https://token.lcean.com). If you would rather not run a server, use it as it is; see Hosted instance below. What the community edition adds has a page of its own there: [token.lcean.com/features](https://token.lcean.com/features); the themes that come with the app are on [token.lcean.com/themes](https://token.lcean.com/themes), copied from there to use. What the current version brings, and how it differs from the original, is on [token.lcean.com/about](https://token.lcean.com/about); the home page's header and footer lead to these pages. |

Switching the backend, the connection test, the confirmation before switching and the server status, and the About page were submitted upstream as PRs ([#1082](https://github.com/xiufengsun/TokenTracker/pull/1082), [#1084](https://github.com/xiufengsun/TokenTracker/pull/1084), [#1085](https://github.com/xiufengsun/TokenTracker/pull/1085), [#1086](https://github.com/xiufengsun/TokenTracker/pull/1086), [#1081](https://github.com/xiufengsun/TokenTracker/pull/1081)); so were three fixes: T3 Code's own `T3CODE_HOME` ([#1195](https://github.com/xiufengsun/TokenTracker/pull/1195)), a message when Cursor's usage export cannot be read ([#1196](https://github.com/xiufengsun/TokenTracker/pull/1196)), and pi sessions billed by backend ([#1197](https://github.com/xiufengsun/TokenTracker/pull/1197)). On 2026-11-30 upstream merged the T3CODE_HOME one (#1195), and on 2026-12-13 the four for switching the backend, the connection test, the confirmation before switching and the server status (#1082, #1084, #1085, #1086); they are in upstream v1.5.56, which 2.2.5 syncs. The About page (#1081) and the two other fixes (#1196, #1197) were closed without a merge, as was the one for the Cloud card's title size ([#1079](https://github.com/xiufengsun/TokenTracker/pull/1079)). The About page's Pull requests page and the PR pages have the current state.

## Hosted instance

This fork runs an instance of its own, ready to use: **[token.lcean.com](https://token.lcean.com)**. It is deployed the way [server/README.en.md](server/README.en.md) describes: the InsForge platform, this repository's application part and a web dashboard, operated by this fork. If you would rather not run a server, use it as it is.

- **In a browser.** Open the address above, sign up and sign in. The web page shows the usage that has been synced to this instance, so sign in to the same account from the command line or the desktop app first.
- **Point the desktop app at it.** Choose **This fork's hosted instance** from the dropdown under Settings → Cloud; the address and anon key are filled in for you. Saving signs you out; sign in again on the new server, or create the account in the guide that comes with the switch. The command line has no such choice and uses environment variables: `TOKENTRACKER_INSFORGE_BASE_URL=https://token-api.lcean.com` and `TOKENTRACKER_INSFORGE_ANON_KEY=anon_79c2466a4c5e1056782103762bd223554bf33be1`. The anon key is the instance's public access credential. It is part of the public web page anyway, not a secret.
- **Where the data is.** Usage records are still parsed on your own computer. Only usage data (token counts, timestamps, models, cost) is synced to the instance after you sign in, never the conversation.

The instance is run by the maintainer as an individual; its address and whether sign-up is open may change. To deploy your own, follow [server/README.en.md](server/README.en.md) from the top; those steps were walked through from a clean environment, and the client is filled in the same way.

## Download

| Platform | How to get it |
| --- | --- |
| Windows | Download `TokenTracker-Setup.exe` from [Releases](https://github.com/LceAn/TokenTracker/releases). It does not need administrator rights. |
| macOS | `TokenTrackerBar.dmg` from the same Release: universal (Apple silicon and Intel); drag it to Applications. |
| Linux | `TokenTracker-linux-x86_64.AppImage` (`chmod +x` and run), `.deb` (Debian / Ubuntu) or `.rpm` (Fedora / RHEL), all from the same Release. |

The macOS app is ad-hoc signed, the same as the official release: macOS blocks the first launch, and you open it from System Settings → Privacy & Security with "Open Anyway".

The npm and Homebrew packages are the official release and do not include the additions above.

### Update channel (Windows only)

The Windows app has an **Update channel** row under Settings → About → Updates:

- **Community fork** (the default): follows this fork's releases.
- **Official release**: follows the upstream releases. The next update then replaces the fork with the official version, which removes the additions above. You are always asked to confirm first; it never switches on its own in the background.
- **Custom…**: follows the releases of a GitHub repository you name. An update is offered only when its version is higher; the download must live under that repository's Releases and come with a `SHA256SUMS` file. Like the other two, it never installs on its own.

Once you are on the official release, the official app has no such option. To come back, run this fork's installer again.

The macOS and Linux apps have no update channel. The macOS app's own update check follows this fork's releases (from 2.2.1 on): after "Update in the app", the app downloads and installs this fork's DMG itself. The 2.2.0 and earlier macOS apps still follow the upstream releases, so "Check for updates" wrongly calls them the latest; for those, download the DMG once by hand from [Releases](https://github.com/LceAn/TokenTracker/releases), and in-app updates work from there. The Linux app does not check for updates; download new versions from there too.

The dashboard on all three platforms shows this fork's new releases: when there is one, a round green update button (with no version on it) appears — beside the theme switch at the bottom of the sidebar in the Original layout, under the brand at the top left in the community one — and opens the What's new dialog, asking GitHub again as it opens so it does not keep showing a version left over from an earlier check.

## Repository layout

```
desktop/   the desktop app: local collection, the local server, the dashboard, and the Windows / macOS / Linux hosts
server/    the server: the cloud you can deploy yourself (installer, database schema, Cloudflare Worker)
```

Under Settings → Cloud you can pick the official cloud, an instance that already exists like the hosted one above, or one you deploy yourself with [server/README.en.md](server/README.en.md): give its address and anon key.

## What comes next

What is planned next and what is waiting on something else is in [ROADMAP.md](ROADMAP.md); what each version changed is in [CHANGELOG.md](CHANGELOG.md).

## How it is maintained

- **Upstream is the baseline.** `main` = upstream `main` + the additions above.
- **Synced from upstream once a week.** Each sync is one merge commit titled `chore(fork): sync upstream vX.Y.Z`, so the commit log shows which upstream version the fork includes.
- **It numbers its own releases.** From `2.0.0` on the fork numbers its releases itself; the numbers do not correspond to upstream's. Each set of release notes names the upstream version it is based on.
- **Changes stay in a form that can go back upstream.** Once upstream merges the matching PR, the next sync brings it in as upstream code and the fork stops carrying it separately.

Step by step: [CONTRIBUTING.md](CONTRIBUTING.md).

## Feedback

Why this fork exists and what it can do now: see the pinned announcement among the repository's issues. What comes next: [ROADMAP.md](ROADMAP.md) is the record.

Usage questions, deployment problems and suggestions are welcome as [issues](https://github.com/LceAn/TokenTracker/issues) in this repository. Please never paste tokens, secrets or anon keys into an issue, except for the hosted instance's public anon key, which is public anyway.

## License

MIT License. The upstream copyright notice is preserved in full in [LICENSE](LICENSE); additions in this fork are released under the same license. The license notices of third-party dependencies are in [desktop/THIRD_PARTY_NOTICES.md](desktop/THIRD_PARTY_NOTICES.md).

Thanks to the original author @xiufengsun and every upstream contributor. This fork is built entirely on their work.
