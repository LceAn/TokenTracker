<div align="center">
  <img src="desktop/dashboard/public/app-icon.png" width="94" height="94" alt="DuneTally sunset and dune icon">
  <h1>DuneTally</h1>
  <p><strong>See what your AI coding tools use and what that usage costs, right on your desktop.</strong></p>
  <p><a href="README.md">简体中文</a> · English</p>
  <p><a href="https://github.com/LceAn/DuneTally/releases/latest"><strong>Download</strong></a>　·　<a href="https://token.lcean.com">Web app</a>　·　<a href="https://token.lcean.com/themes">Theme studio</a>　·　<a href="server/PACKAGE.en.md">Self-host</a>　·　<a href="CHANGELOG.md">Changelog</a></p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/en/dashboard-dark.png">
  <img src="docs/readme/en/dashboard-light.png" width="100%" alt="DuneTally 3.0.0 with the Warm Sand backdrop, model cards, daily totals, activity heatmap and trend.">
</picture>

<p align="center"><sub>Warm Sand · Demo data　/　Desktop source <a href="desktop/FORK_VERSION">3.0.0</a>　/　Server source <a href="server/VERSION">3.0.0</a>　/　<a href="LICENSE">MIT</a></sub></p>

How many tokens did you spend in Claude Code and Codex this month? Which project drove yesterday’s spike? DuneTally brings together local usage records from Claude Code, Codex, Cursor, Gemini CLI and other coding tools. Choose a date range and trace the total back to a tool, a model or a day’s input, output, cache and reasoning tokens.

**Local tracking works without an account.** To combine computers, connect to a hosted instance or your own DuneTally Server. Costs are estimates based on usage and reference prices. Check your provider’s bill for actual charges.

## Install and update

[Latest published builds](https://github.com/LceAn/DuneTally/releases/latest) · [All releases](https://github.com/LceAn/DuneTally/releases) · [SHA256SUMS](https://github.com/LceAn/DuneTally/releases/latest/download/SHA256SUMS)

The screenshots show the current source tree. Check the release page for the available version. These filenames apply from 3.0 onward. Earlier releases retain their original names.

| Platform | Package |
| --- | --- |
| Windows x64 | Install `DuneTally-Setup.exe` for the current user or unpack `DuneTally-win-x64.zip` and run `DuneTally.exe` |
| macOS | Open `DuneTally.dmg` and drag the app to Applications. The universal build for Apple silicon and Intel is ad-hoc signed |
| Linux x86_64 | Choose AppImage, DEB for Debian / Ubuntu, or RPM for Fedora / RHEL |

Upgrading from 2.x keeps the data directory and update channel. On Windows, go to Settings → About → Updates. The first upgrade to 3.0 requires a restart of the desktop app. The updater also uses compatibility files under legacy names. For manual installation, choose one package from the table. On Linux, [review the DEB or RPM upgrade](desktop/TokenTrackerLinux/README.md#install) from `token-tracker` to `dune-tally`.

## Follow usage from a trend to a single day

- **Find a spike.** Switch between daily, weekly, monthly, yearly and custom ranges. Read the 2D or 3D heatmap, open a tool’s model breakdown, then check daily details, projects and analytics.
- **Organize records.** Rename devices and models, preview a group and merge multiple labels for the same device or model.
- **Make it yours.** In Settings → Appearance, preview six navigation layouts and combine Standard or Material with your choice of background and glass. Keep just the tool logos or add percentages, tokens, costs and bars.

<details>
<summary>Preview tool cards and navigation layouts</summary>

![Live tool card preview with logos only and controls for individual metrics](docs/readme/en/logos.png)

![Six sidebar layout previews and icon color choices](docs/readme/en/sidebar.png)

</details>

## Keep a metric on your desktop

Open a floating widget from the Windows system tray. Choose limits, summary, trends, heatmap, top models, active days, clock, calendar or a focus timer. Compact, standard, wide and square sizes are available. Set tray metrics, click behavior and reset notifications separately. On macOS, start from the menu bar.

![Windows tray and widget settings with a wide Warm Sand heatmap of the past 90 days](docs/readme/en/widgets.png)

Try a [garden palette](https://token.lcean.com/themes?starter=garden&part=dashboard), [weekly calendar](https://token.lcean.com/themes?starter=postcard&part=widget), [window cat menu bar](https://token.lcean.com/themes?starter=window-cat&part=menubar) or [orbital pet](https://token.lcean.com/themes?starter=orbit&part=pet) in the [theme studio](https://token.lcean.com/themes). Combine templates, pin a preview in the browser, export JSON or share a remix link. A link includes the design, description and attribution, so review them before sharing.

[Theme format and examples](docs/theme-packs.md) · [Window cat pack](desktop/dashboard/src/content/themes/window-cat.json) · [Community](https://token.lcean.com/community)

## Sync and leaderboards

| Goal | Where to start |
| --- | --- |
| Combine computers | Choose the same instance in Settings → Cloud. Sign in to one account, enable sync and open the [dashboard](https://token.lcean.com/dashboard) |
| Move existing history | Import from a previous instance or export file in Settings → Account. Check duplicate devices and the merge preview before confirming |
| Join the [leaderboard](https://token.lcean.com/leaderboard) | Choose public visibility and anonymity in account settings. Filter by period and tool, customize columns and row density, or enter presentation mode |

<details>
<summary>See the tool and developer rankings in Warm Sand</summary>

![Filtered leaderboard with compact rows and relative usage bars](docs/readme/en/ranking.png)

</details>

When sync is enabled, the selected instance receives usage records such as timestamps, tools, models, token counts and costs. Usage sync excludes conversation text. Each instance manages accounts and data separately. Sign in again after switching instances. [Privacy](https://token.lcean.com/privacy.html)

## DuneTally Server

The server ships independently. It includes the web app, dashboard, theme marketplace, leaderboard, backend functions and database upgrade scripts. Deployment requires an InsForge instance and HTTPS. Existing installations can upgrade incrementally and retain designs, favorites and links.

<details>
<summary>Build the server and sign-in tool from source</summary>

With Git and Node.js 24 installed, run these commands in a fresh working directory.

```sh
git clone https://github.com/LceAn/DuneTally.git
cd DuneTally
npm --prefix desktop ci
npm --prefix desktop/dashboard ci
node server/self-host/package.cjs ../dist-server
```

The `../dist-server` directory will contain `DuneTally-Server-*.tar.gz`, `DuneTally-Signin-*.tgz` and their SHA-256 checksums. Instance owners can configure GitHub, Google and Microsoft sign-in as needed.

</details>

[Install or upgrade](server/PACKAGE.en.md) · [Platform setup](server/README.en.md) · [Sign-in](server/SIGNIN.md) · [Security and backups](server/SECURITY.md)

## Contribute

[Issues](https://github.com/LceAn/DuneTally/issues) · [Development guide](CONTRIBUTING.md#english) · [Roadmap](ROADMAP.md#english) · [Vector logo](desktop/dashboard/public/brand-mark.svg)

Maintained by [@LceAn](https://github.com/LceAn), DuneTally builds on [TokenTracker by @xiufengsun](https://github.com/xiufengsun/TokenTracker) under the [MIT license](LICENSE).
