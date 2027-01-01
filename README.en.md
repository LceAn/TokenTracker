# Token Tracker Community Edition

[简体中文](README.md) · **English**　｜　[Product tour](https://token.lcean.com/features) · [Download](https://github.com/LceAn/TokenTracker/releases/latest) · [Theme market](https://token.lcean.com/themes) · [Community](https://token.lcean.com/community) · [Self-host](server/PACKAGE.en.md)

**How many tokens did Claude Code and Codex use this month? Which project cost the most?** Token Tracker reads usage records on your computer from tools such as Claude Code, Codex, Cursor and Gemini CLI. One dashboard shows usage and estimated cost by tool, model and time period.

Start on one computer without an account. To sync devices, choose the [community site](https://token.lcean.com) or run your own server. You can also open the studio in your browser and design a focus timer, a menu bar or a little pixel cat.

[Desktop v2.2.13](https://github.com/LceAn/TokenTracker/releases/tag/v2.2.13)　·　[Server 2027.01.01.2](server/VERSION)　·　[MIT](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/en/dashboard-dark.png">
  <img src="docs/readme/en/dashboard-light.png" alt="Community desktop dashboard with the model breakdown and activity heatmap on the left and monthly tokens, estimated cost and daily usage on the right.">
</picture>

*Desktop v2.2.13 with sample data. Estimates use recorded activity and reference prices. Check the provider’s invoice for actual charges.*

## Start on one computer

1. Install the community build for your platform. Launch it and use your AI tools as usual.
2. Open the lightning icon in the system tray or macOS menu bar. In **Tokens**, pick a day, week, month, year, all time or a custom range.
3. Find a busy day in the daily breakdown. Check project usage to see where the tokens went, then compare cache hit rates across tools and models in the analysis view.

| Platform | Downloads | Which one to use |
| --- | --- | --- |
| Windows x64 | [Installer](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-Setup.exe) · [Portable ZIP](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-win-x64.zip) | Use `TokenTracker-Setup.exe` for a per-user installation |
| macOS | [TokenTrackerBar.dmg](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTrackerBar.dmg) | Universal build for Apple silicon and Intel. Drag the app to Applications. The community build is ad hoc signed |
| Linux x86_64 | [AppImage](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-linux-x86_64.AppImage) · [DEB](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-linux-x86_64.deb) · [RPM](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-linux-x86_64.rpm) | Make the AppImage executable, or use the package for your distribution |

[All releases](https://github.com/LceAn/TokenTracker/releases) · [Latest SHA256SUMS](https://github.com/LceAn/TokenTracker/releases/latest/download/SHA256SUMS). The built-in updater selects `TokenTracker-Dashboard-*` and `TokenTracker-Update-*` automatically. The upstream project maintains the npm and Homebrew distributions.

<details>
<summary>Updates, pricing and troubleshooting</summary>

- **What’s new?** v2.2.13 adds Reset Radar to navigation, updates time-based Gemini Flash and Hunyuan prices, and fixes missing Pi usage. See the [changelog](CHANGELOG.md).
- **How do I update?** On Windows, check Settings → About → Updates and keep the community channel selected. macOS supports in-app updates. For 2.2.0 and earlier, install the latest DMG manually once. Linux packages are available on the release page.
- **Why does my estimate differ from my bill?** Check the date range, model aliases and cached tokens. Model pricing in Settings lets you review prices and set local rates or multipliers. Subscriptions and negotiated rates can change the final charge.
- **Different names for one model?** Group aliases in model pricing. Expand the combined row to inspect the usage from each source.
- **No records yet?** Check that the tool has written a usage record and that the current date range includes it. The web dashboard only shows records synced or imported into the selected instance.

</details>

## Design your workspace

Pick a category in the [theme market](https://token.lcean.com/themes) to edit one component. Check other components under the preview to include them in the same design. **Try a preset** changes only the active component. Anyone can browse, edit, download and share links.

[![The theme market with a window cat, a timer, component filters and starter designs.](docs/readme/en/market.png)](https://token.lcean.com/themes)

| Open a starter | What you can change |
| --- | --- |
| [Interface · Fern garden](https://token.lcean.com/themes?starter=garden&part=dashboard) | Light and dark palettes, type, scale, card depth, borders, corners, glass and backdrop |
| [Widget · Lilac postcard](https://token.lcean.com/themes?starter=postcard&part=widget) | A week calendar, local clock with optional seconds, focus timer or quota sample. Choose a wide or square layout, material and progress style |
| [Menu bar · Window cat](https://token.lcean.com/themes?starter=window-cat&part=menubar) | Two display slots, icon, alignment, separator and material. Choose one to four site shortcuts in your preferred order |
| [Pet · Blue orbit](https://token.lcean.com/themes?starter=orbit&part=pet) | Pick a built-in character or draw on a 12 × 12 grid. Set four colors, size and motion |

**Combine two designs.** Open the [cat menu bar](https://token.lcean.com/themes?starter=window-cat&part=menubar), check **Widget**, choose **Warm embers** and set the focus duration to 35 minutes. Select **Pin to site** to start the timer. Pins stay in this browser. Reloading resets the timer. The clock and calendar use local time. Usage, quota and cost in the web previews are examples.

<details>
<summary>See the menu bar and calendar editors</summary>

![A menu bar preview with three shortcuts, two display slots and icon settings](docs/readme/en/menu.png)

![A square calendar widget in the live editor](docs/readme/en/widget.png)

</details>

- **Send it to a friend.** Select **Share via link**. Recipients can preview, remix or download the design. Anyone with the link can read the included components, description and credits. A JSON file also works.
- **Publish to the community.** Sign in and confirm publication. People can search, save, download and remix with attribution. Authors can withdraw a listing. Independent links and downloaded files remain usable.
- **Use it on desktop.** The web studio combines four components in `tt-pack/v1`. For desktop v2.2.13, select **Download colors only** and import the `tt-theme/v1` file in Settings → Appearance → Theme. Pinned web tools and shortcut menus run in the browser.

[Five importable examples and API reference (Chinese)](docs/theme-packs.md) · [Complete Window cat JSON](desktop/dashboard/src/content/themes/window-cat.json) · [Sharing guidelines](https://token.lcean.com/community#guidelines)

## Accounts, sync and visibility

| Goal | Where to start |
| --- | --- |
| Track one computer | Use the desktop app locally without an account |
| Sync several devices | Choose the same instance under Settings → Cloud on each device, sign in with the same account and open the [personal dashboard](https://token.lcean.com/dashboard) |
| Bring existing history | Import from the original cloud or an export file under Settings → Account. Review the merge preview for duplicate devices |
| Share progress | Manage visibility and anonymity under public profile settings. View the [public leaderboard](https://token.lcean.com/leaderboard) |
| Manage your own data | Deploy Server and enter its API address and public anon key in the client |

The [product tour](https://token.lcean.com/features), [about page](https://token.lcean.com/about), theme market, community, public leaderboard and [self-hosting guide](https://token.lcean.com/self-host) are open to visitors. The personal dashboard, syncing, publishing and saving favorites require sign-in. Each instance manages its own accounts and data. Sign in again when switching instances.

Usage records are parsed locally. With sync enabled, your selected instance receives usage data such as timestamps, tools, models, token counts and cost. Usage sync excludes conversation text. Check the author, description and credit fields for private information before sharing. [Privacy](https://token.lcean.com/privacy.html)

## Run your own Server

Server has its own version and upgrade path. It includes the public website, personal dashboard, 24 backend functions, database installation and migration scripts, and a separately installable sign-in tool. You need an InsForge instance and HTTPS endpoints. Email sign-in follows your instance settings. Site owners can register Google, GitHub and Microsoft apps and configure their callbacks.

**To get the current studio**, build from this repository’s main branch. The `TokenTracker-server-2.2.13.zip` attached to desktop v2.2.13 contains the server code from that release. Start from a clean checkout with Git and Node.js 24.

```sh
git clone https://github.com/LceAn/TokenTracker.git
cd TokenTracker
npm --prefix desktop ci
npm --prefix desktop/dashboard ci
node server/self-host/package.cjs ../dist-server
```

The build writes `TokenTracker-Server-*.tar.gz`, `TokenTracker-Signin-*.tgz` and matching SHA-256 files to `../dist-server`. Use the full installation for a new instance. Instances at step 22, 23 or 25 can upgrade the theme service separately while preserving designs, favorites and links.

[Installation and upgrades](server/PACKAGE.en.md) · [Platform setup](server/README.en.md) · [Third-party sign-in](server/SIGNIN.md) · [Security and recovery](server/SECURITY.md)

## Contribute

This free community fork is maintained by [@LceAn](https://github.com/LceAn). It builds on [TokenTracker by @xiufengsun](https://github.com/xiufengsun/TokenTracker), including the local collectors, dashboard and cross-platform clients. This branch focuses on a choice of sync services, self-hosting and a shared design studio. It builds and releases independently.

- [Report an issue](https://github.com/LceAn/TokenTracker/issues) with your OS, version, reproduction steps and redacted screenshots. Keep tokens, keys and session records private.
- [Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Desktop source](desktop/) · [Server source](server/) · [About this fork](FORK.md)
- [MIT license](LICENSE) · [Third-party notices](desktop/THIRD_PARTY_NOTICES.md). The upstream copyright notice is preserved.
