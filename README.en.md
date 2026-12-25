# TokenTracker · community edition

[![Release](https://img.shields.io/github/v/release/LceAn/TokenTracker?style=flat-square)](https://github.com/LceAn/TokenTracker/releases)[![License](https://img.shields.io/badge/license-MIT-green.svg?style=flat-square)](LICENSE)[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-8a7aff?style=flat-square)](#download)[![Upstream](https://img.shields.io/badge/upstream-xiufengsun%2FTokenTracker-181717?style=flat-square)](https://github.com/xiufengsun/TokenTracker)

[简体中文](README.md) · **English**

Token Tracker is a local-first usage tracker for AI coding tools: it reads the records that tools such as Claude Code, Codex, Cursor and Gemini CLI leave on your machine, counts the tokens and the cost, and shows trends and spending in one dashboard. This repository is its community fork. On top of the original it adds three things: **a cloud you can choose**, **a look you can change as a whole**, and **a leaderboard and achievements that follow the account**.

> **This is the community edition, not the original project's repository.** This repository is a community-maintained fork of [xiufengsun/TokenTracker](https://github.com/xiufengsun/TokenTracker) (by [@xiufengsun](https://github.com/xiufengsun)), maintained by [@LceAn](https://github.com/LceAn) under the MIT license. It has its own version numbers, its own builds and its own hosted cloud, and it is entirely free — no subscription, no in-app purchase. The original project, its official cloud and the official npm package are run by the original author and are separate from everything here. "This fork" and "community edition" mean the same thing below.

Everything Token Tracker can do comes from the original author. **For the full feature tour, screenshots and usage guides, see the upstream repository**: [English](https://github.com/xiufengsun/TokenTracker) · [中文](https://github.com/xiufengsun/TokenTracker/blob/main/README.zh-CN.md) · [日本語](https://github.com/xiufengsun/TokenTracker/blob/main/README.ja.md) · [한국어](https://github.com/xiufengsun/TokenTracker/blob/main/README.ko.md) · [Deutsch](https://github.com/xiufengsun/TokenTracker/blob/main/README.de.md). This page covers two things: how to use the tool, and what this fork adds.

![The community edition's dashboard in the light look: the sidebar on the left, marked "Community edition" at its top; usage on the right — the token total, the cost, a heatmap and the share of each model](docs/readme/en/dashboard-light.png)

*The dashboard. The numbers in the picture are sample data.*

## Up and running in three steps

1. **Download and install.** Take the package for your platform from [Releases](https://github.com/LceAn/TokenTracker/releases); see [Download](#download).
2. **Use your AI coding tools as you always do.** Their usage records are on your machine already; Token Tracker only reads them — token counts, timestamps and model names. It never reads the conversation.
3. **Open the dashboard.** The icon in the tray (Windows, Linux) or the menu bar (macOS) is the way in.

That is all it takes: no account, and nothing leaves the machine. To sync between several devices and join the leaderboard there is a fourth step — under Settings → Cloud pick a server (this fork's hosted instance is already filled in), sign in, and turn sync on.

## Three ways to run it

It is the same app and the same dashboard. Whether to use a cloud at all, and which one, is up to you:

|  | On your devices only | The community cloud | The official cloud |
| --- | --- | --- | --- |
| Account | Not needed | Needed, and free | Needed |
| Sync between devices | None | Yes | Yes |
| Leaderboard and public profile | None (achievements stay on the device) | The instance's own | The official one |
| Price | Free | Free, with no subscription and nothing to buy inside the app | Free or paid, as the original project sets it |
| The server | Your computer | This fork's hosted instance, or one you deploy yourself | Run by the original author |
| For whom | One computer, with nothing leaving it | The leaderboard and sync, without running a server | The original project's own cloud |

You can move between the three at any time. The row-by-row comparison is on the website: [What the community edition adds](https://token.lcean.com/features).

## What this fork adds

When the official cloud became a paid subscription, users who wanted cloud sync without paying were pointed at self-hosting. The client, however, only ever recognised the official cloud: switching the backend meant environment variables, and Settings had no entry for it. This fork exists to close that gap (background: upstream issue [#1119](https://github.com/xiufengsun/TokenTracker/issues/1119)), and it has gone further since. The additions follow by kind; what each version changed is in the [changelog](CHANGELOG.md).

### The cloud: which server is yours to choose

- **Switch the cloud backend in Settings.** A dropdown under Settings → Cloud lists each server's name and domain: the official cloud, this fork's hosted instance (`token.lcean.com`), or a self-hosted server (address + anon key), and back again at any time. New installs start on the hosted instance.
- **Test the connection before saving, and show the server's status.** On save the page itself sends one request to the address, and any answer counts as reachable. Opening Settings shows Connected or Server unreachable, and an address without a scheme gets `https://` added.
- **A guided switch.** Switching servers signs you out, so it says so first. While signed in you can create an account on the new server right there (name and email filled in), or say you already have one; when the switch is done and you are not signed in, the sign-in window opens by itself.
- **The account and the public profile, each on its own page.** Settings → Account is where signing in is. One page holds your current account (with a custom profile picture) and the official cloud account; the other holds the public profile — "Show me on the leaderboard", the anonymous mode, and the link to your `/u/<user id>` page. Cloud is a section of its own in the sidebar, with Server, Account & devices and Tools & sync under it.
- **Link an official cloud account.** On a self-hosted server, the account page can link an official cloud account: the password goes to the official sign-in API only, and your server stores just the official user ID. Today the link is all it keeps; "sync to the official cloud" has not shipped.
- **Bring your history along.** There are two roads, and neither needs a server upgrade. *From the official cloud:* inside the desktop app, under Settings → Account, sign in to the official cloud once and tick the devices to bring over, and the usage kept there comes to this server a day at a time. *From a file:* choose a file a desktop app saved with "Export this device" — the official app's or this app's — and the official cloud is not involved; it works on the web too. A device that already uploads to the server is left out by default, and bringing it over again only adds the days since.
- **Merge duplicate device records.** When one machine was renamed, or its history was imported, the device card on the Usage page gains a merge action: it lists what the merge would do first and acts only on confirmation, and the account total no longer counts the same usage twice. It takes a server on the 2.2.2 bundle or later.
- **Deploy a cloud of your own.** The [deployment guide](server/README.en.md) starts from an empty Linux server with Docker: the InsForge platform, this repository's application part (22 backend functions) and, if you want it, a web dashboard; two domain names and about half an hour. The instance is yours — accounts, data, leaderboard, public pages and achievements are all in it, and who may sign up is yours to say.

### The look

- **Themes: the whole interface follows.** Settings → Appearance → Theme comes with six themes — the default forest green, Sea Salt, Amber, Violet, Sakura and Graphite (the high-contrast one). The accent, the tint of the greys, the strength, transparency and blur of the liquid glass, the radius, the density and the backdrop are yours to set. A theme is one piece of JSON that can be exported and imported. Three themes ask for an achievement.
- **Liquid glass across the interface.** Beyond buttons and switches, cards, panels and dialogs are liquid glass too (it can be turned off), and the Windows and macOS apps' windows follow the transparency.
- **Light and dark.** The theme switch sits at the bottom of the sidebar, or the look follows the system. The website has one too: a switch in the header of the home page and of every public page (Compare, Themes, About), and the home page has a look for the day.
- **A sidebar you can arrange.** Under Settings → Appearance → Sidebar, hide individual pages, drag items across groups to reorder them, or reset to defaults. Three layouts switch at once: Community V2 (the default), Community V1 and Original.
- **Settings in pages.** Three groups — General, Account and Other — with sub-pages under Appearance, Usage & Limits, Cloud and About.
- **A themes page on the website.** [token.lcean.com/themes](https://token.lcean.com/themes) lists the themes that come with the app: click "Copy theme code" and paste it under Settings to wear one.

| Themes | Dark |
| --- | --- |
| ![Settings → Appearance → Theme: six themes, each with a card and a preview, and below them the accent, the tint of the greys and the liquid glass options](docs/readme/en/theme.png) | ![The same dashboard in the dark look](docs/readme/en/dashboard-dark.png) |

### The numbers

- **Date ranges.** Day, week, month, year (the last 12 months), total (from the first record on) and custom. Custom offers Today, Last 7 days, This month, This year and more, and takes a time of day as well. Spans over 92 days are read by the week, and spans over two years by the month.
- **The analysis table.** The data details on the Usage page have an Analysis table, by tool and by model, with the cache hit rate and an estimated speed, and a CSV to look at.
- **Model prices.** Settings → Model prices is a searchable pricing reference across 2,200+ models. For a model it does not know, price it as another one, enter its four rates yourself, or set a multiplier — on this device only. When tools spell one model differently (a vendor prefix, a dated suffix, another name), merge the spellings into one row below: the dashboard shows a single row that unfolds, on a click, to each spelling with its own usage and tool.
- **The Limits page.** Each connected provider is a card; providers that are not connected are hidden by default. The layout is chosen on the page — a grid, compact, or ordered by what runs out first — and the cards are dragged into order. The folders of Codex, Qoder and Qoder CN accounts on this device can be added too, each named and refreshed on its own.
- **The Sessions page.** Its table by model carries each model's speed.

### The community: leaderboard, profile page and achievements

- **An instance's own leaderboard.** The hosted instance, and every self-hosted one, has a leaderboard of its own, separate from the official one, with a column for each tool the instance uses. Click a tool to rank developers by their usage of it, and choose the table's columns.
- **The public profile.** `/u/<user ID>`: the picture, the name and the rank on a band, then four numbers and five cards. You can stay off the board, or be on it without your name.
- **Share cards and a share image.** The Share dialog has three cards — Stats, Orbit, and Neon, this fork's annual report — and the months on the cards follow the page's language. The achievements wall can be made into a picture to share.
- **Achievements.** Sixteen badges: twelve worked out from uploaded usage, which the hosted instance and the self-hosted ones work out themselves, and four worked out on each device from its own usage, which follow the account. There is a notice when one is earned or moves up a tier, and the Dashboard and the achievements page say how far the next one is. A badge can be worn as a title, with a few more shown first on the profile page. A profile page also has a badge and a card to put in a README.

![The achievements page: "Next goal" and "Make a share image" at the top, then rows of badges, each with its name and tier](docs/readme/en/achievements.png)

### Updates and About

- **Updates on your terms.** Turn update checks off, set the interval, pick Stable or Beta (pre-releases), and choose between GitHub and its Gitee mirror. On Windows, also choose whose releases to follow; see [Updates](#updates). The same page has the "Open dashboard after updates" switch, which brings the dashboard to the front once an update is installed.
- **What's new, at a glance.** When a newer release exists, a round green button appears in the sidebar. The dialog it opens sums the release up as New, Improved and Fixed, with the full notes folded below, in the page's language. The release notes of every version are under Settings → About → Updates, whether or not a newer one exists.
- **About has five pages.** The project introduction and the version (About); the update channel and every version's notes (Updates); this fork and the original side by side (Compare); every pull request this fork has proposed upstream, with its state (Pull requests); and what comes next (Roadmap).

### The website

**[token.lcean.com](https://token.lcean.com) is more than a hosted instance: it is the product's website.** The home page's header and footer lead to the rest of it:

- [What the community edition adds](https://token.lcean.com/features): the additions above, and the three ways side by side. Send people this link instead of saying it all again.
- [Themes](https://token.lcean.com/themes): the themes that come with the app, ready to copy.
- [About](https://token.lcean.com/about): what the current version brings, and how it differs from the original.

## Hosted instance

This fork runs an instance of its own, ready to use: **[token.lcean.com](https://token.lcean.com)**. It is deployed the way the [deployment guide](server/README.en.md) describes — the InsForge platform, this repository's application part and a web dashboard — operated by this fork.

- **In a browser.** Open the address above, sign up and sign in. The web page shows the usage that has been synced to this instance, so sign in to the same account from the command line or the desktop app first.
- **Point the desktop app at it.** Choose **This fork's hosted instance** from the dropdown under Settings → Cloud; the address and anon key are filled in for you. Saving signs you out; sign in again on the new server, or create the account in the guide that comes with the switch. The command line has no such choice and uses environment variables: `TOKENTRACKER_INSFORGE_BASE_URL=https://token-api.lcean.com` and `TOKENTRACKER_INSFORGE_ANON_KEY=anon_79c2466a4c5e1056782103762bd223554bf33be1`. The anon key is the instance's public access credential. It is part of the public web page anyway, not a secret.
- **Where the data is.** Usage records are still parsed on your own computer. Only usage data (token counts, timestamps, models, cost) is synced to the instance after you sign in, never the conversation.

The instance is run by the maintainer as an individual; its address and whether sign-up is open may change. To deploy your own, follow the [deployment guide](server/README.en.md) from the top; those steps were walked through from a clean environment, and the client is filled in the same way.

## Download

| Platform | How to get it |
| --- | --- |
| Windows | `TokenTracker-Setup.exe` from [Releases](https://github.com/LceAn/TokenTracker/releases). It does not need administrator rights. |
| macOS | `TokenTrackerBar.dmg` from the same Release: universal (Apple silicon and Intel); drag it to Applications. |
| Linux | `TokenTracker-linux-x86_64.AppImage` (`chmod +x` and run), `.deb` (Debian / Ubuntu) or `.rpm` (Fedora / RHEL), all from the same Release. |

The macOS app is ad-hoc signed, the same as the official release: macOS blocks the first launch, and you open it from System Settings → Privacy & Security with "Open Anyway".

The npm and Homebrew packages are the official release and do not include the additions above.

### Updates

| Platform | When a newer release exists |
| --- | --- |
| Windows | Built-in updates that follow the channel chosen below. Whether to update automatically, and how often to check, is under Settings → About → Updates. |
| macOS | The app's own update check follows this fork's releases (from 2.2.1 on): after "Update in the app", the app downloads and installs this fork's DMG itself. |
| Linux | No update check; download the new package from [Releases](https://github.com/LceAn/TokenTracker/releases). |

On all three platforms the dashboard points this fork's new releases out: the round green button appears in the sidebar, and opens the What's new dialog.

**The update channel on Windows**, under Settings → About → Updates:

- **Community fork** (the default): follows this fork's releases.
- **Official release**: follows the upstream releases. The next update then replaces the fork with the official version, which removes the additions above. You are always asked to confirm first; it never switches on its own in the background. Once you are on the official release, the official app has no such option — to come back, run this fork's installer again.
- **Custom…**: follows the releases of a GitHub repository you name. An update is offered only when its version is higher; the download must live under that repository's Releases and come with a `SHA256SUMS` file. Like the other two, it never installs on its own.

The 2.2.0 and earlier macOS apps still follow the upstream releases, so "Check for updates" wrongly calls them the latest. For those, download the DMG once by hand from [Releases](https://github.com/LceAn/TokenTracker/releases); in-app updates work from there.

## Proposed upstream

The changes are kept in a form that can go back upstream. These have been proposed:

| Change | Upstream PR | State |
| --- | --- | --- |
| Switching the backend, the connection test, the confirmation before switching, the server status | [#1082](https://github.com/xiufengsun/TokenTracker/pull/1082), [#1084](https://github.com/xiufengsun/TokenTracker/pull/1084), [#1085](https://github.com/xiufengsun/TokenTracker/pull/1085), [#1086](https://github.com/xiufengsun/TokenTracker/pull/1086) | Merged on 2026-12-13, in upstream v1.5.56 |
| T3 Code's own `T3CODE_HOME` | [#1195](https://github.com/xiufengsun/TokenTracker/pull/1195) | Merged on 2026-11-30 |
| The About page | [#1081](https://github.com/xiufengsun/TokenTracker/pull/1081) | Closed without a merge |
| A message when Cursor's usage export cannot be read | [#1196](https://github.com/xiufengsun/TokenTracker/pull/1196) | Closed without a merge |
| pi sessions billed by backend | [#1197](https://github.com/xiufengsun/TokenTracker/pull/1197) | Closed without a merge |
| The Cloud card's title size | [#1079](https://github.com/xiufengsun/TokenTracker/pull/1079) | Closed without a merge |

For the current state, see the Pull requests page under Settings → About, or the PR pages upstream.

## Repository layout

```
desktop/   the desktop app: local collection, the local server, the dashboard, and the Windows / macOS / Linux hosts
server/    the server: the cloud you can deploy yourself (installer, database schema, Cloudflare Worker); the guide is server/README.en.md
docs/      the pictures this fork's README shows
```

## How it is maintained

- **Upstream is the baseline.** `main` = upstream `main` + the additions above. Upstream is synced once a week; each sync is one merge commit titled `chore(fork): sync upstream vX.Y.Z`, so the commit log shows which upstream version the fork includes.
- **It numbers its own releases.** From `2.0.0` on the fork numbers its releases itself; the numbers do not correspond to upstream's. Each version's heading names the upstream version it is based on — see the [changelog](CHANGELOG.md).
- **Changes stay in a form that can go back upstream.** Once upstream merges the matching PR, the next sync brings it in as upstream code and the fork stops carrying it separately.

Step by step: [CONTRIBUTING.md](CONTRIBUTING.md).

## More documents

| To know | See |
| --- | --- |
| What each version changed | [CHANGELOG.md](CHANGELOG.md) |
| What comes next | [ROADMAP.md](ROADMAP.md) |
| How to deploy a cloud of your own | [server/README.en.md](server/README.en.md) |
| How to develop, sync upstream and release | [CONTRIBUTING.md](CONTRIBUTING.md) |

## Feedback

Usage questions, deployment problems and suggestions are welcome as [issues](https://github.com/LceAn/TokenTracker/issues) in this repository. Please never paste tokens, secrets or anon keys into an issue, except for the hosted instance's public anon key, which is public anyway.

Why this fork exists and what it can do today: see the pinned announcement among the repository's issues. What comes next: [ROADMAP.md](ROADMAP.md) is the record.

## License

MIT License. The upstream copyright notice is preserved in full in [LICENSE](LICENSE); additions in this fork are released under the same license. The license notices of third-party dependencies are in [desktop/THIRD_PARTY_NOTICES.md](desktop/THIRD_PARTY_NOTICES.md).

Thanks to the original author @xiufengsun and every upstream contributor. This fork is built entirely on their work.
