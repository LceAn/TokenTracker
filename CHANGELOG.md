# 更新日志 · Changelog

每个版本一节，新的在上。节内中英双语：中文在前，单独一行 `---`，英文在后。发版时用 `node desktop/scripts/ops/changelog.cjs release-body <版本>` 把一节输出成 GitHub Release 的正文；仪表盘的「更新内容」页读的也是这个文件，所以一个版本的变化要写在「这一版有什么」下面，按「新增 / 改进 / 修复」分组。维护规则见 [CONTRIBUTING.md](CONTRIBUTING.md)，接下来要做什么见 [ROADMAP.md](ROADMAP.md)。

One section per release, newest first. A section is bilingual: Chinese first, a line holding only `---`, then English. `node desktop/scripts/ops/changelog.cjs release-body <version>` prints a section as the GitHub Release body, and the dashboard's What's new page reads this file too, so a version's changes go under "这一版有什么" / "Changes in this release", grouped as 新增 / 改进 / 修复 (Added / Improved / Fixed). How to maintain it is in [CONTRIBUTING.md](CONTRIBUTING.md); what comes next is in [ROADMAP.md](ROADMAP.md).

DuneTally（砂记）基于 [@xiufengsun 的 TokenTracker](https://github.com/xiufengsun/TokenTracker) 二次开发，遵循 [MIT](LICENSE) 许可。

## [未发布]

## [3.0.0] — 2027-01-02 · 上游 v1.5.77

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v3.0.0

### 这一版有什么

#### 新增

- 桌面应用更名为 DuneTally（砂记）。沙丘和落日组成的新图标会出现在安装器、桌面、托盘和网页中。桌面端与 DuneTally Server 从 3.0.0 起分别维护版本。
- Windows 可以从托盘打开悬浮小组件，在用量、费用、额度、热力图、时钟、周历和专注计时等视图间切换。支持调整尺寸、配色、点击行为和额度重置提醒。
- 模型卡片支持实时预览，可以只保留工具图标，也可以分别调整信息密度、数值、占比和用量条。侧边栏新增聚焦、图标栏和网格等布局。

#### 改进

- 在「设置 → 外观」分别选择界面风格、玻璃材质和背景。Material 桌面也能搭配暖砂背景和半透明面板。
- 重新整理菜单栏与小组件、排行榜和设置页面。用量页的时间范围统一控制热力图和每日明细，设备和模型都可命名、合并。
- 网页工作坊支持组合界面、菜单栏、小组件和桌宠，在浏览器里预览、固定、分享和改作。自建服务保留已有安装步骤、作品与收藏。

#### 修复

- 修正窄窗口下每日明细和小组件的内容对齐。切换侧边栏布局、背景和卡片样式时保留各自设置。
- Windows 沿用旧版数据目录和更新识别方式。首次从 2.x 升级需要更新桌面程序，手动安装请选择 DuneTally-Setup.exe。

---

### Changes in this release

#### Added

- DuneTally brings a new sunset and dune icon to the installer, desktop, tray and web. DuneTally Desktop and DuneTally Server start at 3.0.0 and can ship independently.
- Open a floating widget from the Windows tray. Switch between usage, cost, limits, heatmap, clock, calendar and focus views. Choose a size, palette, click action and reset alerts.
- Preview model cards as you edit them. Keep tool icons only or choose the density, values, shares and bars to display. New sidebar options include focus, icon rail and grid layouts.

#### Improved

- Choose the interface style, glass and background independently in Settings → Appearance. Material desktop works with translucent panels and the warm sand backdrop.
- Refreshed the menu bar and widgets page, leaderboard and settings. One date range controls both the heatmap and daily details. Models and devices can be renamed and grouped.
- Combine interface styles, menu bars, widgets and pets in the web studio. Preview, pin, share and remix designs. Server upgrades retain existing installation steps, designs and favorites.

#### Fixed

- Corrected alignment in daily details and widgets at small sizes. Sidebar, background and model card preferences are retained when switching layouts.
- Windows keeps existing data and recognizes previous installations. The first update from 2.x includes the desktop host. For a manual installation use DuneTally-Setup.exe.

## [2.2.13] — 2027-01-01 · 上游 v1.5.77

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.13

### 这一版有什么

#### 新增

- 新增美团 LongCat-2.5、腾讯混元 Hy4.1 Flash、Grok 5 Beta 和 Grok 5 Beta 576k 的计价。
- 在侧栏或快捷命令中打开「重置雷达」，查看 Codex、Claude 和 Antigravity 的额度重置信号。三种侧栏布局均保留原有排序和隐藏设置。

#### 改进

- 多个来源接力同步时，程序会复用格式正确的用量记录键，减少没有新增记录时的处理时间。旧格式记录仍可正常读取。
- Windows 本次更新包含本地服务。通过 GitHub 更新时，兼容的 2.2.11 和 2.2.12 会优先下载小型更新包，点击「重启以更新」后生效。手动安装请选择 `TokenTracker-Setup.exe`。

#### 修复

- 腾讯混元 Hy4 和 Hy4-Agent 的五折价格延续至北京时间 2027 年 3 月 31 日结束。跨过调价时间的会话按实际用量时间计算，包括使用模型别名时的缓存写入费用。
- Gemini 3.6、3.7、3.8 Flash 按用量发生时间计价。跨越 2027 年 1 月 1 日零时（UTC）的会话分段计算，使用自定义别名或倍率时也保留历史价格。
- Pi 的上下文压缩、分支摘要和额外用量记录计入统计。没有周额度的 Kimi 套餐现在显示月额度。
- 切换自建服务账号时，优先使用当前账号的排行榜昵称。服务没有昵称接口时使用个人资料名称或邮箱前缀。
- macOS 仪表盘在内容显示后结束加载，菜单栏和灵动岛加入渐进式玻璃效果。

---

### Changes in this release

#### Added

- Added rates for Meituan LongCat-2.5, Tencent Hunyuan Hy4.1 Flash, Grok 5 Beta and Grok 5 Beta 576k.
- Open Reset Radar from the sidebar or command palette to check reset signals for Codex, Claude and Antigravity. All three sidebar layouts keep saved page order and visibility.

#### Improved

- Syncs across multiple sources reuse existing usage keys to reduce processing time when nothing has changed. Older records remain readable.
- This Windows update includes a new local service. Compatible 2.2.11 and 2.2.12 installations updating through GitHub prefer a smaller download. Choose “Restart to update” to apply it. For manual installation, use `TokenTracker-Setup.exe`.

#### Fixed

- Tencent Hy4 and Hy4-Agent keep their 50% discount through March 31, 2027 in Beijing time. Sessions spanning the change use the rate in effect for each usage period, including cache writes under model aliases.
- Gemini 3.6, 3.7 and 3.8 Flash use the rates in effect at the time of usage. Sessions spanning midnight UTC on January 1, 2027 keep both rates, including for custom aliases and multipliers.
- Pi usage includes context compaction, branch summaries and additional usage records. Kimi plans without a weekly quota show the monthly quota.
- When switching accounts on a self-hosted instance, the new account's leaderboard name takes precedence. If the instance has no public name, the profile name or email prefix is shown.
- On macOS the loading screen closes when dashboard content appears. The menu bar and Dynamic Island gain progressive glass effects.

## [2.2.12] — 2027-01-01 · 上游 v1.5.72

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.12

### 这一版有什么

#### 新增

- **暖砂背景。** 在「设置 → 外观 → 玻璃与背景」选择暖砂，浅色下是奶油白和橙金色，深色下是炭灰和铜色。首次使用默认启用暖砂，已保存的背景选择继续生效。
- **用量页布局和卡片样式。** 在外观设置里可把时间范围移到页顶，也可以保留原版。工具和模型卡片可选标准、紧凑或列表样式。
- **模型改名与合并。** 在用量页展开模型列表，即可给模型设置本机显示名，或把不同名称的模型合并统计。

#### 改进

- **热力图跟随时间范围。** 2D 日历与 3D 视图使用相同的时间范围。切换日期时，热力图和统计摘要一起更新。
- **桌面玻璃效果。** 侧栏、底部工具区和卡片透出连续的背景。列表和表头的底色更厚，便于阅读。
- **Windows 热更新。** 从兼容的社区版 2.2.11 通过 GitHub 渠道更新时，客户端会优先下载界面包。确认后刷新界面即可，托盘程序继续运行。手动安装请选择 `TokenTracker-Setup.exe`。

#### 修复

- 修正每日明细中表头、排序箭头与数据列的错位，改善窄窗口下的表格滚动。

---

### Changes in this release

#### Added

- **Dunes backdrop.** Choose it in Settings → Appearance → Glass and backdrop. It pairs cream and amber in light mode with charcoal and copper in dark mode. New profiles start with Dunes. Saved backdrop choices remain in effect.
- **Usage layout and card density.** Move the time range to the top of the page or keep the original layout. Choose standard, compact or list views for tool and model cards.
- **Model names and groups.** Expand the model list in Usage to set a local display name or combine usage under a single model.

#### Improved

- **Heatmaps follow the date range.** The 2D calendar, 3D view and summary now update together when you change the date range.
- **Desktop glass.** The wallpaper flows behind the sidebar, bottom controls and cards. Lists and table headings have a stronger tint for readability.
- **Windows dashboard update.** Compatible community edition 2.2.11 installations updating through GitHub will prefer the dashboard package. Confirm to refresh the interface while the tray app keeps running. For a manual installation, use `TokenTracker-Setup.exe`.

#### Fixed

- Aligned the daily table headings, sort arrows and data columns and improved scrolling in narrow windows.

## [2.2.11] — 2026-12-31 · 上游 v1.5.72

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.11

### 这一版有什么

#### 新增

- **可选的 Material 桌面风格。** 在「设置 → 外观 → 主题」选择「Material 桌面」，用图标下带短标签的窄导航和实色卡片，搭配喜欢的配色。切回「标准」即可恢复原来的玻璃和背景设置。
- **搜索设置。** 在设置页按 `/` 输入关键词，按回车直达匹配的子页。设置分为「通用」「用量与数据」「账号与连接」「其他」四组，窄窗口也可以直接选分类。
- **热力图支持放大和键盘浏览。** 卡片直接显示活跃天数和单日峰值，在 2D 日历中用方向键逐日、逐周查看用量和模型占比。窗口变窄时日历分两排显示。3D 图可直接拖动旋转，单击放大。两种视图共用四套配色，并记住上次的选择。

#### 改进

- **Windows 更新下载更小。** 从旧版本升级到 2.2.11 仍需完整安装包。此后从 GitHub 更新时，如果只有界面变化且版本兼容，点击「刷新界面以更新」即可生效；需要重启时也会优先复用本机运行环境。更新窗口会显示小包和完整包的大小。手动安装请选 `TokenTracker-Setup.exe`，文件名带长串标识的两个小包由客户端自动选择。
- **用量页更适合窄窗口。** 点开单独一行的「全部」即可比较跨工具的模型用量。工具卡片按窗口宽度换行，完整的 Token 总数自动缩放。横向滚动每日明细时日期固定在左侧，当前排序列也有标记。
- **外观设置可直接预览。** 在配色旁切换浅色和深色，单独调整玻璃与背景，选择数字格式时即时查看 Token 数值示例。
- **液态玻璃下的选中项更清晰。** 侧栏、卡片和菜单更容易分辨。排行榜突出显示自己的行，横向滚动时固定列保持实色。会话、限额和 Skills 页面也更新了空白状态。

#### 修复

- 在价格表加载期间切换设置再返回，模型价格不再一直显示加载中。窄屏下，输入、输出和缓存读取价格显示在模型名称下方。
- 侧栏折叠后，账号菜单不再被窗口边缘截断，键盘焦点也更容易看清。

---

### Changes in this release

#### Added

- **Optional Material desktop style.** Choose Material desktop in Settings → Appearance → Theme for a narrow rail with labels below the icons and solid cards. Pair it with any palette. Switch back to Standard to restore your glass and background settings.
- **Settings search.** Press `/` in Settings, type a keyword and press Enter to open a matching page. Four groups organize the settings, with a category picker for narrow windows.
- **Expandable heatmaps and keyboard navigation.** The card shows active days and peak daily usage. Use the arrow keys in the 2D calendar to inspect daily usage and model shares by day or week. The calendar splits into two rows in narrow windows. Drag the 3D chart to rotate it or click to expand. Both views remember the same choice of four palettes.

#### Improved

- **Smaller Windows updates.** Upgrading from an older version to 2.2.11 still requires the full installer. For subsequent updates from GitHub, apply compatible dashboard-only changes with a refresh. Updates that need a restart can reuse installed runtimes. The update dialog shows both download sizes. For manual installation use `TokenTracker-Setup.exe`. The two packages with long identifiers in their names are for the updater only.
- **Usage adapts to narrower windows.** Open the All row to compare models across tools. Tool cards wrap, and long token totals scale to fit. The daily table keeps dates visible while scrolling sideways and marks the sorted column.
- **Appearance previews.** Switch light and dark mode next to the palette, adjust glass and backgrounds on their own page, and preview token number formats as you choose them.
- **Clearer selections in Liquid Glass.** The sidebar, cards and menus have clearer contrast. The leaderboard highlights your row and keeps pinned columns opaque. Sessions, Limits and Skills have updated empty states.

#### Fixed

- Leaving the price table before it loads and returning no longer leaves it stuck loading. On narrow screens, input, output and cache read prices sit below each model name.
- Collapsing the sidebar no longer cuts off the account menu. Keyboard focus is easier to see on its entries.

## [2.2.10] — 2026-12-30 · 上游 v1.5.72

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.10

### 这一版有什么

#### 修复

- **桌面端的侧边栏里又有「排行榜」了。** 2.2.8 同步上游 v1.5.72 时，上游把「排行榜」入口改成只在官方后端显示——自部署的服务器没有公开排行榜。本分支的托管实例（token-api.lcean.com）不是官方后端，于是桌面端把它当成自部署服务器，侧边栏里少了「排行榜」这一项，两套社区版样式和原版样式都是如此。现在所有实例都显示「排行榜」；服务器没有排行榜函数的，打开页面会看到「排行榜暂时不可用」。网页版下次构建后也是这一版。
- **社区版 V1 的账号菜单不再弹到窗口外面。** V1 把账号移到了侧边栏顶部，但账号点开的菜单（个人主页、成就、设置）还是按原来的位置从账号上方展开，于是跑到了窗口上边之外，点不到。现在菜单会先量一下账号上下各有多少空间：下面够了就向下展开，下面不够才向上，和账号在侧边栏的哪一头无关。

---

### Changes in this release

#### Fixed

- **The desktop sidebar lists the leaderboard again.** In the v1.5.72 sync (2.2.8), upstream made the Leaderboard entry show only on the official backend — a self-hosted server has no public leaderboard. This fork's hosted instance (token-api.lcean.com) is not an official backend, so the desktop app took it for a self-hosted server and lost the Leaderboard entry, in both community layouts and the original one. The leaderboard is listed on every instance now; a server without the leaderboard functions shows "Leaderboard is temporarily unavailable" on the page. The hosted web page takes this with its next build.
- **The account menu in Community V1 no longer opens outside the window.** V1 moved the account to the top of the sidebar, but the menu it opens (profile, achievements, settings) still unfolded upward from the account as it did at the bottom, so it landed above the top of the window where nothing could be clicked. The menu now measures the room above and below the account when it opens: downward when there is room below, upward only when there is not, wherever the account stands in the sidebar.

## [2.2.9] — 2026-12-29 · 上游 v1.5.72

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.9

### 这一版有什么

#### 改进

- **社区版 V1 侧边栏换了一种排法，和 V2 一眼就分得开。** 两套社区版样式原来只差更新按钮：V1 是带版本号的小胶囊，V2 是绿色圆钮；其余一模一样，没有更新时完全看不出选的是哪一套。现在两套是上下对调的两面。社区版 V2 不变：品牌在左上，Star 在旁边，有新版本时下面一颗绿色圆钮；底部一行是账号、收起和主题。社区版 V1 反过来：账号和收起按钮在顶部（账号点开仍是原来的菜单：个人主页、成就、设置），页面在中间，品牌在底部收尾；品牌下面一行是 Star、一枚带版本号的更新胶囊和主题切换，收起侧边栏后只剩图标和箭头。手机上的抽屉也按各自的排法画。默认仍是社区版 V2，设置 → 外观 → 侧边栏里随时切换，两套的功能一样。

---

### Changes in this release

#### Improved

- **Community V1 sidebar turned the other way up, so it no longer looks like V2.** The two community layouts differed only in the update button — V1 a small pill naming the version, V2 a green round button — and the rest was the same, so with no update to install there was no telling which one was chosen. They are mirror images now. Community V2 is as it was: the brand at the top left with the Star beside it and, while there is an update, a green round button under them, and the account, the collapse control and the theme switch on one row at the bottom. Community V1 is the other way up: the account and the collapse control open the sidebar (the account still opens its menu: profile, achievements, settings), the pages follow, and the brand closes it — under the brand, the Star, an update shown as a pill naming its version, and the theme switch; collapsed, the icon alone with the arrow. The phone's drawer follows the order of its layout too. Community V2 is still the default, and Settings → Appearance → Sidebar switches at any time; both do the same things.

## [2.2.8] — 2026-12-26 · 上游 v1.5.72

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.8

### 这一版有什么

#### 新增

- **同步了上游 v1.5.68 到 v1.5.72：只取新增的，和本分支已经有的不重复。** 上游这五个版本里新加的东西，和本分支已有的做法相撞时没有照搬。带进来的有：**质量每美元卡片（QPD）**——用量分析里按「每美元换来的产出」排列的看板，随上游的 1.5.71 加进来；**统一了仪表盘的日期选择器**——用量趋势的日期范围、订阅的开始时间、会话的自定义起止日期都换成同一个日历选择器（`DatePicker`/`DateField`，带时间可选）；**用量趋势重新画过**——曲线更圆滑，顶栏与日期选择合并；**限额页新增 OpenKodo 额度行**（`openkodo-limits`，本地读取 `openkodo`）；**Antigravity CLI 限额**、**豆包桌面端用量跟踪**与对豆包 cookie 的校验（`doubao-parser`、`doubao-status`、`doubao-usage-audit`）；**新的计价**——iFlytek MaaS Spark-X2.6 系列（`0089_spark_x2_6_report_rates.sql`）与对应的 edge patch；**Windows 外观策略**（`DashboardAppearancePolicy`：经典模式下关闭 Acrylic、隐藏的宠物 WebView2 释放等）、**Windows 关闭到托盘可选**、**Windows 经典/宠物 chrome 的修复**；**账户设备列表在瞬时请求失败时保留**；**Codex 归档会话的后台扫描**；**macOS 屏幕关闭时仍继续后台同步**；**仪表盘每五分钟刷新一次可见的账号用量**；**登录网络错误提示、自建站打开自己的仪表盘**；**豆包 keychain 只弹一次询问**；**成就详情在排行榜徽章提示里**（`BadgeTooltip`）；**把选中的周期写进 URL 查询参数**（`?period=`）；**Kimi/Codex 半写记录计数修复**；**CLI 提示新版本**；**i18n 语言选择器显示原生语言名（autonym）**；**Qoder 在 Windows 上的缓存锁文件身份**；**`@sentry/react`、`@base-ui/react` 1.10.0 等依赖升级**；**Coin/配色的对比度、对齐、小屏布局打磨**。没有带进来的：上游对 README、CONTRIBUTING、ROADMAP、CHANGELOG 的改动与新增的多语言 README；上游把 liquid-glass kit 收紧（restrain Liquid Glass）的那一版——本分支保留自己的玻璃控件（`GlassControls` 及其 vendor kit、`glass-controls.css`、玻璃按钮的 primary/secondary 着色、云服务的玻璃开关、分享弹窗的下载动画），只让 `Control` 也接受上游的 `quiet` 属性（等同于本分支的 `onIntent`）；上游在根目录新增的 `dashboard/`、`docs/` 文件按本分支布局移到 `desktop/` 下。

#### 改进

- **合并模型可以直接从已记录的模型里勾选，也能跟着账号走。** 原来「合并成一个模型的几种写法」只能手打名称和写法。现在默认从你用量里记录过的模型（过去一年，按用量从多到少，可以搜索）里勾选，再选其中一个作为显示的名称，其余的折进这一行；不认识的名字仍然可以在下面展开手填。登录后这份合并列表存在实例的账号里（`tokentracker_model_groups` 表，由新的 `tokentracker-model-groups` 函数按账号读写），换一台电脑、用网页版都一样；本地仪表盘也还保留一份（`model-groups.json`），登录时两边一起写。没登录时只存在这台设备。设置里的「合并模型」卡片会标出当前是「随账号同步」还是「仅本设备」；网页版没登录时显示登录提示。

#### 修复

- **年度回顾最后一页的按钮改成了本分支的在线版和仓库。** 年度回顾（Wrapped）的最后一页有两个链接：「前往 TokenTracker 官网」和「在 GitHub 查看源码」，原来都还指向上游——官网是上游的 tokentracker.cc，源码是上游的 xiufengsun/TokenTracker，点进去是另一个项目和另一份代码。现在两个链接分别指向本分支的在线版（token.lcean.com）和仓库（github.com/LceAn/DuneTally），最后一页上官网按钮的文字也换成了 `token.lcean.com`。同一处的其它地方一并改了：左上角点开「了解 TokenTracker」弹窗里的两个链接、分享菜单里复制的文案（里面带的两个地址）、存下来的海报和年度徽章图片左下角的签名（`token.lcean.com`），以及分享出去的回顾页上「生成我的年度回顾」的去向。网页版要随下一版发布一起换线上；桌面程序也一样，要等下一版装上才生效。

---

### Changes in this release

#### Added

- **Synced upstream v1.5.68 to v1.5.72: only what is new, and nothing that clashes with what the fork already does its own way.** Taken: the **quality-per-dollar (QPD) card** — the cost-efficiency view of the usage analysis that came with upstream 1.5.71; **one date picker for the dashboard** — the Usage Trend range, a subscription's start date and the Sessions custom range all now use the same calendar field (`DatePicker`/`DateField`, with an optional time); the **redesigned Usage Trend** with rounder curves and the date range in its toolbar; the **OpenKodo credit windows** on the Limits page (`openkodo-limits`, read locally); **Antigravity CLI limits**; **Doubao desktop usage tracking** and cookie validation (`doubao-parser`, `doubao-status`, `doubao-usage-audit`); **new pricing** — the iFlytek MaaS Spark-X2.6 series (`0089_spark_x2_6_report_rates.sql`) and its edge patches; the **Windows appearance policy** (`DashboardAppearancePolicy`: Acrylic off in classic mode, hidden pet WebView2 released) and optional close-to-tray; **keeping the account's device list across a transient fetch failure**; **background scanning of archived Codex sessions**; **macOS background sync while the display is off**; **refreshing visible account-wide usage every five minutes**; **sign-in network errors and self-hosted sites opening their own dashboard**; **one Doubao keychain prompt until answered**; **achievement details in the leaderboard badge tooltip** (`BadgeTooltip`); **the selected period kept in the URL query** (`?period=`); **Kimi/Codex half-written record counting fixes**; **the CLI noting a newer version**; **the language selector showing native language names (autonyms)**; **Qoder cache locks preserving exact Windows file identities**; **dependency bumps** (`@sentry/react`, `@base-ui/react` 1.10.0, and more); and **contrast, alignment and small-screen polish**. Left out: upstream's changes to README, CONTRIBUTING, ROADMAP and CHANGELOG and its extra translated READMEs; upstream's Liquid Glass restraint release — the fork keeps its own glass controls (`GlassControls` and the vendor kit, `glass-controls.css`, the primary/secondary tint on glass buttons, the cloud billing switch and the ShareModal download action), with `Control` also accepting upstream's `quiet` as the deferred-on-hover variant of `onIntent`; and upstream's new top-level `dashboard/` and `docs/` files, placed under `desktop/` as this fork's layout has them.

#### Improved

- **Merged models are picked from the models your usage has recorded, and the list can follow your account.** The "Models you merged" card used to take only a typed name and spellings. It now offers the models your usage has recorded over the past year (most used first, searchable) to tick, then asks which of them is the name shown and folds the rest into it; a name the usage has not seen can still be typed in through the hand-entry form. Signed in, the list is kept with the account on the instance (the `tokentracker_model_groups` table, read and written per account by the new `tokentracker-model-groups` function), so it follows you to another computer and to the hosted site; a local dashboard also keeps a copy (`model-groups.json`), and while signed in a save goes to both. Signed out, it stays on this device. The card marks whether the list is "Synced with your account" or "This device only", and the hosted page invites a signed-out visitor to sign in.

#### Fixed

- **The buttons on the Wrapped film's last page now lead to the fork's site and repository.** The last page of the annual review (Wrapped) carries two links, "Visit token.lcean.com" and "Source on GitHub"; they still pointed upstream — the original project's tokentracker.cc for the site and xiufengsun/TokenTracker for the source, which is another project and another codebase. They now lead to this fork's hosted site (token.lcean.com) and repository (github.com/LceAn/DuneTally), and the site button's label on that page reads `token.lcean.com`. Everything else that shares those two addresses came along: the links in the About dialog opened from the top-left brand, the caption copied from the share menu, the signature on the saved poster and badge images (`token.lcean.com`), and where the "Create my recap" button on a shared recap page goes. The hosted web page takes it when the next version ships, and the desktop apps when they update to it.


## [2.2.7] — 2026-12-26 · 上游 v1.5.67

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.7

### 这一版有什么

#### 新增

- **网站有了「关于」页，首页通向整个站了。** 在线版的首页（token.lcean.com）原来是上游那张宣传页：页头只有「云服务、排行榜、仪表板、登录」，页脚只有一行说明和几个链接，本分支做的「功能对比」和「主题」两页从首页点不进去，站点上也没有一页写着这一版更新了什么。现在页头多了「关于」和「功能对比」；页脚是三栏站点导航——产品（功能对比、主题、自部署、下载）、社区（排行榜、云服务）、项目（关于、更新日志、路线图、源码）。新的 `/about` 是写给访客的一页，从上到下是：这是什么，现在是哪个版本、基于上游哪一版、发布于哪天，许可是什么；这一版更新了什么——从随网页打包的更新日志里读，中文读者看到中文、其余语言看到英文，分成新增、改进、修复三组，每一条先列出它开头的那一句，点开看这一条的全文，每组不设上限（程序里「更新内容」的弹窗每组只列十条）；和原版的差异——九个亮点、三种用法、逐项的对比表，和 `/features` 是同一份；以前的版本，每个带着日期和它基于的上游版本，链到各自的发布页。「功能对比」「主题」这些公开页面的页头也多了「关于」。这一页给搜索引擎读的页面、站点地图里的一项和 `llms.txt` 里的一行一起加了。手机上页头的链接会折成两行。在线版的网页 2026-12-22 已经换上这一页；桌面程序里要等下一版。
- **网站有了昼夜切换，首页也有了白天的样子。** 首页原来是上游按深色夜空画的那张宣传页：主题设成什么、系统是浅色还是深色，打开都是黑的，页面上也没有地方能切。现在首页跟着主题走。浅色是一页白天的样子：浅色的天、深色的字，原来星系的位置换成几圈淡淡的同心圆和一层紫色的晕，功能卡片、榜单面板、下载区和页脚都是浅色的；深色和原来一模一样。切换的按钮在首页的页头，也在「功能对比」「主题」「关于」每一页的页头：浅色时是一枚月亮，按下换成深色；深色时是一枚太阳，按下换成浅色。它和侧栏底部那个开关是同一个设置，按过一次，网站和程序都记得。浅色时不再下载、也不再运行那朵 WebGL 星系。手机宽度下按钮也在页头上。在线版的网页 2026-12-23 已经换上；桌面程序里要等下一版。
- **同步了上游 v1.5.59 到 v1.5.67：只取新增的，和本分支已经有的不重复。** 上游这八个版本里新加的东西，和本分支已有的做法相撞时没有照搬。带进来的有：**年度回顾（Wrapped）做成了一张完整的年鉴**——`/wrapped` 现在可以翻着看：年度徽章（十枚年度人格徽章，按这一年的用量自动选一枚）、每个月的用量、模型榜和工具榜、精彩时刻，可以存成图片，也可以生成一张互动网页分享出去（私密链接，可以撤回）；网站的首页和仪表盘的侧栏有入口（底栏常驻的「年度回顾」）。**新的计价**：GLM-5.4、GLM-5.3-FlashX、Gemini Helium Standard（含 Gemini4Helium 别名）、StepFun step-5 / step-5-preview、小米 MiMo V2.6、Claude Opus 5.5 Fast、Fable 5.1、Opus 5.6、Sonnet 5.6、GPT-6.3 Astra Law、Kimi K3.2 Flash、OpenAI Cyber，以及对应的 curated overrides 和报告计价（cloudflare 的五个 edge patch 一起更新）。**Command Code 的月度额度窗口**：限额页能看到每月那一条。**上游这批修复**：同步视图选择器、`owner_synced` 冷却、限额恢复时的存储写入、Wrapped 关闭状态的持久化、已加星时 GitHub 图标的显示、玻璃控件的搜索和选择弹层、#1313 原生限额偏好的同步水合、豆包 keychain 的单飞与冷却、401/402/403 时清缓存、#1305 clawd 眨眼、#1293 的 auth_rejected/502 诊断、#1242 的 Qoder 读不出的错误、#1128 的 Cursor CSV 去掉 BOM、#1287 的 WrappedBanner 只在悬停或聚焦时播放动画。**性能**：计价和时区键、运行时 HTML 做了记忆化，会话不再重新解析没有变化的记录。**macOS 菜单栏图标**改用 Core Animation 画（Swift 部分）。**首页**：横向溢出剪裁、`AnnualRibbon`、`#desktop-download` 锚点。没有带进来的：上游的「更新内容」弹窗和内置的 1.5.6x 说明（本分支有自己的）；上游对 README、CONTRIBUTING、ROADMAP、CHANGELOG 的改动；官方云运营方面的 cloudflare 文件（83 个）；上游给官方云新加的私密分享（`SharedWrappedPage`、`wrapped-links`、`wrapped-snapshot` 和对应的函数、表）——它要在实例上新建函数和表，这一版先用实例已有的函数；上游会自动弹出的 `WrappedAnnouncement`——按本分支的规矩，网页不在打开时弹窗，所以只留它的文案。液态玻璃的 kit 保持上游原样；macOS、Linux、Windows 三个应用目录里本分支改过的 25 个文件，改动和同步前完全一样。
- **同一个模型的几种写法可以合并成一行，点开看每一种。** 同一个模型在不同工具里的叫法不一样：有的带厂商前缀（`anthropic/claude-sonnet-4`），有的带日期后缀（`claude-sonnet-4-20250514`），有的换了个名字，仪表盘原来把它们当成几个模型分开列。现在可以在「设置 → 模型价格」里的「合并成一个模型的几种写法」加一组：填上要显示的名称，再填上其它写法（一行一个或逗号隔开，名字不区分大小写）。合并后仪表盘上只显示一行：模型名后面带一枚「已合并 · N」的小标签，这一行的 Token、费用和占比是几种写法加起来的；点这一行展开，先列出每一种写法各自的用量、来源工具、Token 和费用，再是合计的 Token 类型明细。这一行出现在「所有工具」的合并榜、每个服务商的模型列表、用量分析表、费用分析、首页前三个模型的排行和分享图里——它们用的都是同一份合并后的数据。合并只在这台设备的本地服务器上记着（和「自己的价格」一样存在 `model-groups.json` 里，只读本机），云端的账号视图和排行榜仍按服务端表里的原样列出。几种写法还各有各的定价规则时，合并行里的费用按各自的规则算出再相加；有一种写法没有公布价格时，这一行会带着「未定价」的标记。同一个写法不能同时在两组里：加的时候会提示已经在哪一组。

#### 修复

- **在浏览器里打开网页，不再弹出「更新了什么」。** 这个弹窗拿当前的版本号和「上次看过的版本」比，变了就弹。在程序里这只发生在更新之后；可网页的版本号是网站每次重新构建都会变的，于是网站每更新一次，下一次打开网页就弹出更新内容——读者并没有更新什么。现在只有在程序里（Windows、macOS、Linux）才弹；浏览器里不弹，更新内容仍在「关于」页、「设置 → 关于 → 更新」和网站的「关于」页（`/about`）里。在线版的网页 2026-12-23 起就是这样；桌面程序里要等下一版。

---

### Changes in this release

#### Added

- **The site has an About page, and the home page leads to the rest of the site.** The home page of the hosted instance (token.lcean.com) was the original project's landing page: a header with Cloud, Leaderboard, Dashboard and Sign in, a footer of one line and a few links, no way from it to this fork's Compare and Themes pages, and no page of the site saying what the current version brought. The header gains About and Compare; the footer is the site in three columns — Product (Compare, Themes, Self-host, Download), Community (Leaderboard, Cloud) and Project (About, Changelog, Roadmap, Source). The new `/about` is a page for a visitor. Top to bottom: what this is — which version is out, on which version of the original project, released when, and under what licence; what the version brings — read from the release notes that ship with the web page, Chinese for a reader of Chinese and English for every other language, under what was added, what got better and what was fixed, each change listed by the sentence it opens with and unfolding to the whole of it, with no cap on a group (the app's What's new dialog stops at ten); how it differs from the original — the highlights, the three ways and the comparison, the same ones as on `/features`; and the versions before, each with its date and the upstream version it was on, linked to its release page. The header of the public pages (Compare, Themes and the rest) gains About too. A page for a search engine to read, an entry in the sitemap and a line in `llms.txt` come with it. On a phone the header's links wrap to two rows. The hosted instance's web page has had it since 2026-12-22; in the desktop apps it comes with the next version.
- **The site has a light/dark switch, and the home page has a look for the day.** The home page was the original project's landing page, drawn for a dark sky: whatever the theme said, and whether the system was set to light or dark, it opened black, and nothing on the page could turn that off. It now follows the theme. In the light look it is a page by day: a light sky, dark words, a few faint concentric rings and a wash of the accent where the galaxy was, and light cards, leaderboard panel, download section and footer. In the dark look it is as it was, to the letter. The switch is in the home page's header and in the header of every public page (Compare, Themes, About): a moon on a light page, which turns it dark; a sun on a dark one, which turns it light. It is the same setting as the switch at the bottom of the sidebar, so one press is remembered by the site and the app alike. In the light look the WebGL galaxy is neither fetched nor run. On a phone the button is in the header too. The hosted instance's web page has had it since 2026-12-23; in the desktop apps it comes with the next version.
- **Synced upstream v1.5.59 to v1.5.67, taking what is new and not what the fork already has.** Where upstream's eight versions did something this fork already does differently, upstream was not copied over. Taken: **the annual review (Wrapped) became a full yearbook** — `/wrapped` can now be browsed: the annual badge (one of ten personas chosen by the year's usage), the months, the model and tool leaders, the highlights, saved as an image or published as an interactive web page (a private link that can be revoked); the site's home page and the dashboard's sidebar have entries (a permanent "Year in review" at the foot of the sidebar). **New pricing**: GLM-5.4, GLM-5.3-FlashX, Gemini Helium Standard (with a Gemini4Helium alias), StepFun step-5 / step-5-preview, Xiaomi MiMo V2.6, Claude Opus 5.5 Fast, Fable 5.1, Opus 5.6, Sonnet 5.6, GPT-6.3 Astra Law, Kimi K3.2 Flash and OpenAI Cyber, with the curated overrides and report pricing (the five Cloudflare edge patches came along). **Command Code's monthly credit window**: the Limits page shows the monthly bar. **Upstream's fixes**: the sync view selector, the `owner_synced` cooldown, storage writes while quota recovers, persisting Wrapped dismissals, the GitHub icon when starred, the search and select popups of the glass controls, #1313 native limits preference hydration, the Doubao keychain single-flight and cooldown, cache clearing on 401/402/403, #1305 the clawd blink, #1293 the auth_rejected/502 diagnostics, #1242 the Qoder unreadable error, #1128 Cursor CSV BOM stripping and #1287 the WrappedBanner animation on hover or focus only. **Performance**: pricing and time-zone keys and the runtime HTML are memoized, and sessions no longer re-parse transcripts that did not change. **The macOS menu-bar icon** is drawn with Core Animation (the Swift half). **The home page**: horizontal overflow clipping, the `AnnualRibbon`, the `#desktop-download` anchor. Not taken: upstream's What's new dialog and the bundled 1.5.6x notes (the fork has its own); upstream's edits to README, CONTRIBUTING, ROADMAP and CHANGELOG; upstream's Cloudflare files for running the official cloud (83 files); the private recap sharing upstream built for the official cloud (`SharedWrappedPage`, `wrapped-links`, `wrapped-snapshot` and their functions and tables) — it needs new functions and tables on the instance and this version uses the functions the instance already has; and upstream's auto-opening `WrappedAnnouncement` — by this fork's rule the web page never opens a sheet by itself, so only its text was kept. The liquid-glass kit stays as upstream has it; the 25 app files the fork changed under macOS, Linux and Windows differ from upstream exactly as before the sync.
- **One model under several spellings can be merged into one row, unfolding to each.** Each tool spells a model its own way: a vendor prefix (`anthropic/claude-sonnet-4`), a dated suffix (`claude-sonnet-4-20250514`), another name altogether — and the dashboard listed them as separate models. In Settings → Model prices, "Models you merged into one row" now takes a group: the name to show, and the other spellings (one per line or comma separated, matched without regard to case). On the dashboard the group is one row: the model name carries a small "merged · N" tag, the row's tokens, cost and share are the spellings added up, and clicking the row unfolds each spelling's own usage, tool, tokens and cost first, then the combined token-type split. The row appears in the all-tools ranking, each tool's model list, the usage analysis table, the cost analysis, the hero's top three and the share card — they all read the same merged data. Groups are kept on this device only (in `model-groups.json` beside the user's prices, read by the local server): the cloud account views and the leaderboard list what the server reports. When the spellings are priced by different rules, the row's cost is their costs added up; when one spelling has no published price the row keeps the unpriced mark. A spelling belongs to one group at a time: adding it to a second says which group already holds it.

#### Fixed

- **Opening the web page in a browser no longer brings up What's new.** The sheet compares the version in hand with the one last seen, and opens when they differ. Inside an app that happens only after an update; but a web page's number changes every time the site is built again, so each rebuild made the sheet open on the next visit — and the reader had updated nothing. It now opens inside the apps only (Windows, macOS and Linux). In a browser it never opens by itself; the notes stay under About, under Settings → About → Updates, and on the site's About page (`/about`). The hosted instance's web page has been like this since 2026-12-23; the desktop apps change with the next version.

## [2.2.6] — 2026-12-21 · 上游 v1.5.59

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.6

### 这一版有什么

#### 新增

- **按上传用量算出的十二枚成就，自部署实例和本分支的在线版也自己算了**。「Token 巨擘」「高光之日」「妙笔生花」「马拉松」「连胜火焰」「周末战士」「势头」「模型通」「尝鲜先锋」「多面手」「领奖台」「老兵」这十二枚原来只有官方云计算，连着别的实例时成就页上这一块一直是锁着的。现在实例用自己保存的用量来算：规则、阈值和官方云的是同一份（安装文件是从上游那一个文件里取的），只升不降，按 UTC 的天算。排行榜的每一行带着这个人最好的三枚和已获得的总数；公开主页显示已获得的成就；自己的成就页能看到每一枚的进度，和官方云上一样。
- **「功能对比」里「成就」那一行，社区版从「一半」改成「有」**。在线版的「社区版多了什么」页面和「关于 → 功能对比」的说明跟着改了：十六枚徽章在本分支的实例上都有，其中十二枚从 2.2.6 起。
- **同步了上游 v1.5.57 到 v1.5.59**。会话页先显示上次读到的内容，再只刷新变了的部分；新增 FreePi CLI 的用量和费用追踪，支持的工具到了 49 个。另有上游的三个修复：DeepSeek Harness 里没有内容大小信息的大会话现在能在 128 MiB 限制内解码；Codex 配置里多行 notify 数组中的注释不再干扰扫描；依赖升级。上游让面板里的 GitHub 星标按钮能直接给仓库加星、加过之后只显示星数——本分支的两个星标按钮照旧指向本分支的仓库，点一下打开仓库页面，星数照旧显示。上游的「更新内容」弹窗和内置的 1.5.x 说明仍然没有带进来，本分支有自己的。
- **首页的日期范围重新排过：多了「年」，「总计」是全部用量，「自定义」里有快捷项**。页签现在是「日、周、月、年、总计、自定义」。「年」是最近 12 个月，从本月往前数第 12 个月的 1 日到今天。「总计」原来是最近 24 个月，下面的日期又只写月和日，12 月里打开正好是「1月1日 — 12月19日」，看着像只有一年；现在是这台电脑上的全部用量，趋势图从第一个有用量的月份画起，下面写着「自2024年3月起 · 全部」。连着云端账号时，云端只保留最近一段时间的用量，这时写「自…起 · 云端保留的范围内」，下一行写明云端的数据最早到哪一天。「自定义」的弹层左边多了十二个快捷项：今天、昨天、最近 7 天、最近 14 天、最近 30 天、最近 90 天、本月、上月、今年、去年、最近 12 个月、全部，点一下就应用。和页签重合的四个（今天、本月、最近 12 个月、全部）直接跳到对应的页签；其余的落在「自定义」上，页签上显示快捷项的名字。日期现在带年份：跨年的范围两头都写，不在今年的写上那一年。跨度超过 92 天的范围按周来看：趋势图一根柱子是一周，「每日细目」变成「每周细目」，最新的一周在最上面，每页 12 行；超过两年的按月；92 天以内和以前一样按日。设置里「打开时的范围」多了「年」。
- **限额页重新排过：连上的服务商是卡片，没连接的默认不显示，布局在页面上选**。原来二十三个服务商竖排成一列，没连接的也各占一块，写着「未连接」。现在每个连上的服务商是一张卡片：图标、名称、套餐和一个状态点，下面是各个窗口的进度和重置时间；用得最多的那个窗口过了 75% 的卡片边框是黄的，过了 90% 是红的。没连接的服务商默认不显示，页面下面一行写着「显示 16 个未连接的服务商」，点一下才列出来；设置 → 用量与限额 → 显示里有一个开关，默认开着。全都没连接时是一个空状态和「怎么连接」。页面右上的菜单里可以选网格（一到三列，默认）或单列、标准或紧凑（紧凑不显示每条进度下面那行精确的重置时间）、按「我的顺序」「用得最多的在前」或「名称」排。「整理」进入编辑，每张卡片带拖柄，拖完点「完成」；这个顺序和设置页里的是同一份。点一张卡片弹出这个服务商的详情，和原来一样。限额一点都没读出来时（比如本机服务没起来），页面写「限额没读出来」和原因，不再写成「没有连接服务商」。
- **主题：整个界面可以换配色，一个主题就是一份 JSON**。设置 → 外观多了一页「主题」，现在是外观的第一页；原来那一页改叫「显示与格式」。页面里是默认的森林绿和五个自带的主题：海盐蓝、琥珀、紫罗兰、樱花、石墨（高对比）。也可以自己调：选一个强调色（八个预设，或任取一种），再定灰色的色调（纯灰、偏暖、偏冷、跟强调色）；改动立即生效，整个界面跟着换，浅色和深色各有一套。主题是 `tt-theme/v1` 格式的 JSON：在设置里可以下载文件或复制代码，别人粘贴进来或选这个文件就能用。格式不对、颜色写错、文字和底色太接近看不清的，导入时会被拒绝并逐条说明原因，界面不会变。主题记在这台设备的这个浏览器里，别的窗口开着时会跟着换。液态玻璃的开关打开时跟着主题的强调色变。图表、热力图和各个服务商自己的颜色不跟主题走：它们各有含义，或者有自己的配色选项。
- **全界面的玻璃**。卡片和面板不再是实心的：主卡、设置分区和弹窗变成半透明，后面的东西透出来（默认开启）。设置 → 外观 →「主题」多了一节「玻璃与圆角」：液态玻璃的开关（从「显示与格式」挪到这里）、卡片和面板的玻璃、透明度、模糊、液态强度、背景氛围（无；极光，就是用主题的颜色画的一片光；或一张自己的图片）、圆角。这些跟着主题走：选一个主题就换成它的，之后再调就记住你的调法；不选主题也能调。导出主题时会一起带上。Windows 和 macOS 程序里，窗口自己的透明度跟着「透明度」滑块变（macOS 的这一处已经过 GitHub 上 macOS 构建的编译和单元测试，还没有在 Mac 上看过实际效果）。
- **「社区版多了什么」做成了给访客看的网页**。`/features` 不用登录，不再是「关于 → 功能对比」原样套在侧栏里：它有自己的页头（排行榜、功能对比、主题、自部署、下载、登录）和页脚。从上到下是：首屏，一句话说明，和三个按钮（下载应用、打开在线版、自部署指南）；九个亮点；三种用法各一张卡片，写着多少钱、适合谁、下一步去哪里；三种用法逐项对比的表；怎么选。对比表多了筛选——全部、只看不一样的、只有社区版有——和一个搜索框，标题、说明和格子里的注都搜得到；「社区云」一列带淡色底，宽屏下表头吸顶，跟着页面滚动。手机上一次只看一列：在上面三张卡片里点哪张就看哪一列，默认是社区云；能力名那一列在表格横向滚动时不动。页脚有「复制这个页面的链接」。复制按钮从桌面程序里挪到了这里：桌面程序「关于 → 功能对比」页底原来的「复制这个页面的链接」换成了「在网页上查看」，在新窗口里打开这一页。对比的数据还是同一份，网页和桌面程序共用。
- **网站多了一页主题（`/themes`）**。自带的主题——海盐蓝、琥珀、紫罗兰、樱花、石墨——各有一张卡片，点「复制主题代码」，到「设置 → 外观 → 主题」里粘贴就能换上；默认的森林绿也画在旁边，它不用粘贴。剪贴板不能用时，代码直接铺在卡片里，可以照着手动复制。页面下面写了怎么做主题：格式的每个字段和取值范围；最省事的做法是从这一页复制一个，再改颜色。做了一个主题想让别人也用，点「分享你做的主题」，会打开仓库的议题表单（名字、作者、主题代码、一张截图）。
- 这两页给搜索引擎读的内容是现成的：各自的标题、说明和结构化数据，站点地图里也列了。
- **成就：新拿到或升级时有提示，首页和成就页写着「下一个目标」**。一枚徽章新拿到或者升了一级，屏幕上会有一条提示——「成就达成：连胜火焰 · 白银」——点「去看看」就到成就页；几枚一起到的合成一条，写最先的那一枚和还有几枚。按设置里「额度重置时撒花」的开关，同时落一阵纸屑（这个开关的说明补了一句：获得成就时也一样）；系统开了「减少动态效果」时不落。更新后第一次打开只记下现有的等级，不会把已有的徽章挨个报一遍。首页左栏多了一张小卡片「下一个目标」：离下一级最近的那一枚、还差多少（比如「还差 8M Token」「还差 2 天」）、一根进度条，右上角是已获得几枚；点卡片进成就页。成就页的墙上方有同样的一行。卡片可以拖到喜欢的位置；还没有可以量的数据时它不出现，十六枚都到顶时写一句「每一枚徽章都到了最高等级」。
- **成就：可以把一枚徽章设为称号，再挑几枚放进主页的「展示柜」**。在自己的成就页点开一枚已获得的徽章（实例算出来的那十二枚），下面有两个开关：「设为称号」和「加入展示柜」；页头下面有一句话说明这件事。称号是自己选的一枚徽章：排行榜的每一行和公开主页上，名字旁边显示这枚徽章和它的名字，边框是它等级的金属色。手机上的排行榜行用它替掉原来最好的三枚小图标——称号已经说了最想给人看的是哪一枚，三个小图标和它放不下。展示柜最多六枚：在公开主页的「成就」一栏排在最前，按选的顺序，每枚的角上有一颗星。自己的成就墙上，当称号的那一枚名字旁有一个绿色的小奖章，展示柜里的带星。排行榜的宽屏表格里，有称号的那几行把用户列放宽了一点，名字不会被挤掉。没戴称号、没放进展示柜的，和原来一样。官方云上没有这两个开关，它不保存这些；下了榜的人，称号和展示柜只在他自己的主页上显示。
- **README 里的徽章和个人主页的卡片，自部署实例上也有了**。`tokentracker-badge-svg`（shields.io 风格的小徽章）和 `tokentracker-embed-svg`（README 或网页上嵌的那张宽卡片）随自托管包一起部署。官方云上它们读定时任务刷新的快照；自部署实例上读的是榜单——每次请求时按用量表现算，显示的就是这个人在榜上那一行的 Token、花费和名次，花费按账号页的算法计价。谁拿得到和榜单一致：关掉上榜的账号拿到一张写着「private」的图，这段时间没有用量的、或者不是账号的 ID 拿到「not found」，参数不对的拿到写着哪里不对的图。榜单问不到谁在榜上时，谁的都不给——榜是给大家看的，图片是一个人的，宁可不显示，也不把下了榜的人显示出来。图片不读令牌：`<img>` 本来就不带。卡片名字下面原来写着上游的站点「tokentracker.cc」，在你的实例上写的是你自己的网页地址（`TOKENTRACKER_DASHBOARD_URL`）。用法见部署指南「放进 README 的徽章，和嵌在网页上的卡片」。
- **修了一个一直存在的问题：「复制 README 徽章」按钮在哪儿都不出现**。个人主页上的这个按钮，要先问一次实例「有没有做徽章图片的函数」；那个函数回答的是一张图片，面板把它当成「不知道」，按钮就从不出现——官方云上也是。现在图片回答也算「有」：在自己的、在榜上的主页上，按钮出现了，点一下得到卡片的 Markdown。「功能对比」里「个人主页与 README 徽章」那一行，社区版从「一半」改成「有」。
- **「领奖台」在人少的榜上不再人人都有**。这枚徽章看的是名次：按官方云的阈值，进前一百名就是铜——那是照几百人的榜定的，只有几个人的榜上人人都在前一百名以内。现在榜上的人不到这个数时，不发这枚徽章：成就页上它是锁着的，名字旁边有一个小标记，鼠标停上去写着「榜上至少 100 人才发等级」；点开详情，原来写「离下一级还差多少」的地方换成一句说明，不再是一条走不到头的进度条；「下一个目标」也不会点到它。要多少人是成就目录里那一个数，没有第二份。榜上的人多过这个数之后，再按各人此时的名次发；发过一次的榜以后一直发，榜够大时得到的不会因为后来有人离开而收走。
- **成就：可以生成一张分享图**。成就页的右上角多了「生成分享图」。点开先看到整张图：标题是「某某 的成就」，右边是「12 / 16」；下面是已获得的徽章，和成就墙上一样是硬币，外面一圈是等级的金属色，写着名字和等级；右上角是这个站点的地址，底部按等级各数了一遍，还有日期。六枚以内排成一行，更多的排两行。整张图是 1200 × 675 的 PNG，按两倍的大小画，用当前主题的配色（浅色或深色跟着界面），在本机画成，不上传。「下载图片」存成文件，「复制图片」直接放进剪贴板，可以贴到聊天窗口里；macOS 程序里这两件事由程序自己做，和首页的分享海报一样。没登录时图上没有名字，标题是「我的成就」；桌面程序里没连实例也没登录时，图上不写站点地址（这时服务器报出来的是上游的站点，上面没有你的东西）。一枚徽章都没拿到时按钮是灰的，鼠标停上去写着「获得第一枚成就后可以生成」。弹出的窗口里写着图上带了什么（名字、站点地址），发出去之前看一眼。
- **主题可以用成就来解锁了**。自带的主题里有三款要靠成就：樱花要「老兵 · 青铜」（累计用了 30 天），琥珀要「连胜火焰 · 白银」（连续 7 天都有用量），紫罗兰要「Token 巨擘 · 白银」（累计 10 亿 Token）。没拿到时卡片是灰的，带一把锁，写着要哪一枚徽章、哪一级；点它没有反应，卡片下面有一句说明。拿到了就能选，和别的主题一样。海盐蓝、石墨（高对比）和默认的森林绿不设门槛。网站的 `/themes` 页上，这三款在拿到之前没有「复制主题代码」按钮；往设置里粘贴一个还没拿到的自带主题会被拒绝，并写着拿到什么之后才能用。没登录时卡片上写的是「登录并获得……」。解锁看的是实例给这个账号算出来的徽章（官方云和自部署实例都一样）；在别的设备上存下的主题，到没有拿到徽章的账号上不会被戴上，界面回到默认配色，等拿到了会自己回来。徽章还没读回来的那一下，存着的主题照常戴着，不会闪一下。自己调的、粘贴进来的、从文件导入的主题不受这条限制：`unlock` 这个字段只对程序自带的主题有用，在别的主题里写了也不起作用——这是本分支给自己的主题发的奖励，不是谁能给别人加的锁。网站 `/themes` 页的「怎么做主题」里写了这一条。登录状态下每次打开页面会多问一次账号的徽章，主题能不能戴要据此判断。

### 升级

- **本分支的在线版**：2026-12-21 已经按这一版更新完。数据库先在 2026-12-18 补上了第 20 步，这一天补上了第 21 步；函数换掉六个、新建两个（`tokentracker-badge-svg` 和 `tokentracker-embed-svg`），从二十个变成二十二个，读回来和发布包里的逐个一致；网页换成了按这一版构建的。所以十二枚成就（2026-12-18 起）、称号和展示柜、README 徽章和主页卡片、「领奖台」的规则、重新排过的 `/features`、新的 `/themes`，在在线版上现在都有。桌面程序里的变化随 2.2.6 发布。
- **在线版上的「领奖台」已经收回**：它的榜上一共只有几个人，不到一百。第 21 步执行时，这枚徽章从榜上每个人那里都拿走了——五个账号上原来都有；现在成就页上它是锁着的，写着「榜上至少 100 人才发等级」。榜上的人够一百之后，会按各人当时的名次再发。
- **分享图和靠成就解锁的主题只改了程序和网页**，不动实例：桌面程序里随 2.2.6 发布；在线版的网页 2026-12-21 已经按这一版重新部署，已经能用——它们看的徽章在线版上早有了（第 20 步，2026-12-18）。

### 给自己部署实例的人

- **安装文件多出第 20 步 `20-self-host-usage-badges`**：十二枚成就所用的表（阈值目录、每个账号每个徽章一行的表、记着上次计算时间和当时用量的一行）和函数。已装的实例重新生成并执行一次安装文件就能补上，做法见部署指南的「日常维护 → 升级」；这一步会按实例已有的用量先算一遍。
- **部署函数**会换掉 `tokentracker-leaderboard` 和 `tokentracker-leaderboard-profile`，这两个的替换本身不改变函数的数目。榜单的每一行带着 `badges`（最好的三枚）和 `badge_count`；公开主页带着已获得的 `badges`，只有本人看的时候带上没获得的；自己的徽章视图（`view=badges`）带着全部十二枚和各自的进度。
- **没有定时任务。** 徽章在有人打开排行榜、公开主页或成就页时计算：用量和上次计算时不一样才算，没变化的话十分钟算一次。新同步的用量下一次打开就体现在徽章里；作废一台设备、下榜这类不改动用量表的变化，最多十分钟后跟上。
- **先后**：先执行安装文件，再部署函数，最后重新构建网页。函数先于安装步骤部署上去也不会报错，只是显示没有徽章。
- **部署函数会换掉带用量汇总的几个函数**（`tokentracker-account-summary`、`tokentracker-account-daily`、`tokentracker-account-model-breakdown`、`tokentracker-leaderboard-profile`）：随上游 v1.5.59，FreePi 的推理 Token 不再重复计费，和 Cline、OmO、Muse 一样。函数的数目不变。
- **数字和榜单一致**。「Token 巨擘」的数值就是这个人在「全部时间」榜上的用量，两边数的是同一批行；「领奖台」取他此时在总榜上的名次，最好的一次一直保留。阈值是官方云的，照几百人的榜标的：实例里人少时人人都在前一百名以内——第 21 步起，这样的榜上不再发「领奖台」；「势头」要有一周用到一千万 Token，「尝鲜先锋」要一个模型有五个以上的账号用过，小实例上这两枚多半一直锁着。
- **网页**：`/features` 和 `/themes` 两页随网页的重新构建和部署出现。构建时各生成一个给搜索引擎读的页面（`features.html`、`themes.html`），`vercel.json` 里多了这两条重写规则。这一步不动函数，也不动数据库。
- **安装文件多出第 21 步 `21-self-host-badge-profile`**：称号和展示柜所用的两列（`tokentracker_user_settings` 表的 `badge_title` 和 `showcase`），读写它们的两个函数（`self_host_badge_profile`、`self_host_badge_profile_save`），和榜单读用户资料的函数 `self_host_leaderboard_users` 换成带称号的版本。已装的实例重新生成并执行一次安装文件就能补上；已有的设置行不动，读出来是「没戴称号、展示柜为空」。安装文件的核对清单多了这两个函数。
- **第 21 步还给「领奖台」加了一条规则**：第 20 步的刷新函数原样保留，换了个名字（`self_host_badges_refresh_ungated`）；原来那个名字（`self_host_badges_refresh`）现在是包在它外面的一层，榜上有名次的人少于这枚徽章最低一档的阈值时，把它从所有人那里拿走。另有一个读取函数 `self_host_badge_gate()`。这一步执行时会先把成就算一遍，实例原来在小榜上得到的这枚徽章到这一步就没了。自己的徽章视图和自己的主页多带一个 `withheld` 列表，写着扣着哪枚、榜上要有多少人（没有扣着的徽章时是空的）。
- **部署函数**会换掉 `tokentracker-public-visibility`。它的 `GET` 多返回 `badge_title`（`{ id, tier }`，或者 `null`）和 `showcase`（`[{ id, tier }]`，按选的顺序）；`POST` 接受 `badge_title`（一枚徽章的 id，或者 `null` 取消称号）和 `showcase`（id 的列表，最多六个），只改传来的那一个，另一个保持原样。**称号和展示柜必须是本人已经拿到的徽章，这一条由数据库把关**：不是已拿到的徽章、超过六枚、同一枚写两次，接口回 400 并带上 `code`（`badge_not_held`、`showcase_not_held`），什么都不写。保存之前会先把徽章算到最新，和打开排行榜时一样。排行榜的每一行多带 `badge_title`；公开主页多带 `user.badge_title` 和 `showcase`。这一条本身不改变函数的数目。
- **先后照旧**：先执行安装文件，再部署函数，最后重新构建网页。函数先于第 21 步部署上去也不报错：榜单和主页不显示称号，`GET` 不带那两项，带称号的 `POST` 回 400 和 `code: "unsupported"`，其余照常。
- **靠成就解锁的三款主题，看的是实例算出来的徽章**。实例没有第 20 步（不算成就）时，这三款一直锁着，卡片上写着要哪一枚徽章、哪一级；升到第 20 步之后就能拿到。这一条只涉及网页，不动函数。
- **新增两个函数：`tokentracker-badge-svg` 和 `tokentracker-embed-svg`**，都是公开的（`<img>` 不带密钥），排在最后，已装的实例原有的顺序不变；函数从 20 个变成 22 个，InsForge 默认每 5 分钟 15 次的写入限制会超出一格（多出 7 个），部署脚本照旧等窗口过去。它们只要第 17 步，不依赖第 20、21 步。画法是上游的：取上游处理请求之前的那一部分；读数的代码是本分支自己写的，读榜单的两个数据库函数，计价和排行榜函数用同一份价格表。安装文件的核对清单不变（这一步没有新的数据库函数）。

### 已知限制

- 十二枚成就的界面是在线版上核对的：榜单每一行的徽章、公开主页里的「成就」和「社区版多了什么」页面的新文字，用未登录的浏览器看过；账号自己的徽章视图（带没获得的那些）只用接口核对过，没有在浏览器里登录看成就页，也没有在打包好的桌面程序里看过。
- 首页日期范围的界面是在浏览器里用模拟数据核对的（中文和英文，宽屏和手机宽度）。云端账号下「总计」的那两行说明只由测试核对，没有在在线版上登录看；这些也都没有在打包好的桌面程序里看过。
- 限额页的界面是在浏览器里用模拟数据核对的（中文和英文，浅色和深色，宽屏和手机宽度）；整理时的拖动是用鼠标真的拖过一次的。读不出来时的那个样子是让请求失败后看的。这些都没有在打包好的桌面程序里看过，也没有在在线版上看。
- 主题和玻璃的界面是在浏览器里核对的（中文和英文；浅色和深色各看过）。不选主题时颜色不变这一条，是把界面实际用到的颜色类逐个读出来和改动前对比过的。Windows 程序给页面加的那层效果（窗口的色调、主卡的圆角）是把程序注入的那段 CSS 原样放进浏览器、底下垫一张模糊的图来看的，不是在打包好的程序里：写这些的时候做开发的这台机器上已经开着一个，而程序只允许开一个。macOS 的改动已经在 GitHub 的 macOS 构建上编译过，单元测试也过了（2026-12-19），还没有在 Mac 上看过实际效果。
- 两页公开页面是在浏览器里对着构建好的网页核对的：中文和英文各看了 1440 宽和 390 宽、浅色和深色；法文在 390 宽下看了筛选的三个按钮——它们的英文、法文、德文、日文、韩文都改短了，原先第三个会被屏幕右边切掉。筛选、搜索、手机上点选列，都是真的点过、输入过的。剪贴板是模拟的：一次当作写入成功，一次当作被拒绝。在线版上页脚下面那行「价格 · 服务条款 · 隐私 · 问题反馈」，是把网页放在一个不是本机的主机名下看的，当时不是在在线版上；在线版 2026-12-21 部署之后，这两页用未登录的浏览器在在线版上打开过（中文，1440 宽，浅色），都正常显示，没有脚本出错，页脚那一行在在线版上没有再单独看。桌面程序里的「在网页上查看」只有自动测试。这些都没有在打包好的桌面程序里看过。
- 成就的提示、纸屑和「下一个目标」是在浏览器里看的：卡片和成就页那一行用的是模拟数据；提示和纸屑用的是预先放进浏览器里的「上次看到的等级」和一份替身的本机徽章（中文；宽屏和手机宽度，浅色和深色）。英文只有自动测试。没有在打包好的桌面程序里看过，所以纸屑在 macOS 和 Windows 的程序窗口里是什么样子没有看过。
- 称号和展示柜的界面是在浏览器里对着一个替身的实例核对的：中文和英文，宽屏和手机宽度，浅色和深色；「加入展示柜」是真的点过一次的，墙上的角标跟着变了。数据库那一边（第 21 步、什么能戴、函数先于步骤部署）是在隔离的测试实例上核对过的。在线版 2026-12-21 升级之后，接口这一边从外部核对过：榜上没有人的行带称号，公开主页带着空的展示柜和空的 `withheld`，陌生人的徽章视角仍是 403。登录之后在在线版上设称号、放进展示柜的样子还没有在浏览器里看过，也没有在打包好的桌面程序里看过。
- 两个图片函数是在隔离的测试实例上核对的：数字和榜单逐项对过（三种时间段、Token、花费和名次），各种拒绝的回答、匿名、下榜、不读令牌、榜单问不到时谁的都不给，都看过；画出来的样子（深色和浅色的卡片、几种徽章和写着拒绝理由的图）在浏览器里看过。面板上的「复制 README 徽章」按钮是在浏览器里对着一个用图片回答的替身看过的（中文和英文，宽屏和手机宽度）：自己的主页上有，别人的主页上没有，图片回答的是拒绝时也没有。在线版 2026-12-21 部署之后，不带任何密钥从外部取过榜上第一个人的徽章和卡片（深色、浅色各一）、一个不存在的人的徽章（404）和一个写错的请求（400），都是 SVG。「复制 README 徽章」在在线版上还没有真的点过（要登录）；也没有在打包好的桌面程序里看过。
- 「领奖台」的规则是在隔离的测试实例上核对的：人不够时谁的都没有，也戴不成称号；原来的刷新函数还是会给，包在外面的一层随后拿走；人够了按名次发，有人下榜后保留。面板上的标记和详情里的说明有自动测试，也在浏览器里对着替身看过（中文和英文）。在线版 2026-12-21 升级之后，这枚徽章已经不在榜上任何人的徽章里，实例对页面说的是「榜上至少 100 人」。
- 分享图是在浏览器里对着一个替身的实例核对的：中文和英文，浅色和深色，宽屏和手机宽度；图本身从画布上存下来看过（十二枚排两行、七枚、十六枚，其中的「专情模型」没有插画，画的是金属底面加图标）。「复制图片」是真的写进了测试浏览器的剪贴板；「下载图片」只有自动测试——浏览器收到下载之后怎么保存是浏览器自己的事，没有跟着看到落盘的文件。这些图上的站点地址是测试环境报出来的，不是在线版的。在线版的网页 2026-12-21 已经按这一版部署，但分享图在在线版上还没有真的生成过（要登录）。macOS 程序里由程序自己保存和复制的那条路只有自动测试；这些都没有在打包好的桌面程序里看过。
- 主题解锁的界面是在浏览器里对着一个替身的实例核对的：中文和英文，浅色和深色，宽屏和手机宽度；一个只拿到「老兵」的账号（两块灰）、一个什么都没拿到的未登录访客（三块灰，公开页上只剩两个「复制主题代码」按钮）、一个三枚都拿到的账号（没有灰的）。粘贴被拒绝、换到没拿到的账号上不戴、拿到后自己回来，这几条只有自动测试。没有在打包好的桌面程序里看过。在线版 2026-12-21 部署之后，公开的 `/themes` 页用未登录的浏览器在在线版上看过：要徽章的三款是灰的，写着「登录并获得……」；另外两块有「复制主题代码」。登录之后的样子没有在在线版上看过。
- **发布这一版时，GitHub 上的测试没有全过。** Windows 的两个文件是在本机构建的，构建前的检查都过了：各个校验、本机服务的 343 项测试（另有 1 项跳过）、面板的 306 个测试文件；这道构建不跑 `desktop/test` 里那套 Node 测试。GitHub 上 Linux 的三个包构建成功。标签那个提交上的 Node 测试，Linux 和 macOS（arm64 的机器）各有两项没过，是同一处：本分支徽章图片的测试把用量写成「一到三天前」，而榜上的一周从周一起算，发布这天正好是周一，这些用量落在了上一周，本周的榜上一个人也没有。测试已经改了——标签之后的第一个提交 `55721a3b`，只动这一个测试文件；标签没有动，发出去的就是核对过的那一个提交——改后 Linux 上五次全过。macOS 的安装包是在 Intel 的机器上构建的，那一轮没有跑测试；arm64 的机器这一天没有排到（平台说容量不够）。在 Intel 的机器上补跑了两轮，都没有全过。整套 Node 测试每轮各差两项，都在上游 Qoder CN 限额的测试里（#1200 那一组），两轮不是同样的两项。第二轮面板测试差 7 项，都在上游的 `CloudUsageExport.test.jsx` 里：第一项超过了 5 秒的上限，后面六项是连带的；第一轮面板测试是过的，程序的单元测试第一轮过了、第二轮没有跑到。这些代码和测试从 2.2.5 起一行没动过，两次上游同步也没有改到；没过的这些在 Linux 上、arm64 的 macOS 上（标签那个提交）和本机上都过。所以 macOS 的安装包发出去的时候，macOS 上没有一轮测试是全过的。

---

### Changes in this release

#### Added

- **The twelve achievements worked out from uploaded usage are worked out by self-hosted instances and by this fork's hosted instance too.** Token Titan, Big Day, Wordsmith, Marathoner, On Fire, Weekend Warrior, Momentum, Model Polyglot, Trendsetter, Multitool, Podium and Veteran existed only on the official cloud, so on any other instance that part of the achievements page stayed locked. An instance works them out from the usage it holds now: by the official cloud's own rules and thresholds (the install file takes them from upstream's one file), a tier only moving up, in UTC days. Each row of the leaderboard carries a user's best three and how many they have earned; a profile page shows the ones earned; the owner's achievements page shows the progress of every one, as on the official cloud.
- **In the comparison the Achievements row reads "yes" for the community edition instead of "partly".** The hosted instance's page for what the community edition adds and the notes under About → Compare say so too: all sixteen badges are on this fork's instances, twelve of them from 2.2.6.
- **Upstream v1.5.57 to v1.5.59 is merged.** The Sessions page shows what it read last time first and refreshes only what changed; FreePi CLI sessions are tracked for usage and cost, bringing the supported tools to 49. Three fixes come too: large DeepSeek Harness sessions whose frames carry no content size decode within the 128 MiB cap; comments inside a multi-line Codex notify array no longer break the scan; dependencies are bumped. Upstream's GitHub star button in the dashboard can star the repository directly and shows the count alone once starred — this fork's two star buttons still lead to this fork's repository, opening its page on a click, with the count shown as before. Upstream's post-update What's New modal and its bundled 1.5.x notes are still not taken: this fork has its own.
- **The Dashboard's date ranges are arranged again: a Year tab, Total as all the usage, and quick picks under Custom.** The tabs read Day, Week, Month, Year, Total and Custom. Year is the last twelve months, from the first of the month eleven back to today. Total used to be the last 24 months, and the dates under it named no year, so opened in December it read "Jan 1 — Dec 19" and looked like a single year; it is now all the usage this computer holds, with the trend drawn from the first month that has usage and "Since March 2024 · all of it" written under it. On a cloud account, where the cloud keeps only the most recent usage, it reads "Since … · what the cloud keeps", and the line under it says from which day the cloud's data starts. The Custom popover has twelve quick picks at its left — Today, Yesterday, Last 7 days, Last 14 days, Last 30 days, Last 90 days, This month, Last month, This year, Last year, Last 12 months and All time — and one click applies one. The four that are what a tab shows (Today, This month, Last 12 months, All time) go to that tab; the others land on Custom, named after the pick. Dates carry the year now: both ends of a range that crosses one, and the year of a range that is not in this one. A range longer than 92 days is shown by week — one bar a week in the trend, and the Daily Breakdown becomes a Weekly Breakdown with the newest week first, twelve rows to a page; longer than two years, by month; up to 92 days it stays by day, as before. The Opening range under Settings → Appearance gains Year.
- **The Limits page is arranged again: the providers that are connected are cards, the ones that are not are out of the way by default, and the layout is chosen on the page.** The twenty-three providers used to stack in one column, each one not connected taking a block that said "Not connected". Every connected provider is a card now: its icon, name, plan and a dot saying whether the numbers are current, and under them the progress and reset time of each window; a card whose most used window is past 75% has an amber border, past 90% a red one. Providers that are not connected are not shown by default, and a line under the board reads "Show 16 not connected" until it is clicked; there is a switch for it under Settings → Usage and limits → Display, on by default. When nothing is connected there is an empty state and "How to connect". The menu at the top right of the page chooses Grid (one to three columns, the default) or One column, Standard or Compact (Compact leaves out the exact reset times under the bars), and the order — My order, Most used first or Name. Arrange is an editing mode with a handle on each card and Done ends it; the order is the same one the Settings page keeps. Choosing a card opens that provider's details, as before. When nothing at all could be read (the local service not running, say), the page says the limits could not be read, with the reason, and no longer that no provider is connected.
- **Themes: the whole interface can change its colours, and a theme is one piece of JSON.** Settings → Appearance gains a Theme page, now the first page of Appearance; the page that was first is called Display & format. It holds the default forest green and five themes that come with the app: Sea Salt, Amber, Violet, Sakura and Graphite (high contrast). There is one of your own too: an accent (eight offered, or any colour) and the tint of the greys (pure grey, warm, cool, or like the accent), applied at once to the whole interface, with a set for light and one for dark. A theme is JSON in the tt-theme/v1 format: the page downloads it as a file or copies its code, and someone else pastes the code or opens the file to wear it. One that is not shaped right, names a colour wrongly, or sets its words too close to their background to be read is refused on import, every problem said, and nothing changes. The choice is kept in this browser on this machine, and follows into other windows that are open. The liquid glass switch takes the theme's accent when it is on. Charts, the heatmap and the providers' own colours do not follow a theme: they mean something of their own, or have a palette of their own.
- **Glass over the whole interface.** Cards and panels are no longer solid: the main card, Settings' sections and dialogs turn translucent and let what is behind them show (on by default). Settings → Appearance → Theme gains a Glass and corners section: the liquid glass switch (moved here from Display & format), glass on cards and panels, transparency, blur, liquid strength, the backdrop (none; an aurora, a field of light drawn in the theme's colours; or a picture of your own) and the corners. These come with a theme: choosing one takes its own, and what is changed afterwards is remembered; they can be changed under the default look too, and are written into a theme when it is given out. In the Windows and macOS apps the window's own transparency follows the Transparency slider (the macOS change has been compiled, and its unit tests have run, on GitHub's macOS build; it has not been seen on a Mac yet).
- **"What the community edition adds" is a page for visitors now.** `/features` takes no sign-in and is no longer About → Compare set inside the sidebar: it has a header of its own (Leaderboard, Compare, Themes, Self-host, Download, Sign in) and a footer. Top to bottom: a hero with the page in a line and three buttons (Download the app, Open the hosted edition, Self-hosting guide); the nine highlights; a card for each way of running it, saying what it costs, who it is for and where to go next; the comparison row by row; and which way is for whom. Over the table there are filters — All, What differs and Community only — and a search box that looks through titles, notes and what a cell says; the Community cloud column is tinted, and on a wide screen the table's head stays over the page as it scrolls. On a phone one column shows at a time, picked from the three cards above (the community edition's first), and the column of names stays put while the table scrolls sideways. The footer has "Copy the link to this page". The copy button has left the desktop app: at the foot of About → Compare, "Copy the link to this page" is now "See it on the web", which opens the page in a new window. The data is the same one, shared by the web page and the app.
- **The website has a themes page (`/themes`).** Each theme that comes with the app — Sea Salt, Amber, Violet, Sakura and Graphite — is a card: "Copy theme code", then paste it under Settings → Appearance → Theme to wear it; the default forest green is drawn beside them and needs no pasting. Where the clipboard is refused the code is laid out in the card, to be copied by hand. Under the cards is how a theme is made — every field of the format and what it takes — and the quickest way: copy one from this page and change its colours. Someone who has made one and wants others to have it clicks "Share a theme you made", which opens the repository's issue form (a name, an author, the theme's code and a picture).
- Both pages have what a search engine reads ready: a title, a description and structured data each, and a place in the sitemap.
- **Achievements: a notice when one is earned or moves up, and a "next goal" on the Dashboard and the achievements page.** When a badge is earned or moves up a tier there is a toast — "Achievement earned: On Fire · Silver" — with "See them" in it for the way to the achievements page; several arriving together are one toast, naming the first and how many more. With the app's Confetti on limits reset switch on, a burst of paper falls too (the switch's hint now says it covers achievements); none under reduced motion. The first time the app is opened after the update it only notes the tiers already held: nothing already earned is announced. The Dashboard's left column gains a small card, Next goal: the badge nearest its next tier, what is left ("8M tokens to go", "2 days to go"), a progress bar and, at the top right, how many are earned; the card is the way to the achievements page. The achievements page has the same line over its wall. The card can be dragged where it suits; it is not there while nothing can be measured yet, and with all sixteen at the top it says so in a line.
- **Achievements: a badge can be worn as a title, and a few can go in a showcase at the head of a profile.** On your own achievements page, opening a badge you hold (one of the twelve an instance works out) shows two switches under it: "Wear as title" and "Show first on profile"; a line under the page's heading says so. The title is a badge of the user's own choosing: on each row of the leaderboard and on the profile page it stands beside the name, the badge and its name, edged in the metal of its tier. On a phone's leaderboard rows it stands in for the best three mini coins — the title already says which one they most want seen, and the three do not fit beside it. The showcase holds six at most: on the profile page it leads the Achievements part, in the order chosen, a star on the corner of each. On the owner's own wall the badge worn as a title has a small green medal beside its name, and the ones in the showcase a star. In the leaderboard's wide table the rows of users who wear a title have a little more room in the user column, so the name is not cut. A user who wears none and shows none first looks as before. The official cloud has neither switch: it keeps none of it. A user who has left the board has a title and a showcase on their own page alone.
- **The badge for a README and the profile card are on self-hosted instances too.** `tokentracker-badge-svg` (the small shields.io-style badge) and `tokentracker-embed-svg` (the wide card a README or a web page embeds) come with the self-host bundle. On the official cloud they read a snapshot a job refreshes; on a self-hosted instance they read the board — computed from the usage rows each time they are asked — and show the tokens, cost and place of the user's row there, the cost priced as the account pages price it. Whoever gets one follows from who is on the board: an account that turned the board off gets an image that says "private", one with no usage in the period or no account gets "not found", and an ask that cannot be used gets an image saying what is wrong. Where the board cannot be asked who is on it, nobody gets one — the board is for everybody, an image is one person's, and it is better to show nobody than somebody who left the board. The images read no token: an `<img>` sends none. Upstream's card says "tokentracker.cc" under the name; on your instance it says your own web address (`TOKENTRACKER_DASHBOARD_URL`). How to use them is in the deployment guide, under "A badge in a README, and a card on a page".
- **Fixed something that was always wrong: the "Copy README badge" button never appeared anywhere.** The button on a profile page first asks the instance whether it has the function that makes badge images; that function answers with an image, the dashboard read that as "not known", and the button never came — on the official cloud too. An image counts as an answer now: on your own profile page, while you are on the board, the button is there and gives the card's Markdown. In the comparison the row "Profile page and README badge" reads "yes" for the community edition instead of "partly".
- **Podium is no longer everybody's on a board of a few.** The badge is won by a rank: a place within the first hundred is bronze, by the official cloud's thresholds — set for a board of hundreds, where on a board of a few everybody is within it. While the board holds fewer users than that, the badge is not given: on the achievements page it is locked, with a small mark beside its name that says "Given once the board holds at least 100"; its detail says so in place of the way to the next tier, which would be a progress bar leading nowhere; and the next goal never falls to it. How many it takes is the catalog's own number, written nowhere a second time. A board that grows past it gives the badge again, by the places its users hold then; and one that has given it once goes on giving it, for what was earned on a board large enough is not taken away when others leave.
- **Achievements: the wall can be made into a picture to share.** At the top right of the achievements page there is "Make a share image". The dialog shows the whole picture first: the heading "…'s achievements" with "12 / 16" at its right; under it the badges held, coins as on the wall with a ring in the metal of their tier, their names and tiers; the site's address at the top right; and at the foot how many of each tier, and the date. Six or fewer stand in one row, more in two. It is a 1200 × 675 PNG drawn at twice the size, in the colours of the theme in use (light or dark as the interface is), made on the machine — nothing is uploaded. "Download image" saves a file; "Copy image" puts it on the clipboard, ready to paste into a chat; in the macOS app the app does both itself, as for the Dashboard's share cards. Signed out there is no name on it and the heading is "My achievements"; in the desktop app with no instance and no account the picture names no site (the server would name the original project's, which holds nothing of this user's). With no badge held the button is greyed and says "Earn a badge first". The dialog says what the picture carries — a name, a site's address — so it can be looked over before it is posted.
- **Themes can be unlocked with achievements.** Three of the themes that come with the app ask for a badge: Sakura for Veteran · Bronze (30 days of use), Amber for On Fire · Silver (7 days in a row), and Violet for Token Titan · Silver (a billion tokens). Until it is held the card is grey, with a lock and the badge and tier it asks for; pressing it does nothing, and a line under the cards says why. Once held it can be chosen like any other. Sea Salt, Graphite (high contrast) and the default forest green ask nothing. On the site's `/themes` page the three have no "Copy theme code" until held; pasting one of the app's own themes into Settings while it is shut is refused, with what opens it. Signed out the card says to sign in first. What opens a theme is what the instance works out for the account — the official cloud's or a self-hosted one's alike; a theme kept on another device is not worn by an account that has not earned it, the page goes back to the default look, and it comes back by itself once earned. While the badges are still being brought a kept theme stays on, so nothing flashes. A theme made on the Theme page, pasted in or brought from a file is not held to this: `unlock` is read for the app's own themes only and does nothing in any other — it is a reward this fork gives with its themes, not a lock anybody can put on somebody's page. The "how a theme is made" on `/themes` says so. Signed in, opening the page asks once more for the account's badges: which themes may be worn is read from them.

### Upgrading

- **This fork's hosted instance**: it was brought up to date on this version on 2026-12-21. Its database gained step 20 on 2026-12-18 and step 21 on this day; six functions were replaced and two created (`tokentracker-badge-svg` and `tokentracker-embed-svg`), twenty becoming twenty-two, and each of the twenty-two was read back and found to be the package's own code; its web page is the one built from this version. So the twelve achievements (since 2026-12-18), the title and the showcase, the README badge and the profile card, Podium's rule, the arranged `/features`, the new `/themes`, the share image and the three themes a badge opens are all on the hosted instance now. What changes inside the desktop app comes with 2.2.6.
- **Podium has been taken back on the hosted instance**: its board holds a handful of users, fewer than a hundred. As step 21 ran, the badge was taken from everybody on it — five accounts held it; on the achievements page there it is locked now, saying it is given once the board holds at least 100. Once the board holds that many it is given again, by the places its users hold then.
- **The share image and the themes a badge opens change only the app and the web page**, not an instance: in the desktop app they come with 2.2.6; the hosted instance's web page was deployed again on this version on 2026-12-21, and they work there now — the badges they read were on the hosted instance already (step 20, 2026-12-18).

### For those who run their own instance

- **The install file gains step 20, `20-self-host-usage-badges`**: the tables the twelve achievements need (the catalog of thresholds, a table with a row per account and badge, and one row that keeps when they were last worked out and what the usage was then) and their functions. An installed instance gains it by generating and running the install file once more, as under "Maintenance → Upgrading" in the deployment guide; the step works the badges out once over the usage the instance already holds.
- **Deploying the functions** replaces `tokentracker-leaderboard` and `tokentracker-leaderboard-profile`; replacing those two does not change the number of functions by itself. Each entry of the board carries `badges` (the best three) and `badge_count`; a profile page carries the `badges` earned, and the ones not earned only when the owner asks; the owner's badge view (`view=badges`) carries all twelve with the progress of each.
- **There is no scheduled job.** The badges are worked out when somebody opens the board, a profile page or the achievements page: only if the usage differs from what it was the last time, or once in ten minutes when it does not. Usage newly synced shows in the badges by the next opening; a change that touches no usage row — a device retired, a user leaving the board — catches up within ten minutes.
- **Order**: run the install file first, then deploy the functions, then rebuild the web page. Functions deployed ahead of the step do not fail; they show no badges.
- **Deploying the functions replaces the ones that sum up usage** (`tokentracker-account-summary`, `tokentracker-account-daily`, `tokentracker-account-model-breakdown`, `tokentracker-leaderboard-profile`): with upstream v1.5.59, FreePi's reasoning tokens are not charged twice, as with Cline, OmO and Muse. The number of functions does not change.
- **The numbers are the board's.** Token Titan's value is what the same user's row holds on the "All time" board, both counted from the same rows; Podium takes the place the user has on that board at the time, and the best place is kept for good. The thresholds are the official cloud's, set for a board of hundreds: on an instance of few users everybody is within the first hundred — and from step 21 on, Podium is not given on such a board; Momentum takes a week of ten million tokens and Trendsetter a model five accounts have used, so on a small instance those two mostly stay locked.
- **The web page**: `/features` and `/themes` appear when the web page is built and deployed again. The build gives each a page for a search engine to read (`features.html`, `themes.html`), and `vercel.json` has the two rewrites for them. This step touches neither the functions nor the database.
- **The install file gains step 21, `21-self-host-badge-profile`**: the two columns the title and the showcase are kept in (`badge_title` and `showcase` of `tokentracker_user_settings`), the two functions that read and save them (`self_host_badge_profile`, `self_host_badge_profile_save`), and the board's read of a user, `self_host_leaderboard_users`, replaced by one that carries the title. An installed instance gains it by generating and running the install file once more; the settings rows it has are left as they are and read as no title and an empty showcase. The install file's own check lists the two functions.
- **Step 21 adds a rule for Podium too.** Step 20's refresh is kept as it was, under another name (`self_host_badges_refresh_ungated`); the name it had (`self_host_badges_refresh`) is a wrapper around it now, which takes the badge from everybody where fewer users hold a place on the board than the badge's lowest threshold names. A read, `self_host_badge_gate()`, says what is withheld. The step works the badges out once as it runs, so what an instance held from a board too small is gone by then. The owner's badge view and their own profile page carry a `withheld` list, naming the badge and how many the board has to hold (empty where nothing is).
- **Deploying the functions** replaces `tokentracker-public-visibility`. Its `GET` answers with `badge_title` (`{ id, tier }`, or `null`) and `showcase` (`[{ id, tier }]`, in the order chosen) besides; its `POST` takes `badge_title` (a badge's id, or `null` to take the title off) and `showcase` (a list of ids, six at most), changes the one sent and keeps the other as it is. **A title and a showcase entry are a badge the user holds, and the database is the one that says so**: a badge not held, more than six, or one twice is answered with 400 and a `code` (`badge_not_held`, `showcase_not_held`), and nothing is written. The badges are worked out to date before anything is saved, as a board's opening does. Each entry of the board carries `badge_title`; a profile page carries `user.badge_title` and `showcase`. This does not change the number of functions by itself.
- **The order as before**: run the install file first, then deploy the functions, then rebuild the web page. Functions deployed ahead of step 21 do not fail: the board and a profile show no title, the `GET` comes without the two, a `POST` that would wear one is answered with 400 and `code: "unsupported"`, and the rest works as before.
- **The three themes a badge opens are read from the badges an instance works out.** On an instance without step 20 — one that works out no achievements — they stay shut, their cards saying which badge and tier they ask for; from step 20 on they can be earned. This touches the web page only, not the functions.
- **Two functions are added: `tokentracker-badge-svg` and `tokentracker-embed-svg`**, both public (an `<img>` sends no key) and placed last, so the order an installed instance has keeps; the functions go from 20 to 22, which overruns InsForge's default limit of 15 writes in five minutes by one window (seven over), and the deploy script waits for the window as it always does. They need step 17 alone, and depend on neither step 20 nor 21. The drawing is upstream's: what it defines before its handler. The code that reads the figures is this fork's own: it reads the board's two database functions, and prices a row with the same price table the leaderboard functions use. The install file's own check list does not change (this adds no database function).

### Known limitations

- The twelve achievements' interface was checked on the hosted instance: the badges on each row of the board, the Achievements part of a profile page and the new words of the page for what the community edition adds, in a browser that is not signed in; an account's own badge view (with the ones not earned) was checked through the API alone, the achievements page was not looked at signed in in a browser, and none of it in the packaged desktop apps.
- The Dashboard's date ranges were checked in a browser on made-up figures (Chinese and English, at a desktop's and a phone's width). The two lines under Total on a cloud account were checked by their test alone, not signed in on the hosted instance; none of it was looked at in the packaged desktop apps.
- The Limits page was checked in a browser on made-up figures (Chinese and English, light and dark, at a desktop's and a phone's width), and the drag while arranging was done once with a real mouse. What a failed read looks like was seen by making the request fail. None of it was looked at in the packaged desktop apps, nor on the hosted instance.
- The themes and the glass were checked in a browser (Chinese and English; light and dark each). That the colours do not change without a theme was checked by reading, one by one, the colour classes the interface uses and comparing them with what they were. What the Windows app adds to the page (the window's tint, the main card's corners) was looked at by putting the CSS the host injects, as it is written in its source, into a browser over a blurred picture — not in the packaged app: on the machine this was made on another instance of it was running, and it allows one. The macOS change has been compiled, and its unit tests have run, on GitHub's macOS build (2026-12-19); it has not been seen on a Mac.
- The two public pages were checked in a browser on the built web page: Chinese and English at 1440 and 390 wide, light and dark; in French at 390 wide, the three filter buttons — their words were shortened in English, French, German, Japanese and Korean, as the third ran off the right of the screen. The filters, the search and picking a column on a phone were clicked and typed for real. The clipboard was stood in for: once as taking the write, once as refusing it. The row of Pricing, Terms of Service, Privacy and Feedback under the footer on the hosted instance was seen by serving the page under a name that is not this computer's, not on the hosted instance at the time; after the hosted instance was deployed on 2026-12-21, the two pages were opened on it in a browser that is not signed in (Chinese, 1440 wide, light), and both show as they should, with no script error — the row under the footer was not looked at again there. "See it on the web" in the desktop app has its automatic test alone. None of it was looked at in the packaged desktop apps.
- The achievement notice, the paper and the next goal were looked at in a browser: the card and the line on the achievements page on the mock's figures; the notice and the paper with a record of what was seen put into the browser beforehand and a stand-in for the device's badges (Chinese; at a desktop's and a phone's width, light and dark). English has the automatic tests alone. None of it was looked at in the packaged desktop apps, so what the paper looks like in the macOS and Windows windows has not been seen.
- The title and the showcase were checked in a browser against a stand-in for an instance: Chinese and English, at a desktop's and a phone's width, light and dark; "Show first on profile" was clicked for real once, and the mark on the wall followed. The database's side — step 21, what may be worn, functions deployed ahead of the step — was checked on an isolated test instance. After the hosted instance was brought up to date on 2026-12-21, the API's side was checked from outside: no row of the board wears a title, a profile page carries an empty showcase and an empty `withheld`, and a stranger's badge view is still 403. Setting a title and filling a showcase there, signed in, has not been looked at in a browser; nor was any of it looked at in the packaged desktop apps.
- The two image functions were checked on an isolated test instance: their figures against the board's, one by one (three periods; tokens, cost and place); every refusal, an anonymous user, a user off the board, a token not being read, and nobody getting one where the board cannot be asked — all were seen. What they draw (the card in dark and light, several badges and the images that say why an ask was refused) was looked at in a browser. The "Copy README badge" button of the dashboard was looked at in a browser against a stand-in that answers with an image (Chinese and English, at a desktop's and a phone's width): there on the reader's own page, not on somebody else's, and not there when the image is a refusal either. After the hosted instance was deployed on 2026-12-21, the badge and the card of the board's first user were fetched from outside with no key at all (dark and light), and so were a badge for nobody (404) and a wrongly asked one (400): all SVG. "Copy README badge" has not been clicked for real on the hosted instance (it takes a sign-in); nor was any of it looked at in the packaged desktop apps.
- Podium's rule was checked on an isolated test instance: with too few users nobody holds it and it cannot be worn as a title; the refresh of step 20 still gives it, and the wrapper takes it away by its next call; with enough users it is given by place, and kept when some of them leave the board. The mark and the sentence of the dashboard have their automatic tests, and were looked at in a browser against a stand-in (Chinese and English). After the hosted instance was brought up to date on 2026-12-21, the badge is in nobody's badges on the board there, and the instance tells the page that the board has to hold at least 100.
- The share image was checked in a browser against a stand-in for an instance: Chinese and English, light and dark, at a desktop's width and at a phone's; the picture itself was saved from the canvas and looked at (twelve in two rows, seven, and all sixteen — "Model Devotion", which has no art, drawn as a metal face with its glyph). "Copy image" really wrote to the test browser's clipboard; "Download image" has only the automatic tests — what the browser does with a download once it has it was not followed to a file on disk. The site address on these pictures was the one the test setup reported, not the hosted instance's. The hosted instance's web page was deployed on this version on 2026-12-21, but the share image has not been made for real there (it takes a sign-in). The path by which the macOS app saves and copies itself has only the automatic tests; none of it was looked at in a packaged desktop app.
- The theme unlocks were checked in a browser against a stand-in for an instance: Chinese and English, light and dark, at a desktop's width and at a phone's; for an account holding Veteran alone (two cards grey), for a visitor signed out holding nothing (three grey, two "Copy theme code" buttons left on the public page), and for one holding all three (none grey). The refused paste, the theme not worn by an account that has not earned it, and its return once earned have only the automatic tests. None of it was looked at in a packaged desktop app. After the hosted instance was deployed on 2026-12-21, the public `/themes` page was looked at there in a browser that is not signed in: the three that ask for a badge are grey and say to sign in and earn; the other two have "Copy theme code". Signed in has not been looked at on the hosted instance.
- **When this version was released, the tests on GitHub did not all pass.** The two Windows files were built on this machine, and the checks before the build passed: the validators, the local service's 343 tests (one more skipped) and the dashboard's 306 test files; this build does not run the Node tests under `desktop/test`. On GitHub the three Linux packages were built. Of the Node tests at the commit the tag is on, two failed on Linux and the same two on macOS (an arm64 machine): this fork's badge image tests dated their usage one to three days back, a week on the board starts on a Monday, the release day was a Monday, so the usage fell in the week before and nobody was on the week's board. The tests are changed — the first commit after the tag, `55721a3b`, touches that one test file alone; the tag was not moved, and what went out is the commit that was checked — and since then Linux has passed five times. The macOS package was built on an Intel machine, in a run without tests; no arm64 machine was given that day (GitHub said it was short of capacity). Two runs were made up on the Intel machine, and neither passed whole. Each lacked two of the Node tests, both among upstream's Qoder CN limits tests (the #1200 group), and not the same two in both. The second lacked 7 of the dashboard's, all in upstream's `CloudUsageExport.test.jsx`: the first ran past its 5 seconds, and the six after it followed from that; the first run's dashboard tests passed, the app's unit tests passed in the first run and were not reached in the second. None of that code and those tests has had a line changed since 2.2.5, and neither upstream sync touched them; the ones that failed pass on Linux, on arm64 macOS (at the tagged commit) and on this machine. So when the macOS package went out, no run of the tests on macOS had passed whole.

## [2.2.5] — 2026-12-17 · 上游 v1.5.57

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.5

### 这一版有什么

#### 新增

- **设置里的「资料」改叫「账号」，「云服务」单独列在左侧**。登录的入口原来藏在一个叫「资料」的分区里，不好找；现在这一项就叫「账号」，没登录时卡片上直接是「登录」。「云服务」从它里面拿出来，成为左侧单独的一项，打开就是「服务器」那一页（下拉列表在这里），改服务器不用再往里翻；下面还有「账号与设备」「工具与同步」两页。「账号」下面剩「账号」「公开主页」两页。2.2.1–2.2.4 的旧地址会自动跳到新的位置，账单、兑换码这些地方指向设置的链接也跟着改了。
- **换完服务器，直接问你要不要登录**。原来切换之后只是回到账号页，要自己再去找登录的地方；现在切换一完成、还没有登录的话，登录窗口直接弹出来，邮箱已经填好：在新服务器上刚建了账号的，窗口里说明验证邮件发到了哪里；没建的，说明这是哪台服务器。已经登录的不弹。
- **侧边栏样式有三套**。「设置 → 外观 → 侧边栏」里随时切换、立刻生效：「社区版 V2」（默认，就是现在这个样子）、「社区版 V1」（2.2.2–2.2.4 的样子，有新版本时品牌下面是一块带版本号的标志）和「官方原版」（原作者的布局）。
- **「功能对比」重写了，在线版多了一页「社区版多了什么」**。「关于 → 功能对比」原来只有一张三种用法逐项打勾的表，其中两行（切换服务器、测试连接）上游从 v1.5.56 起也有了，还标着「没有」。现在从上到下是：本分支的九个亮点（各注明从哪个版本起）；那张表，每一行用一句话说明这项是什么，标记会误导的格子里写明原因（比如社区云的排行榜一格写的是「每个实例自己的榜，还按工具分榜」）；最后是「怎么选」和各自的下一步。同一份内容也是在线版上的公开页面 `/features`（不用登录），介绍给别人时发这个链接就行；「云服务」页底部有入口，页面上的「复制这个页面的链接」一键复制。法文界面原来这一页整页是英文，现在是法文。
- **同步了上游 v1.5.46 到 v1.5.57**（2026-12-12 到 12-15 的 12 个版本）。下面几条是其中在这台程序里用得上的。没有带过来的有四样：只对官方云有意义的三样——iPhone 上的账号、Apple 登录、按设备同步额度读数（本分支的实例不收，见下面「已知限制」）；还有上游 v1.5.57 的「更新内容」弹窗和内置在安装包里的 1.5.x 更新说明，本分支有自己的更新弹窗，「关于 → 更新」里也有各版本的说明，那个弹窗里「更新后打开仪表盘」的开关倒是带了过来（见下面）。
- **用量可以按时刻筛选，多了一张「分析」表**（上游 #1073）。「用量」页选自定义日期范围时，可以再填开始时间和结束时间：按本机时区，每 30 分钟一段，不含结束时间，从某天几点几分到另一天几点分的用量都能单独看。数据明细里多了一个「分析」页，按工具、按模型列出请求数、Token、缓存命中率和估算速度（速度只用本机有计时的请求算），可以打开缓存命中率那一列，也能点「查看 CSV」把表复制出去。
- **排行榜有了「工具榜」**。榜单上方列出这段时间用得最多的工具、各有多少人在用、用了多少 Token（先列前五名，点「全部」看完整的）；点一个工具，榜就按这个工具的用量给开发者排名，点「所有工具总计」回到总榜。表格的列默认跟着工具榜前十名，也可以在「列」里自选，自选的列切换周期时保留，拖动排序照旧。连着官方云时是官方云的工具榜；自部署实例要重新部署两个排行榜函数才有，没升级的实例上写着「当前服务器暂不支持工具分榜」，榜单的其余部分照常。
- **额度页多了「本机额度账号」**（上游 #1163）。Codex、Qoder、Qoder CN 可以按目录各加一个账号（填那个账号自己的数据目录，就是环境变量 `CODEX_HOME`、`QODER_CONFIG_DIR`、`QODERCN_CONFIG_DIR` 指的那一种），给账号起名字，单独刷新一个，或者移除；Qoder 的积分下面有一小段最近几次读到的历史；TRAE CN 的积分也在这一页。
- **分享多了「战绩」和「星际」两张海报**（上游这一版新画的：用量趋势、最活跃的时段和各模型的占比），各带缩略图；「霓虹」（年度报告）还在。保存和分享的办法不变：复制图片、下载 PNG、分享到 X。
- **液态玻璃控件**。按钮、输入框、菜单换成上游新的液态玻璃样式，默认开着；不习惯，或者显卡吃力，可以在「设置 → 外观 → 液态玻璃」关掉，回到原来的控件。
- **本地成就「专情模型」**（上游 #1259，那里提议的名字是「单模型深潜」）。把一个模型用深：在同一个模型上累计的输出 Token，四档分别是 10 万、100 万、1000 万、1 亿。只算输出 Token，缓存回放和很长的上下文把总量撑大的那种不算。它和「项目游侠」「专情项目」「夜猫子」一样由这台设备自己算，登录了实例、开着「云同步」就跟着账号走。它还没有插画，显示的是一个图标。
- **读取上的新变化**：能读 Orca（Antigravity 的对话）、Gemini 的 JSONL 记录和 OpenCode 的多个数据目录；kiro-cli 装在 `~/.local/bin` 里时也找得到（从 Finder 或菜单栏启动的 macOS 程序原来找不到）；Cursor 的 Grok Bot 用量改从账单明细里读，个人和团队两边都有的只算一次，很大的导出也能读完；在配置文件里打开 `splitScanRoots`（默认关）后，Claude 和 Codex 的每个额外配置目录各算一个来源（名字是「工具@目录名」），不再并进同一个工具里（上游 #1137）；Codex 恢复过的会话在 UTC 以东的时区不再算错时间。
- **价格表**：MiniMax-M4-Highspeed、GPT-6.3 Astra 和 Healthcare、GPT-6.1 Terra、GPT-6 Luna Healthcare、Antigravity 的几个变体，本地的算法和官方云的一致。
- **其它**：环境变量 `TOKENTRACKER_LOCAL_HOSTS` 可以让本机的接口也接受指向别的域名（比如局域网里的电脑名）的请求；离线启动的程序联网后自己恢复登录（「正在重新连接…」）；Claude 的活动钩子在后台执行，不再拖住命令；macOS 的菜单栏可以只显示数字，电脑睡眠时暂停刷新，菜单栏的弹出窗口可以跨桌面空间显示。
- **v1.5.57 带来的**：「设置 → 外观」多了一项「起始范围」，选面板打开时先显示哪一段时间的用量（上游 #1282）；macOS 菜单栏程序的面板在没保存过选择时默认按「账号级」显示，保存过的照旧（上游 #1288）；额度页多了豆包（Doubao）订阅的额度窗口——5 小时、7 天和当月计划三档，读的是豆包桌面版本机的登录会话（上游 #934）。豆包不提供任何 Token 记录，所以只读额度、不读用量，免费账号没有窗口就不显示。
- **「更新后打开仪表盘」开关**（上游 #1089 的一部分）。装完更新后自动把面板带到最前面，默认关着；Windows 版在「设置 → 关于 → 更新」里。

#### 改进

- **更新标志小了**。有新版本时出现一颗绿色的圆钮，里面一个向上的箭头，不带版本号（原来带版本号的那一块太占地方）。鼠标停在上面、读屏软件读出来的还是「有新版本 vX.Y.Z」；点开是更新弹窗，打开时照旧向 GitHub 再问一次。「官方原版」布局里位置不变，在侧边栏底部、昼夜切换的旁边，只是换成了圆钮。社区版布局里位置也不变，在左上角品牌下方，只是从带版本号的那一块换成了圆钮；侧边栏收成窄条和手机抽屉里也有。
- **三处改用上游的做法**。这几样本分支原来各有一套，这次上游也做了，按上游的来：
  - 用量的时间筛选（上游 #1073）。2.2.1 起的「每天只看某个时间段」没有了，换成上游的「从某天几点几分到另一天几点几分」，也就是 #1073 要的写法。
  - 其它 Codex 账号的额度（上游 #1163）。2.2.1 起按配置文件 `scanRoots.codex` 自动列在 Codex 卡片里的那些栏没有了，换成上面的「本机额度账号」：在那一页把目录添加一次（填和配置文件里一样的目录），之后还能起名字、单独刷新。`scanRoots.codex` 本身照旧用于读取那些目录里的会话。
  - 分享弹窗。2.2.4 的两栏排版换成上游的；本分支的「特刊」卡片上游已经拿掉，所以没有了，「霓虹」保留。
- **Qoder 的会话文件读不到时，用量不再被清零**（上游 #1242）。本分支 2.2.1 先修过一半，这次换成上游的完整做法：有文件读不到的那一轮，读不到的不撤回，读得到的里面的新记录也先不采纳，等哪一轮能读全了一次补上。
- Grok 和 Cursor 的记账修正（上游 #1128）：个人和团队两边都有的记录只算一次。
- Codex 换了账号之后，不再沿用上一个账号的额度和它存在磁盘上的缓存。
- 「保存前测试连接」改由页面自己探测：向填的地址发一个请求，有回应就算连得上，没有回应只说连不上。原来是本机的服务替页面去探，能单独指出证书有问题；这一步本机服务不再参与，那个接口也去掉了（上游合并 #1084 之后的做法）。
- Windows：在程序里用 GitHub、Google 这类账号登录时，浏览器回到程序的那一页不再过早关掉，登录能走完（上游 #1275）；同步时建锁文件的那一瞬间被别的程序占着（EPERM）会重试几次，不再直接失败（上游 #1272）。
- **排行榜里点开一个人的资料窗口，模型明细挪到了最后**。原来模型列表夹在中间，用过几千个模型的人要翻很久才看得到活跃度和按服务商的分布。现在从上到下是：头部、四个数字、事实、成就、热力图、按服务商的分布、页脚，最后才是全部模型——先列前十个，点「显示全部 N 个模型」展开（展开后可以筛选）。
- **深色模式下，液态玻璃的控件是同一种底色了**（上游 v1.5.57）。透明玻璃铺在平底上几乎成了黑色，和着色的控件对不上；现在下拉框、输入框、次要按钮和侧边栏的 Star 按钮用同一种着色底。

#### 修复

- **成就跟着账号走，在网页版上也成立了**。开着「云同步」时本机算出的四枚徽章跟着账号走，这是 2.2.4 加的；但网页版（`token.lcean.com`，背后没有本机服务）被当成「这台设备没有结果」，从来不向账号去读，登录之后那一页仍是 0/15、全锁着，看上去就是没同步。现在网页版登录后也读账号里的徽章，和各台设备上显示的是同一份；网页版没有用量可报，只读不报。
- **徽章同步不再悄悄失败**。原来只问一次：登录刚恢复、令牌还没拿到，断网，服务器出错，都直接退回「仅本机」，页面上一个字也没有。现在登录还没恢复时先等一等；没有应答或服务器出错时隔 1 秒、4 秒各再问一次，网络恢复后再问一次；实在取不到，成就页上方会说明是哪种原因（服务器没有应答 / 服务器出了错 / 登录已失效 / 这台服务器还不能保存账号的徽章 / 服务器没有收下这台设备的报告），旁边有「重试」。再问的时候成就墙不会先清空。
- **不用打开「成就」页也会上报**。原来只有打开那一页的那一刻，这台设备才把本机算出的徽章报给账号；不开就永远不报，别的设备上也就看不到这台设备更好的结果。现在程序一开着就报一次（登录了、开着「云同步」时），之后每次用量同步到账号再报一次。徽章没变就不发，关着「云同步」或者没登录时什么都不发；发出去的仍然只是结果，不带用量。
- 服务器拒收报告的原因分得更清：只有实例自己说「不认识这枚徽章」，才把新徽章从这一轮的上报里拿掉；报告因为别的原因被拒时，仍然读账号里已有的徽章来显示。
- 法文界面少了一句「徽章跟着账号走」的说明（显示成了英文），补上了。

### 升级

- **Windows**：和之前一样，开着「自动更新」时安装包在后台下好，点「重启以更新」完成更新。
- **macOS**：2.2.1 起可以在应用内更新；2.2.0 及更早的版本自带的检查更新连的还是上游，需要到发布页手动下载一次安装包。
- **Linux**：到发布页下载新的安装包。
- **设置的地址变了**：「账号」是 `/settings?section=account`（`view=profile` 是公开主页），「云服务」是 `/settings?section=cloud`（打开就是服务器；`view=account`、`view=tools` 是另外两页）。旧地址会自动跳过去，收藏夹和文档里的链接不用改。
- **本分支的在线版**（2026-12-18 更新：已经按这一版重新部署，这一条里说要等的几样现在都在）：网页和实例上的函数（两个排行榜函数、收徽章的那个）在发布时都还没有按这一版重新部署。桌面程序里的变化（时间筛选、分析表、本机额度账号、新海报、更新标志、新成就、徽章的自动上报、同步的重试和提示）不依赖服务器，更新程序就有；排行榜的「工具榜」要等在线版重新部署之后才出现，现在那里写着「当前服务器暂不支持工具分榜」；「专情模型」在重新部署之前只显示这台设备自己算的，不跟别的设备同步；网页版上成就跟着账号走，也要等网页重新部署；公开的「社区版多了什么」页面（`/features`）和云服务页里去那里的入口，同样要等。

### 给自己部署实例的人

- 安装文件和数据库都没有变化，已装的实例不用重新运行安装器。
- **排行榜**：重新部署函数会换掉 `tokentracker-leaderboard` 和 `tokentracker-leaderboard-profile`。回应改成上游 v1.5.56 的形状：榜单的回应多了一个 `tools` 清单（每个工具的人数和 Token），每个人的条目多了 `tool_tokens`（按工具的用量）；带上 `tools=1` 时条目才带 `tool_tokens`，不带 `agent` 时是总榜，带 `agent=<工具>` 时是按这个工具的用量排的榜。2.2.4 的网页要读的 `sources` 和 `by_source` 还在，所以只换函数、不换网页，旧的网页照常显示它那一版按工具分列的榜。
- **成就**：新成就「专情模型」（`model_devotion`）和另外三个一样，通过 `tokentracker-device-badges` 上报和读回。重新部署函数后它才跟着账号走；没重新部署的实例不认识它，会拒收带着它的整份报告，这时桌面程序只报另外三个，新成就在那一页只显示这台设备自己的。安装文件和数据库不用动。
- **价格表**：重新部署函数还会换掉三个在实例上算账号金额的函数（`tokentracker-account-summary`、`tokentracker-account-daily`、`tokentracker-account-model-breakdown`），带上去这一版新增模型的价格。实例还没有换之前，账号口径（各台设备合计）的金额里这些模型按旧价格表算；本机口径的金额由桌面程序自己算，不受影响。
- **网页**：重新构建并部署，才有时间筛选、分析表、工具榜、本机额度账号、两张新海报、液态玻璃控件、更新标志、新成就、网页版上登录后读账号里的徽章，以及公开的「社区版多了什么」页面（`/features`）。先换函数还是先换网页都可以。

### 已知限制

- 「每天只看某个时间段」的筛选没有了（见上面「改进」）。要的话可以再做回来，和上游的写法并存。
- 原来写在配置文件 `scanRoots.codex` 里的其它 Codex 账号，不会自动出现在「本机额度账号」里，要在那一页添加一次。
- 分享的「特刊」卡片没有了。
- 本分支的在线版在发布时还没有重新部署（2026-12-18 已经部署，这一条已不成立）。工具榜和「专情模型」的跨设备同步在那里要等重新部署之后；网页版（`token.lcean.com`）上成就跟着账号走也要等网页重新部署，在那之前网页上登录后本机算的那几枚仍是锁着的。
- 新成就「专情模型」还没有插画，用的是图标；阈值（10 万、100 万、1000 万、1 亿输出 Token）是估的，没有对着真实分布标过。
- 液态玻璃控件、时间筛选、分析表、工具榜、本机额度账号、两张新海报和 Claude、Codex 配置目录分开读取，在这一版只经过自动测试和构建，没有在界面上逐个核对过。macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上运行过。
- 上游的额度读数同步没有带到本分支的实例上：桌面程序会把各家额度窗口最近一次读数交给所连的实例，本分支的在线版和自部署实例都拒收，一份也不保存。v1.5.57 起这份读数里还会带上没用完的重置额度的数量和到期时间（只有数量和时间，没有额度的编号、发放时间和类型），照旧拒收。隐私页里写了。
- 和之前一样：官方云上才算的十二枚成就，本分支的实例上在这一版还没有（2.2.6 起有，见上面「未发布」）。
- 「功能对比」那张表是照着上游 v1.5.57 的源码读的（2026-12-16），只和这一版一样新：上游以后加了什么，这里不会自己更新。
- 本分支的在线版上，公开的「社区版多了什么」页面（`/features`）在发布时要等网页按这一版重新部署才有（2026-12-18 已经部署）；在那之前打开这个地址看到的是首页。
- 这一版的界面改动——「账号」「云服务」两个分区、换完服务器弹出的登录窗口、三套侧边栏样式、资料窗口的新顺序、「功能对比」和 `/features` 页——是在构建好的网页上对着模拟的在线版核对过的（中文、英文和法文，深色和浅色，桌面宽度和手机宽度），没有在打包好的桌面程序里看过。资料窗口里的「显示全部 N 个模型」和筛选只有自动测试（核对时用的资料只有一个模型）。

---

### Changes in this release

#### Added

- **The Profile section of Settings is named Account, and Cloud is a section of its own in the sidebar again.** The way in to signing in sat inside a section called Profile, where it was hard to find; the section is called Account now, and signed out its card is a Sign in button. Cloud is taken out of it and stands in the sidebar on its own: it opens on the Server page (the dropdown is there), so changing servers takes no digging, with Account & devices and Tools & sync under it. What is left under Account is two pages, Account and Public profile. The addresses of 2.2.1 to 2.2.4 redirect to the new places, and the links to Settings from billing and redeem codes follow.
- **After a switch of server, the sign-in is asked for at once.** Switching used to end on the account page, leaving the way in to be looked for; now, the moment the switch is done and nobody is signed in, the sign-in window opens by itself with the email filled in: for an account the switch has just created, it says where the verification mail went; otherwise it says which server this is. Signed in already, nothing opens.
- **Three sidebar layouts.** Under Settings → Appearance → Sidebar, switched at any time and at once: Community V2 (the default, the one there now), Community V1 (as in 2.2.2–2.2.4, with the versioned update mark under the brand) and Original (the original project's layout).
- **The comparison page is written again, and the hosted instance has a public page for what the community edition adds.** About → Compare used to be one table of ticks for the three ways to run it, with two rows (switching servers, testing the connection) still marked "not available" for the official cloud although upstream has had them since v1.5.56. Now it reads top to bottom: this fork's nine highlights (each with the version it came in); the table, each row saying in one line what the capability is, and a cell that would mislead by its mark alone saying why (the community cloud's leaderboard, for one: "Each instance its own, with a board per tool"); and last which way is for whom, with the step to take. The same is a public page of the hosted instance, `/features` (no sign-in needed), to send people to instead of saying it all again; the Cloud page has a link to it, and "Copy the link to this page" on the page copies the address. The French interface had this whole page in English; it is French now.
- **Upstream v1.5.46 to v1.5.57 is synced** (the twelve versions of 2026-12-12 to 12-15). The entries below are what reaches this app. Four things did not come over: the three that concern the official cloud alone — the iPhone account, Apple sign-in and the per-device sync of quota readings (which this fork's instances refuse; see "Known limitations" below) — and upstream v1.5.57's What's New dialog with the 1.5.x release notes built into the package: this fork has its own updates dialog and the notes of every version under About → Updates, while the "Open dashboard after updates" switch from that dialog did come over (see below).
- **Usage can be filtered by time of day, and there is an Analysis table** (upstream #1073). With a custom date range on the Usage page, a start time and an end time can be given too: in this device's time zone, in 30-minute steps, the end time not included, so the usage from one day at a given time to another day at a given time can be read on its own. The data details gain an Analysis tab that lists, by tool and by model, the requests, the tokens, the cache hit rate and an estimated speed (from this device's timed requests alone); the cache hit rate column can be switched on, and "View CSV" copies the table out.
- **The leaderboard has tool rankings.** Above the board stand the tools used most in the period, with how many people used each and how many tokens (the first five, and all of them under "All"); click a tool and the board ranks developers by their usage of it, and "All tools" comes back to the overall board. The table's columns follow the top ten tools by default, or can be chosen under "Columns", and a choice of one's own is kept when the period changes; dragging is as before. On the official cloud it is the official cloud's; on a self-hosted instance it takes the two leaderboard functions deployed again, and an instance not upgraded says "Tool rankings are unavailable on this server." with the rest of the board as it was.
- **The Limits page has "Accounts on this device"** (upstream #1163). A Codex, Qoder or Qoder CN account can be added by its directory (the account's own data folder, the kind the environment variables `CODEX_HOME`, `QODER_CONFIG_DIR` and `QODERCN_CONFIG_DIR` name), given a name, refreshed on its own or removed; under Qoder's credits is a short history of the last few readings; TRAE CN's credits are on this page too.
- **Two posters join the share dialog, "Stats" and "Orbit"** (drawn upstream for this version: the usage trend, the busiest hours and each model's share), each with a small picture of itself; "Neon" (the annual report) stays. Saving and sharing are as before: copy the image, download a PNG, share on X.
- **Liquid Glass controls.** Buttons, text fields and menus take upstream's new Liquid Glass look, on by default; to have the former controls back, or when the graphics card is hard put to it, turn "Liquid Glass" off under Settings → Appearance.
- **A local achievement, Model Devotion** (upstream #1259). For using one model in depth: the output tokens one person has had from a single model, in all, with the four tiers at 100 thousand, 1 million, 10 million and 100 million. Only output tokens count; a large total from cache replays and long contexts does not. Like Project Hopper, Project Devotion and Night Owl it is computed on this device and, signed in to an instance with cloud sync on, follows the account. It has no picture yet and shows an icon.
- **New in what is read**: Orca (Antigravity's conversations), Gemini's JSONL records and OpenCode's several data folders; a kiro-cli in `~/.local/bin` is found too (a macOS app started from the Finder or the menu bar used to miss it); Cursor's Grok Bot usage is read from the billing items, an event in both the personal and the team feed is counted once, and very large exports are read to the end; with `splitScanRoots` on in the config file (off by default), each extra Claude or Codex profile folder is filed as a source of its own, "<tool>@<folder>", instead of being added into the same tool (upstream #1137); a session Codex resumed is no longer timed wrong east of UTC.
- **Prices**: MiniMax-M4-Highspeed, GPT-6.3 Astra and Healthcare, GPT-6.1 Terra, GPT-6 Luna Healthcare and several Antigravity variants, the same on this device as on the official cloud.
- **Also**: the environment variable `TOKENTRACKER_LOCAL_HOSTS` lets this device's API take requests addressed to other host names too (a computer's name on the local network, say); an app started offline recovers its sign-in by itself once it is online ("Reconnecting…"); Claude's activity hooks run in the background and no longer hold up a command; on macOS the menu bar can show numbers only, refresh pauses while the computer sleeps, and the menu bar's popover can show across desktop spaces.
- **What v1.5.57 brings**: Settings → Appearance has "Opening range", the range of usage the dashboard shows when it opens (upstream #1282); the Mac menu bar app's dashboard opens Account-wide when no choice was saved, and keeps a saved This device (upstream #1288); the Limits page has the credit windows of a Doubao subscription — 5 hours, 7 days and the plan month — read from the Doubao desktop app's session on this machine (upstream #934). Doubao keeps no token accounting anywhere, so this reads limits and no usage, and a free account with no windows shows none.
- **An "Open dashboard after updates" switch** (part of upstream #1089). Brings the dashboard to the front once an update is installed; off by default, and on Windows under Settings → About → Updates.

#### Improved

- **The update mark is smaller.** When there is a newer release, a round green button with an upward arrow appears, with no version on it (the pill with the number took too much of the row). Its tooltip, and what a screen reader says, is still "Update available vX.Y.Z"; it opens the updates sheet, which asks GitHub again as it opens. In the Original layout it is where it was, at the bottom of the sidebar beside the theme switch, as a round button now. In the community layout it is where it was too, under the brand at the top left, a round button now instead of the pill with the version; it is in the collapsed rail and the phone's drawer as well.
- **Three things follow upstream's way.** This fork had its own of each, upstream has made its own since, and upstream's is taken:
  - The time filter of usage (upstream #1073). The "only between these hours, every day" of 2.2.1 is gone, for upstream's "from that day at that time to that day at that time", which is what #1073 asked for.
  - The limits of other Codex accounts (upstream #1163). The columns that 2.2.1 listed under the Codex card from the config file's `scanRoots.codex` are gone, for "Accounts on this device" above: add the directory there once (the same directory as in the config file), and it can be named and refreshed on its own afterwards. `scanRoots.codex` is still what has the sessions in those folders read.
  - The Share dialog. The two-column layout of 2.2.4 gives way to upstream's; this fork's "Broadsheet" card was dropped upstream and is gone, while "Neon" stays.
- **Qoder's usage is no longer wiped when a session file cannot be read** (upstream #1242). This fork had mended half of it in 2.2.1; upstream's whole fix is taken now: in a round with a file it cannot read, nothing it cannot read is retracted and no new record in the files it can read is admitted either, until a round that reads everything and catches up at once.
- Grok and Cursor accounting is set right (upstream #1128): a record in both the personal and the team feed is counted once.
- After a switch of Codex account, the previous account's limits and what it kept on disk are not used again.
- "Test the connection" now probes from the page itself: one request to the address, and any answer counts as reachable; when nothing answers, it says only that. It used to be this device's server that asked for the page, and could point at a certificate; the server has no part in it now, and that endpoint is gone (as upstream made it when #1084 was merged).
- Windows: signing in with a GitHub or Google account inside the app now finishes — the page the browser comes back to no longer closes too soon (upstream #1275); a lock file that is held by another program for an instant while it is made (EPERM) is retried a few times instead of failing at once (upstream #1272).
- **In the profile a click on the board opens, the list of every model has moved to the end.** It used to sit in the middle, so someone with thousands of models had to scroll a long way to reach activity and the split by provider. Now it reads: the header, the four numbers, the facts, the achievements, the heatmap, the split by provider, the footer, and last all the models — the first ten, with "Show all N models" to expand them (and a filter once expanded).
- **In dark mode, the Liquid Glass controls share one tinted surface** (upstream v1.5.57). Clear glass over flat panels read as near-black and did not match the tinted controls; selects, text fields, secondary buttons and the sidebar's Star button now use one tinted surface.

#### Fixed

- **Achievements follow the account on the web dashboard too.** That the four badges a device computes follow the account while cloud sync is on came in 2.2.4; but the web dashboard (token.lcean.com, with no local server behind it) was taken for "a device with nothing computed" and never asked the account, so signed in there the page still read 0/15, all locked — which looked like no sync at all. The web dashboard now reads the account's badges once signed in and shows the same ones the devices do; with no usage of its own to report, it only reads.
- **The badge sync no longer fails in silence.** It used to ask once: a sign-in still being restored, no network, a server error — each fell straight back to "this device's own", without a word on the page. Now it waits for the sign-in's token at the first frames; asks again a second and four seconds on when nothing answers or the server erred, and once more when the network is back; and when the account truly cannot be asked, the achievements page says which it was (the server did not answer / answered with an error / the sign-in is no longer valid / this server does not keep badges for an account yet / it did not take this device's report), with "Try again" beside it. Asking again does not blank the wall first.
- **The badges are reported without the achievements page being opened.** A device used to report the badges it computed only at the moment that page was opened; if it was never opened, nothing was ever reported, and the other devices never saw this one's better results. Now the app reports once from the moment it is open (signed in, with cloud sync on), and again after every upload of usage to the account. Unchanged badges are not sent; with cloud sync off or signed out nothing is sent at all; and what is sent is still the result alone, never the usage.
- A refused report is told apart better: the new badge is left out of this run's reports only when the instance says itself that it does not know it; a report refused for another reason is followed by a read, so the account's badges are still shown.
- The French interface was missing the sentence that the badges follow the account (it showed in English); it is there now.

### Upgrading

- **Windows**: as before, with automatic updates on the package downloads in the background and installs on Restart to update.
- **macOS**: from 2.2.1 on the app updates in the app; the 2.2.0 and earlier apps still follow upstream with their own check, so download the package from the release page once by hand.
- **Linux**: download the new package from the release page.
- **The addresses of Settings changed**: Account is `/settings?section=account` (`view=profile` is the public profile page) and Cloud is `/settings?section=cloud` (it opens on Server; `view=account` and `view=tools` are the other two pages). Old addresses redirect, so bookmarks and documents need no change.
- **This fork's hosted instance** (updated 2026-12-18: it has been deployed again on this version, and everything this entry said to wait for is there now): neither its web page nor its functions (the two leaderboard ones and the one that takes a device's badges) had been deployed again on this version at release. What changed inside the desktop app (the time filter, the Analysis table, accounts on this device, the two posters, the update mark, the new achievement, the badges' being reported from the moment the app is open, the sync's retries and its word when it fails) needs no server and is there once the app is updated; the leaderboard's tool rankings appear on it only once it is deployed again, and until then it says "Tool rankings are unavailable on this server."; until then too, Model Devotion shows what this device computed by itself and does not follow the account; achievements following the account on the web dashboard waits for the web page to be deployed again, and so does the public page for what the community edition adds, `/features`, with the Cloud page's link to it.

### For those who run their own instance

- The install SQL and the database do not change, so an installed instance does not have to run the installer again.
- **Leaderboard.** Deploying the functions replaces `tokentracker-leaderboard` and `tokentracker-leaderboard-profile`. Their answers take upstream v1.5.56's shape: the board's answer gains a `tools` list (each tool's users and tokens) and each entry gains `tool_tokens` (its usage by tool); an entry carries `tool_tokens` only with `tools=1`; without `agent` the board is the overall one, with `agent=<tool>` it is ranked by that tool's usage. The `sources` and `by_source` that the 2.2.4 web page reads are still there, so an older page on the new functions shows its own column-for-each-tool board as before.
- **Achievements.** The new achievement, `model_devotion`, is reported and read back through `tokentracker-device-badges` like the other three. It follows the account once the functions are deployed again; an instance not deployed again does not know it and refuses the whole report that carries it, whereupon the desktop app reports the other three alone, and on that instance the new one shows what this device computed by itself. The install SQL and the database need nothing.
- **Prices.** Deploying the functions again also replaces the three that work out what an account's usage comes to on the instance (`tokentracker-account-summary`, `tokentracker-account-daily` and `tokentracker-account-model-breakdown`), which carry the prices of the models new in this version. Until an instance has them, the account-wide cost of these models is worked out with the old table; what one device's own usage comes to is worked out in the desktop app and does not change.
- **Web page.** Rebuild and deploy it for the time filter, the Analysis table, tool rankings, accounts on this device, the two posters, the Liquid Glass controls, the update mark, the new achievement, the web dashboard's reading the account's badges once signed in, and the public page for what the community edition adds (`/features`). The functions and the page can go in either order.

### Known limitations

- The "only between these hours, every day" filter is gone (see under Improved). It can be made again, beside upstream's, if it is wanted.
- The other Codex accounts listed in the config file's `scanRoots.codex` do not appear under "Accounts on this device" by themselves; add them there once.
- The "Broadsheet" share card is gone.
- This fork's hosted instance had not been deployed again at release (it was on 2026-12-18, and this entry no longer holds). Tool rankings waited for it there, and so did Model Devotion's following the account; so did achievements following the account on the web dashboard (token.lcean.com) — until the web page was deployed again, the badges a device computes stayed locked there, signed in or not.
- The new achievement, Model Devotion, has no picture and shows an icon; its thresholds (100 thousand, 1 million, 10 million and 100 million output tokens) are an estimate and were not set against the real spread.
- The Liquid Glass controls, the time filter, the Analysis table, tool rankings, accounts on this device, the two posters and the split of Claude and Codex profile folders have, in this version, only the automatic tests and the build behind them; nobody has gone through them one by one on screen. The macOS and Linux packages are built on GitHub's build machines and have not been run on a real Mac or Linux desktop.
- Upstream's sync of quota readings is not on this fork's instances: the desktop app hands each provider's latest reading of its quota windows to the instance it is on, and this fork's hosted instance and a self-hosted one refuse it and keep none. From v1.5.57 on that reading also carries the count and the expiry times of unused reset credits (a count and times, never a credit's ID, grant time or type), which is refused the same way. The privacy page says so.
- As before: the twelve achievements computed on the official cloud alone are not on this fork's instances in this version (from 2.2.6 they are; see Unreleased above).
- The comparison table was read against the original project's v1.5.57 (2026-12-16) and is only as new as that: whatever upstream adds later does not update it by itself.
- On this fork's hosted instance the public page for what the community edition adds (`/features`) was there at release only once the web page was deployed again on this version (it was, on 2026-12-18); until then that address showed the home page.
- This version's interface changes — the Account and Cloud sections, the sign-in window after a switch, the three sidebar layouts, the profile's new order, the comparison page and `/features` — were gone through on the built web page against a simulated instance (Chinese, English and French; dark and light; desktop and phone width), not in the packaged desktop apps. "Show all N models" and the filter in the profile have the automatic tests alone (the profile used for the check had one model).

## [2.2.4] — 2026-12-14 · 上游 v1.5.44

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.4

### 这一版有什么

#### 新增

- 在官方云有账号的用户，可以把那边保存的用量带过来（仅桌面程序）：「设置 → 账号 → 官方云账号」里多了一行「从官方云导入历史用量」。登录一次官方云，面板列出这个账号在官方云上的设备，勾选要带过来的，按天读出来传到这台服务器；每台设备成为这个账号名下的一条设备记录，名字以「官方云」开头，在「用量」页把范围选成「账号级」就能看到（在桌面程序里，这需要「云同步」开着）。每一天带过来的是当天的总量和各个模型的用量，和官方云算出来的一样；一天之内按小时的明细不带，费用由这台服务器按自己的价格表计算。密码只发给官方云的登录接口；换回来的令牌只留在程序的内存里，只用于官方云，发给这台服务器的只有勾选的用量。已经在这台服务器上传的设备会被算两遍，所以默认不选。以后再导入一次，只会补上之后的日子，不会重复计算。服务器不用升级。
- **从文件导入历史用量**：官方云只对订阅中的账号、试用中的账号，以及订阅结束不超过 30 天的账号开放历史，其余账号读不了。从官方云导入的窗口遇到这种账号，或者从这台电脑连不上官方云时，现在会指向另一条路，连不上时还会说明代理怎么填；「设置 → 账号」里也多了一行「从文件导入历史用量」：选一个桌面程序用「导出本机用量」保存的文件（官方程序的或本程序的），那台电脑逐小时的用量就作为一条新的记录带过来。不经过官方云，网页上也能用。文件就是这台电脑自己的导出时，桌面程序只带过来本机上已经没有的日子，不和本程序自己读到的用量算两遍；在网页上，或者本机的历史读不到时，整份带过来，窗口会说明之后怎么合并两条记录。同一台电脑日后再导出的文件落在同一条记录里，不会翻倍。服务器不用升级。
- **给自己部署实例的人**：实例可以用 GitHub、Google 或微软账号注册和登录。登录页和桌面程序里的按钮上游早就写好了，缺的是把在各平台登记的应用放到实例上这一步：新增脚本 `server/self-host/configure-signin.cjs`，走管理接口登记，不用重启；它同时把网页和桌面程序的回到地址放进实例的允许清单（清单原来空着的话，就从任何地址都可以变成只有这两个），再检查每种方式、每个回到地址都能在实例上起一个登录。回调地址、各平台的登记处和并账号的规则写在部署指南新的一节「用 GitHub、Google 或微软账号登录」里。本分支的在线版还没有登记任何应用，登录页上暂时不会出现这些按钮。
- 登录页上微软的按钮有了图标：四个方块，和旁边的文字同色。

#### 改进

- 排行榜按实际在用的工具分列（自部署实例）。原来只有写死的十种工具各占一列（Codex、Claude、Gemini、Cursor、Kiro、Copilot、Kimi、OpenCode、OpenClaw、Hermes），其余全进「其他」：在本分支的在线版上，用量前五里有三种（ZCode、WorkBuddy、Antigravity）都在「其他」里，而 Gemini、Kiro、Copilot、Kimi 四列一直是 0。现在榜单上每个有人用的工具各占一列，按用量从大到小排，最多十列，多出的并进「其他」；没人用的工具不再占列，「其他」里没有东西时这一列也不出现。本周、本月和全部时间各算各的，所以切换时间段时列会跟着变。列照旧可以拖动排序，顺序会记住，以前记下的也算。个人主页的「按 Provider 分布」同样逐个列出工具，不再把它们并成 Other。连着官方云时还是原来的十列。这要服务器重新部署两个排行榜函数、重新部署网页；没升级的实例照旧显示十列。
- 左下角的账号有名字了。原来只有连着官方云时才去取账号的显示名称，在本分支的在线版和自部署实例上，那里只画一个头像；现在只要服务器上存着公开主页的显示名称就用它，没有就用账号自己的名字（登录时带的，没带时是邮箱 `@` 前面的部分）。实例上没有公开主页这个功能（2.2.0 之前装的）时，取不到就直接用账号自己的名字。
- 侧边栏（社区版布局）重新安排。Star 按钮挪到左上角、品牌旁边，就是原来「收起侧边栏」按钮的位置；「收起侧边栏」挪到左下角，和昼夜模式切换并排，做成一样的小圆按钮。「账号」那一组的三个页面不再占侧边栏的列表，收进左下角账号的菜单：点账号，向上弹出「个人资料、成就、设置」，没登录时第一项是「登录」。当前页面对应的那一项会标出来，它的页面打开着时左下角的账号也像列表里的当前页一样高亮。键盘上，Enter 打开后落在第一项，上下键在各项之间走，Esc 关闭并回到账号。侧边栏收起成窄条、手机抽屉里也是同样的菜单。有新版本时，「更新」按钮独自在品牌下方（原来和 Star 并排），它出现时下面的页面列表会往下挪一行。「设置 → 外观 → 侧边栏项目」的列表里不再有这三个页面，那里写明了它们在账号菜单里；命令面板照样能搜到它们。「官方原版」布局没有变。
- 排行榜的个人主页（`/u/<用户 ID>`）重新排版。顶上是渐变的横幅，头像、名字、GitHub、连续使用的天数和名次压在横幅上（前三名的名次分别是金、银、铜）；下面一排四个数字：总 Token、总花费、活跃天数、日均花费。再往下是五张卡片：「用量趋势」可以按月、按周、按日看，最高的一个和进行中的一个用别的颜色，鼠标停在柱上或者用方向键走到柱上能看到是多少；「使用的工具」按用量大小列出工具和各占多少；「活跃度」是最近 365 天的热力图；「概览」是当前和最长连续使用的天数、最好的一天、最常用的模型和用过的模型数；「模型用量」里每个模型一条，分色画出输入、缓存读取、缓存写入、输出和推理各占多少，右边是数量和花费。看别人的主页时，登录了有一个去自己主页的按钮，没登录有一个「我也要上榜」；看自己的主页时可以复制主页链接（服务器能做徽章图片时，还能复制 README 徽章）。手机上五张卡片排成一列。实例没有的功能（点赞、徽章图片、成就）照旧不显示，也不再留着空的位置。
- 排行榜里点一个人弹出的资料窗口整理过：没有成就时不再画一个空的「成就」标题；模型列表里名字、数量和费用排在同一行，点前面的小箭头展开细分；「最长」的天数和最好的一天照界面语言写，不再夹着英文。
- 「分享」弹窗重新排版。左边是卡片的预览，整个卡片都看得见（原来的预览按固定的比例缩小，窗口矮的时候只能看到上半截），下面写着存出来的图片是多大；右边是显示名称、两种样式（「霓虹」和「特刊」，各带一张缩略图）和「保存或分享」：复制图片、下载 PNG、分享到 X。手机上上下排。霓虹卡片上的月份跟着界面语言走（原来固定是英文缩写），页脚「Token Tracker」旁边多了一枚「社区版」标识。

### 升级

- **Windows**：和之前一样，开着「自动更新」时安装包在后台下好，点「重启以更新」完成更新。
- **macOS**：2.2.1 起可以在应用内更新；2.2.0 及更早的版本自带的检查更新连的还是上游，需要到发布页手动下载一次安装包。
- **Linux**：到发布页下载新的安装包。
- **本分支的在线版**：两个排行榜函数和网页在 2026-12-13 已经重新部署，按工具分列的排行榜、左下角的账号名、新的个人主页和分享弹窗现在就能用。网页还没有按这一版重新部署，所以网页上暂时没有「从文件导入历史用量」这一行；桌面程序里有。从官方云导入历史用量照旧要在桌面程序里进行。

### 给自己部署实例的人

- 安装文件和数据库都没有变化，已装的实例不用重新运行安装器。重新部署函数会换掉两个排行榜函数：`tokentracker-leaderboard` 和 `tokentracker-leaderboard-profile`，回应里多了榜单上的工具清单（`sources`）和每个人的用量按工具的拆分（`by_source`）；只换这两个也可以。
- 重新构建并部署网页，才有按工具分列的排行榜、左下角的账号名、新的个人主页和分享弹窗。两样先后无所谓：旧网页读新函数、新网页读旧函数，都还是固定的十列。
- 登录方式和从文件导入都不改安装文件、函数和数据库。要让实例接受 GitHub、Google 或微软账号登录，按部署指南的「用 GitHub、Google 或微软账号登录」一节在各平台登记应用，再用安装包里的 `configure-signin.cjs` 登记到实例上，不用重新部署函数。「从文件导入历史用量」不用升级服务器；网页要重新构建并部署后才有这一行。

### 已知限制

- 从官方云导入要在桌面程序里进行；在网页上这一行是灰的，旁边写着原因，并指向「从文件导入历史用量」。
- 官方云把这段历史开放给订阅中、试用中的账号，以及到期不超过 30 天的账号，最多往回两年；其它账号会看到说明，从官方云带不过来，可以改用「从文件导入历史用量」。
- 官方云上按账号记的用量（Cursor、Trae CN 这类订阅账号的用量）不属于哪台设备，不随设备带过来。一个模型经几个工具用过时，它的用量都记在这段时间里用得最多的那个工具名下。
- 整个过程是对着官方云接口的源码写的，在模拟的官方云上核对过（单元测试，加上在构建好的程序里从登录到上传走了一遍），没有用真实的官方云账号核对过。测试的人反馈过「拉取有问题」，是哪一种原因（连不上官方云、账号不开放历史，还是在网页上操作）还没有确认；从文件导入是另一条路。
- 带过来的记录建出来之后删不掉：实例上没有删除设备记录的函数，只能改名，或者合并进另一条记录。
- 两条导入路线上传用的是同一段代码。2026-12-13 用测试账号在本分支的在线版上传过一个 3 行的文件：记录建了出来，再传一次没有翻倍。从官方云读取的那一半——登录官方云、读设备清单和按天的用量——是照官方云接口的源码写的，没有用真实的官方云账号核对过。
- 侧边栏的新布局是在构建好的程序里对着模拟的在线版核对过的（中英文和德文、深色和浅色、桌面宽度和手机抽屉、键盘操作）。
- 排行榜按工具分列，是在浏览器里对着在线版榜单的一份数据核对过的（中英文、深色和浅色、桌面和手机宽度）；本分支的在线版已经重新部署，自部署的实例见部署指南的「日常维护」。
- 新的个人主页、资料窗口和分享弹窗，是在构建好的程序里对着一份模拟的在线版核对过的（中英文、深色和浅色、桌面宽度和手机宽度，自己的、别人的和没登录时看到的样子）。
- 把分享卡片存成图片这最后一步，在用来核对的无人值守浏览器里跑不完（换成改动前的代码也一样），所以这次核对到的是图片生成前的那一步：卡片的内容、月份和颜色都对，但还没有人看过用新版弹窗存出来的图片。
- 用 GitHub、Google 或微软账号登录，带真实应用的完整流程还没有在任何实例上从头走过一遍；脚本照 InsForge v2.3.5 的源码写，并用一个同样路由的假实例测过，在本分支的在线版上只确认到实例的回答和源码一致。
- InsForge 按邮箱把第三方登录并到已有的账号上，不检查那个账号的邮箱是不是本人验证过。实例开放注册又不要求验证邮箱时，别人可以先用一个不属于他的邮箱注册；邮箱的主人此后第一次用第三方账号登录，进的就是这个别人设了密码的账号。已经在实例上有账号的人不受影响。这是平台的行为，本分支改不了，部署指南那一节里写了。

---

### Changes in this release

#### Added

- Someone with an account on the official cloud can bring the usage kept there over (inside the desktop app only): Settings → Account → Official cloud account gains a row, "Import from the official cloud". After one sign-in to the official cloud, the panel lists that account's devices there; the ones ticked are read a day at a time and handed to this server, each as a device record of the account whose name starts with "Official cloud", seen on the Usage page with the data scope set to Account-wide (which, inside the desktop app, takes Cloud sync being on). What comes over of a day is its total and what each model had of it, as the official cloud worked them out; the hours inside a day do not, and the cost is worked out by this server's own price table. The password goes to the official sign-in only; the token that comes back stays in the app's memory, is used for the official cloud alone, and the only thing that reaches this server is the usage that was ticked. A device that uploads to this server already would be counted twice, so it is left out by default. Bringing the history over again only adds the days since and counts nothing twice. No server has to be upgraded.
- **Bring a history over from a file**: the official cloud opens its history only to accounts with a subscription, a trial, or one that ended within the last 30 days, and no other account can read it. Where the import from the official cloud meets such an account, or cannot reach the official cloud from this computer, its window now points to the other road, and says how a proxy is set where it cannot; and Settings → Account has a new row, "Bring your history over from a file": choose a file a desktop app saved with "Export this device" — the official app's or this app's — and that machine's usage, hour by hour, comes over as one new record. The official cloud is not involved, and it works on the web. When the file is this computer's own export, the desktop app brings over only the days this computer no longer has, so nothing is counted twice beside what this app reads itself; on the web, or where this computer's own history cannot be read, the whole file comes over and the window says how to merge the two records afterwards. A later export from the same machine lands in that same record, so nothing doubles. No server upgrade is needed.
- **For those who run their own instance**: the instance can register and sign in with a GitHub, Google or Microsoft account. The buttons on the sign-in page and in the desktop app were written upstream long ago; what was missing was putting the applications registered with each provider onto the instance. A new script, `server/self-host/configure-signin.cjs`, registers them through the management API with no restart; it also puts the web page's and the desktop app's return addresses on the instance's list of allowed addresses (a list that was empty goes from any address to these two alone), then checks that every way and every return address can start a sign-in on the instance. The callback addresses, where to register with each provider and how accounts are matched are in a new section of the deployment guide, "Signing in with a GitHub, Google or Microsoft account". This fork's hosted instance has no application registered yet, so its sign-in page shows none of these buttons for now.
- The Microsoft button on the sign-in page has a mark: four squares, in the colour of the text beside them.

#### Improved

- The leaderboard has a column for each tool in use (on a self-hosted instance). It had ten fixed columns (Codex, Claude, Gemini, Cursor, Kiro, Copilot, Kimi, OpenCode, OpenClaw, Hermes) and put every other tool into one more, "other": on this fork's hosted instance three of the five largest — ZCode, WorkBuddy, Antigravity — were all in there, under four columns that held nothing. Now each tool somebody on the board used has a column, the largest first, up to ten (the rest go to "other"); a tool nobody used takes no column, and "other" is not shown when nothing is in it. This week, this month and ever are each worked out on their own, so the columns change with the period. Columns can still be dragged and the order is remembered, an order remembered from before included. The "By provider" list on a profile page names each tool in the same way, instead of folding them into Other. On the official cloud the board is upstream's, as before. It takes the two leaderboard functions and the web page deployed again; an instance not upgraded shows the ten columns as it did.
- The account at the bottom of the sidebar has a name. Only the official cloud was asked for the account's display name, so on this fork's hosted instance and on a self-hosted server nothing was drawn there but the picture; now the display name the server keeps on the public profile is used wherever there is one, and otherwise the account's own name — the one it signed in with, or the part of the address before the `@` when there is none. An instance that has no public profile (one installed from before 2.2.0) cannot answer, and the account's own name stands in.
- The sidebar (community layout) is rearranged. The Star button moves to the top left beside the brand, where the collapse control was; the collapse control moves to the bottom left beside the theme switch, as the same kind of round button. The three pages of the Account group no longer take room in the sidebar's list: they are in the menu of the account at the bottom left — click the account and Profile, Achievements and Settings open upward, with Sign in first for a reader who is not signed in. The entry of the page that is open is marked, and the account is lit while one of its pages is open, as the current page of the list is. On the keyboard, Enter opens with the focus on the first entry, the arrows walk the entries, and Escape closes and comes back to the account. The sidebar collapsed to a rail and the phone's drawer have the same menu. When there is an update, its button sits under the brand alone (it used to be beside the Star), and the list of pages moves down a row while it is there. The list under Settings → Appearance → Sidebar items no longer has the three pages and says where they are; the command palette still finds them. The Original layout is as it was.
- The leaderboard's profile page (`/u/<user ID>`) is laid out again. A gradient band runs along the top, with the picture, the name, GitHub, the streak and the rank on it (the first three ranks gold, silver and bronze); under it a row of four numbers: total tokens, total cost, active days and cost a day. Then five cards: Usage trend by month, week or day, the highest stretch and the one in progress in their own colours, with the amount on hover or when the arrow keys reach a bar; Tools lists each tool with its share, largest first; Activity is the heatmap of the last 365 days; At a glance has the current and the longest streak, the best day, the most-used model and how many models were used; Models has a row a model, coloured by how much of it was input, cached input, cache writing, output and reasoning, with the amount and the cost beside. A signed-in reader of someone else's page has a button to their own page and a reader who is not signed in has "Join the leaderboard"; on the reader's own page the link can be copied (and the README badge where the server can make one). On a phone the five cards come one under another. What the instance does not have (likes, badge images, achievements) is still not drawn, and no empty place is left for it.
- The profile window that opens from a person on the leaderboard is tidied: no heading of achievements over nothing when there are none; in the list of models the name, the amount and the cost sit on one line, with a small arrow in front that opens the breakdown; the longest streak and the best day are written in the page's language, without English left in.
- The Share dialog is laid out again. On the left the card as it will look, whole (the preview used to be scaled by a fixed share, and in a short window only its top half was seen), with the size of the picture that will be saved under it; on the right the display name, the two looks (Neon and Broadsheet, each with a small picture of itself) and Save or share: copy the image, download a PNG, share on X. On a phone the two halves come one under the other. The months on the neon card follow the page's language (they were English abbreviations, always), and a chip of the edition sits beside Token Tracker in its footer.

### Upgrading

- **Windows**: as before, with automatic updates on the package downloads in the background and installs on Restart to update.
- **macOS**: from 2.2.1 on the app updates in the app; the 2.2.0 and earlier apps still follow upstream with their own check, so download the package from the release page once by hand.
- **Linux**: download the new package from the release page.
- **This fork's hosted instance**: its two leaderboard functions and its web page were redeployed on 2026-12-13, so the leaderboard's column for each tool, the account's name at the bottom of the sidebar, the new profile page and the Share dialog are available there now. The web page has not been deployed again on this version, so the web does not show the row "Bring your history over from a file" yet; the desktop app has it. Bringing a history over from the official cloud still takes the desktop app.

### For those who run their own instance

- The install SQL and the database do not change, so an installed instance does not have to run the installer again. Deploying the functions replaces two, `tokentracker-leaderboard` and `tokentracker-leaderboard-profile`, whose answers now carry the list of tools on the board (`sources`) and each person's usage split by tool (`by_source`); those two alone can be deployed.
- Rebuild and deploy the web page as well, for the leaderboard's column for each tool, the account's name at the bottom of the sidebar, the new profile page and the Share dialog. The two can go in either order: an old page reading the new functions, or a new page reading the old ones, still shows the ten fixed columns.
- Neither the sign-in ways nor the import from a file change the install SQL, the functions or the database. To let an instance take a GitHub, Google or Microsoft account, register an application with each provider as in "Signing in with a GitHub, Google or Microsoft account" in the deployment guide, then put them on the instance with `configure-signin.cjs`, which is in this package; no function has to be deployed again. The import from a file needs no server upgrade; its row appears on the web once the web page is built and deployed again.

### Known limitations

- The import from the official cloud runs inside the desktop app; on the web the row is greyed out, with the reason beside it and a pointer to the import from a file.
- The official cloud opens this history to accounts with a subscription or a trial, and to one that ended within the last 30 days, two years back at most; another account is told so and cannot bring it over from there, and has the import from a file instead.
- Usage the official cloud keeps by account (a Cursor or Trae CN subscription, for example) belongs to no device and does not come over with one. When a model was used through several tools, all of its usage goes under the tool that used it most over the span.
- The whole run was written against the source of the official cloud's API and checked on a copy of its answers (unit tests, and a run from sign-in to upload in the built app), and not with a real official cloud account. Testers have said that the pull did not work for them; which of the causes it was — the official cloud out of reach from their computer, an account the official cloud opens no history to, or the web page — is not confirmed yet, and the import from a file is the other road.
- A record brought over cannot be deleted once it is there: the instance has no function to delete a device record, only to rename one or merge it into another.
- Both import roads upload through the same code. On 2026-12-13 a three-row file was brought over to this fork's hosted instance under the test account: the record was made, and bringing it over a second time did not double it. The half that reads the official cloud — signing in there, reading the device list and the day-by-day usage — was written against the source of its API and has not been checked with a real official cloud account.
- The sidebar's new layout was checked in the built app against a copy of the hosted instance (Chinese, English and German, light and dark, at a desk's width and in the phone's drawer, by keyboard).
- The leaderboard's columns were checked in a browser against a copy of the hosted board's data (Chinese and English, light and dark, at a desk's width and at a phone's); the hosted instance is redeployed on it, and for a self-hosted one it is under Day-to-day maintenance in the deployment guide.
- The new profile page, the profile window and the Share dialog were checked in the built app against a copy of the hosted instance (Chinese and English, light and dark, at a desk's width and at a phone's, seen as its owner, as someone else and signed out).
- The last step of saving a share card, drawing it into a picture, never came to an end in the unattended browser used for checking (the same with the code from before this change), so what was checked is the step before it: the card's contents, months and colours are right in what the picture is made from, but nobody has looked at a picture saved by the new dialog yet.
- A complete sign-in with a real GitHub, Google or Microsoft application has not yet been gone through from the start on any instance. The script was written from the source of InsForge v2.3.5 and is tested against a stand-in instance with the same routes; on this fork's hosted instance only the instance's answers were confirmed to match the source.
- InsForge links one of these sign-ins to an existing account by email without checking whether that account's email was ever verified by its owner. On an instance open to sign-up that does not ask for a verified email, someone can register first with an address that is not theirs; when the owner of that address later signs in with one of these accounts for the first time, they land in the account the other person set the password of. People who already have an account on the instance are not affected. This is how the platform behaves and this fork cannot change it; it is written down in that section of the deployment guide.

## [2.2.2] — 2026-12-12 · 上游 v1.5.44

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.2

### 这一版有什么

#### 新增

- 「用量」页的设备卡片可以把一条设备记录合并到另一条。同一台电脑改过名、换过身份，或者从别的服务器导入过历史时，会被登记成两条，总计里同一段用量算了两遍。把鼠标放到某一行上点「合并」图标，选要保留的那条，面板会先列出合并的结果：这条记录的全部历史用量里，多少是另一条已经有的（不再重复计算），多少会补进去；点「合并」才执行。规则是按天比较：两条记录同一天都有用量时取较大的那个，不相加；只有旧记录才有的日子原样补入。旧记录随后作废，它手里的上传令牌转给保留的那条。这个操作不能撤销；被去重掉的原样数据留在服务器的一条合并记录里，管理员可以据此恢复。
- 服务端安装包多了一步（`19-self-host-device-merge`）和一个后端函数 `tokentracker-device-merge`：已有实例重新运行一次安装器、重新部署函数即可获得，现在共 21 步、20 个函数。

#### 改进

- 侧边栏有了「社区版」和「官方原版」两种样式，社区版默认用前者；在「设置 → 外观 → 侧边栏 → 侧边栏样式」里随时可以换，换了立刻生效。社区版样式在左上角放了应用的品牌：图标、「Token Tracker」和一枚「社区版」标识，一眼能认出这是哪个版本。GitHub 的 Star 和有新版本时才出现的更新按钮挪到了品牌下方，打开面板第一眼就能看到；底部那一行是账号和主题切换。官方原版就是原作者的布局，和升级之前一样：账号在顶部，主题、更新和 Star 在底部。侧边栏收起时两种样式都只留图标。手机宽度下，社区版样式的顶栏品牌旁也带着这枚标识，抽屉里也是同样的排法。

#### 修复

- 用量还是空的页面不再让人去运行官方的 npm 包：照着做，用量会传到官方云，这里的账号一直是空的。在桌面程序里，这张卡片说明这台电脑为什么还没有用量、该去哪里看；在本分支的在线版或自部署实例的网页上，它给出两条能把用量传上来的路：下载本分支的桌面程序，或者把官方命令行指向这台服务器的三行命令（按 Windows 或 macOS / Linux 的写法，一键复制）。连着官方云时，卡片和原来一样。

### 升级

- **Windows**：和之前一样，开着「自动更新」时安装包在后台下好，点「重启以更新」完成更新。
- **macOS**：2.2.1 可以在应用内更新。2.2.0 及更早的版本自带的检查更新连的还是上游，发现不了这一版，需要到发布页手动下载一次安装包。
- **Linux**：到发布页下载新的安装包。
- 升级后侧边栏是社区版样式。喜欢原来的布局，在「设置 → 外观 → 侧边栏 → 侧边栏样式」里选「官方原版」，立刻生效。
- **本分支的在线版**：后端已经升级到这一版的安装包，网页也按这一版重新部署，合并和新的侧边栏现在就能用。

### 给自己部署实例的人

- 重新生成并执行安装文件会追加第 19 步 `19-self-host-device-merge`（一张记录每次合并的表 `tokentracker_device_merges`，和两个数据库函数），重新构建并部署函数会从 19 个增至 20 个。没有升级的实例上，设备卡片上没有合并的图标，其他功能照常。
- 网页仪表盘也要重新构建一次，才会有新的侧边栏、用量为空时的安装提示和合并操作。

### 已知限制

- 设备记录的合并是给同一台电脑用的：两台不同的电脑合并以后，同一天只会留下用量较多的那一个。
- 侧边栏的两种样式是在浏览器里核对的（七种语言、亮色和暗色、展开和收起、手机宽度），用量为空时的提示看过中文和英文；都还没有在打包好的桌面程序里看过。
- 另外十二枚成就由服务端按排行榜数据算出来，仍只在官方云上有；排行榜上的点赞和 README SVG 徽章也是。
- macOS 的两处改动（菜单栏图标的「无图标」、切换 Codex 账号不再触发重置提示）只经过 CI 上的编译和单元测试，还没有人在真机上看过效果。
- 其它 Codex 账号这一项还没有管理界面：要显示哪些账号，现在是在配置文件的 `scanRoots.codex` 里列目录，账号显示为目录名。
- 和之前一样：macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上手动运行过。
- 装了搜狗输入法的 Windows 上：退出后 `TokenTracker.exe` 可能在后台短暂停留不到一分钟才退出（输入法模块自身收尾所致），不影响窗口、托盘或数据。

---

### Changes in this release

#### Added

- The device card on the Usage page can merge one device record into another. A machine that was renamed or re-identified, or whose history was imported from another server, is registered twice, and the account total counts the same usage twice. Hover a row and click the merge icon, choose the record to keep, and the panel first lists what the merge would do: of all the usage on this record, how much the other one already has (not counted again) and how much will be carried over. Only the Merge button carries it out. Usage is weighed a day at a time: on a day both records have usage the larger counts, never the sum; a day only the old record has is carried over as it is. The old record is then retired, and its upload tokens move to the one kept. It cannot be undone; what was left out stays on the server, whole, in a record of the merge, for an administrator to put back.
- The server package gains one step (`19-self-host-device-merge`) and one backend function, `tokentracker-device-merge`. An existing instance picks them up by running the installer and the deploy script again: twenty-one steps and twenty functions in all.

#### Improved

- The sidebar has two layouts, Community and Original, and the community edition starts on its own. Either can be chosen at any time under Settings → Appearance → Sidebar → Sidebar layout, and the change shows at once. The community layout opens with the app's brand at the top left: its icon, the name Token Tracker, and a mark that says this is the community edition. The GitHub Star button, and the update button when a release is waiting, sit right under it, where the eye starts, and the bottom row holds the account and the theme switch. The Original layout is the one the original project draws, as before this version: the account at the top, the theme, update and star buttons at the bottom. Collapsed, either keeps icons only. On a phone the brand in the top bar carries the mark too in the community layout, and the drawer is laid out the same way.

#### Fixed

- A Usage page that is still empty no longer sends readers to run the official npm package: followed, it uploads to the official cloud and leaves the account here empty for good. Inside the desktop app the card says why a computer can have no usage yet and where to look; on the web of this fork's hosted instance or of a self-hosted server it gives the two ways that fill the account: download this fork's desktop app, or three lines that point the official command line at this server, written for Windows or for macOS and Linux and copied in one go. On the official cloud the card is as it was.

### Upgrading

- **Windows**: as before, with automatic updates on the package downloads in the background and installs on Restart to update.
- **macOS**: 2.2.1 updates in the app. The 2.2.0 and earlier apps still follow upstream with their own check and will not find this version, so download the package from the release page once by hand.
- **Linux**: download the new package from the release page.
- After the update the sidebar is in the community layout. For the layout there was before, choose Original under Settings → Appearance → Sidebar → Sidebar layout; it takes effect at once.
- **This fork's hosted instance**: its backend is already on this version's bundle and its web page is redeployed on it, so merging and the new sidebar are available there now.

### For those who run their own instance

- Regenerate and run the install SQL to append step 19, `19-self-host-device-merge` (a table that records each merge, `tokentracker_device_merges`, and two database functions); rebuild and deploy the functions to go from 19 to 20. On an instance that has not, the device card shows no merge icon, and everything else works as before.
- Rebuild the web dashboard once as well, to get the new sidebar, the install hint on an empty Usage page and the merge action.

### Known limitations

- Merging device records is meant for one machine: once two different computers are merged, a day they both worked keeps only the larger of the two.
- The two sidebar layouts were checked in a browser (seven languages, light and dark, expanded and collapsed, at phone width), and the hint on an empty Usage page in Chinese and English only; neither has been watched in a packaged desktop app yet.
- The other twelve achievements are worked out server-side from leaderboard data and remain on the official cloud only; so do likes on the leaderboard and README SVG badges.
- Two macOS changes (the None choice of the menu bar icon, and no reset notice on switching the Codex account) are compiled and unit-tested in CI only; nobody has watched them work on a Mac yet.
- The other Codex accounts have no screen of their own yet: which ones show is the `scanRoots.codex` list of the config file, and an account is named after its folder.
- As before, the macOS and Linux packages are built on GitHub's runners and have not been run by hand on a real Mac or Linux desktop.
- On Windows with Sogou Pinyin installed, `TokenTracker.exe` may linger in the background for up to a minute after quitting while the IME module finishes shutting down; the window, tray, and usage data are unaffected.

## [2.2.1] — 2026-12-10 · 上游 v1.5.44

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.1

### 这一版有什么

#### 新增

- 「设置 → 资料」分成三页：「账号」「公开主页」「云服务」。原来单独列在左侧的「云服务」现在是其中的一页，它下面的服务器、账号与设备、工具与同步三页不变；旧链接会自动打开新的页面。
- 三枚在本机算出来的成就（项目游侠、专情项目、夜猫子）开着云同步时跟着账号走：同一账号在另一台设备上登录也能看到。只上传成就的结果，不上传计算它用的用量；没开云同步的设备只读取、不上传。
- 「设置 → 数据」新增 WSL 一栏：列出检测到的发行版和它们的状态，可以关闭 WSL 查找、选择多久重新检测一次（每次启动、每 6 小时、每天、每周、仅手动），也可以点「立即检测」。
- 界面新增法语（上游 v1.5.44 带来的）。本分支自己加的内容（设置里的各个子页、更新内容等）还没有法语文案，这些地方显示英文。
- 桌宠显示 Claude Code 此刻在做什么：等你回复、思考、执行命令、写代码、读文件。
- 本地模型的用量也能统计：`ollama-proxy enable` 让 Ollama 经过一个本地代理，记下每个模型的 token 数；运行 `init` 时，装了 MLX-LM 的 Python 环境会装上一个只记录模型名和 token 数的小钩子。两者都只记模型名和数量，不记对话内容。
- macOS 的「菜单栏图标」多了「无图标」一项（上游 #1227）：菜单栏只显示用量和额度的数字，前面的角色不再占位置，点击照常打开面板。灵动岛和小组件里的角色不变。
- 「设置 → 模型价格」新增「自定义价格」（上游 #1194、#1118）：内置价格表不认识的型号（例如经过中转、名字后面多了一段后缀的 GPT-6.2）以前显示为「未定价」，现在可以给它加一条规则。规则按工具和模型保存（也可以选「任意工具」），可以是「按另一个模型的价格」，或者「自己填价格」：输入、输出、缓存读取、缓存写入四个单价（美元 / 每百万 token，不收费的留空）。
- 同一处还可以给某个工具的某个模型设「倍率」：1 是算出来的费用，0.5 是一半，2 是两倍；菜单栏和托盘里的数字也跟着变。这些价格只在本机生效，并且只是估算：云端账号视图和排行榜仍按内置价格表计算。规则保存在本机的一个文件里（`pricing-overrides.json`，和 `config.json` 在同一个目录），也可以手工编辑；文件内容不对时整份不生效，页面上会说明是哪一条。
- 「用量」页的自定义日期范围可以再填开始时间和结束时间，比如只看某一天的 14:00 到 18:00（上游 #1073）。用量按半小时一段记录，某一段的开始时间落在所填范围内才计入；不填时间时和以前一样按整天计算。填了时间后，总量、每日明细、模型明细、每日趋势、项目明细和本机设备统计都按这一段计算。活动热力图、7 天和 30 天的数字、「性价比」和「会话洞察」卡片仍按整天计算；切到「账号级」视图时也按整天计算，页面上有文字说明。
- 「会话」页的汇总条下面多了一个可展开的「按模型」表（匹配到的模型有两个以上时才出现）：当前筛选结果里每个模型有多少个会话、多少 token、花了多少钱、速度多少（token/秒）。速度和「估算速度」用同一种算法，只来自有计时的请求；没有计时数据的模型显示「—」。
- 「额度」页的 Codex 卡片同时显示本机其它 Codex 账号的限额（上游 #1163）：在 `~/.tokentracker/tracker/config.json` 的 `scanRoots.codex` 里列出的目录，凡是登录过的，各占一栏，写着目录名、套餐、5 小时和每周的额度与重置时间，点栏目标题可以收起。这些账号只读取：不刷新登录、不改任何文件、不上传。某个账号登录过期或一时读不到时，只在它那一栏提示，其余账号照常显示。

#### 改进

- 启动更快：每次启动时核对本机运行文件改成并行进行，启动时也不再加载用不到的模块；启动后到开始读取本地数据的时间从约 18 秒降到约 5 秒（开发机上实测）。Windows 程序发现本地服务已经就绪的时间也提前了。
- 启动时的第一次同步改到单独的进程里，界面请求不用再等它：实测启动全程没有一次请求超过 20 毫秒（之前最多约 0.6 秒）。
- 技能列表（约 950 个）不再每次请求都同步扫描，结果留在内存里，有变化时才重新扫描。
- 首屏只加载用得上的脚本文件；繁体中文、日语、韩语、德语、法语的文案等到切换到该语言时才下载。
- 「额度」页先显示上一次的读数，同时在后台重新读取；读取期间刷新图标转动，取到新结果后自动替换，也可以点刷新按钮。
- WSL 检测不再为了查找 AI 工具去唤醒已停止的发行版，检测结果默认保存一天。
- 设置里上传的头像现在同步显示在面板左上角；资料页里原来分开的「头像」和「昵称、邮箱」合成一行。
- 更新后弹出的「更新内容」窗口：内容长时在中间滚动，「以后不再打开」固定在左下角，「知道了」固定在右下角。
- 侧边栏左下角的更新按钮点开时会重新向 GitHub 查一次，不再只显示缓存里的旧版本号。
- 「关于 → 功能对比」补上模型价格表、各版本更新内容、侧边栏管理、自定义头像几行，成就一行按实际情况标为「部分」。
- Linux 版只在 NVIDIA 显卡驱动着屏幕的 Wayland 环境下才改用兼容渲染，其余环境保留 WebKit 的加速渲染。

#### 修复

- 修复 macOS 版「检查更新」连的是上游、把 2.1.1 报成最新版本、也无法在应用内更新的问题：现在连的是本分支的发布。
- 模型价格：Antigravity 带 `-control`、`-tiered` 等后缀的型号有了价格；MiniMax-M4 和 MiniMax-M3.1-Flash 补上官方价格。
- Antigravity 在 Windows 上的程序名是 `agy.exe`，它的帮助输出以前认不出来，影响了额度读取。
- macOS 的桌面小组件遵循「显示已用 / 显示剩余」的设置。
- Antigravity 菜单栏指标的名称有了各语言的文案。
- 桌宠贴图读到一半中断时，本地服务不再跟着出错。
- Kiro：从「访达」或登录项启动的 macOS 程序找不到装在 `~/.local/bin` 这类目录里的 `kiro-cli`，额度卡片只剩本地统计。现在会去常见的安装目录里找它，和其它命令行工具一样。用量里带千位分隔符的数字（如 `1,250.50`）也读对了。
- Qoder：会话文件列得出来却读不了时（上游 #1242：macOS 27 上程序读 `~/.qoder` 被系统拒绝），以前会把已有的用量当成已删除而清零。现在读不到的文件按「没看到」处理，原来的数字保留，同步日志里写明有几份文件读不了。
- 一个特别大的本地数据库（上游 #1241：用了几个月的 OpenCode，几个 GB）读到一半会把同步进程撑爆内存，所有工具这一次的进度一起丢失，下次启动重来。现在读到的数据超过内存预算时就停下，只让这一个来源报错，其余照常完成，日志里写明原因。
- macOS 菜单栏程序里，切换 Codex（ChatGPT）账号后不再弹出「额度已重置」的提示和撒花（上游 #1110）：以前新账号的额度窗口重置时间和用量都与旧账号不同，会被当成刚刚重置的窗口。现在额度结果里带着这个账号的标识（由账号算出来的一串字符，不含账号本身），换账号后的第一次读数只当作新账号的起点。换成别的账号以后，登录过期或读取失败时也不再拿上一个账号留下来的旧读数顶替。

### 升级

- **Windows**：和之前一样，开着「自动更新」时安装包在后台下好，点「重启以更新」完成更新。
- **macOS**：2.2.0 及更早的版本自带的检查更新连的还是上游，发现不了这一版，需要到发布页手动下载一次安装包；装上之后就能在应用内更新。
- **Linux**：到发布页下载新的安装包。

### 给自己部署实例的人

- 重新生成并执行安装文件会追加第 18 步（一张表 `tokentracker_user_device_badges` 和一个数据库函数 `tokentracker_device_badges_merge`），重新构建并部署函数会从 18 个增至 19 个。没有升级的实例上，成就照旧只显示本机的，不会报错。

### 已知限制

- 另外十二枚成就由服务端按排行榜数据算出来，仍只在官方云上有；排行榜上的点赞和 README SVG 徽章也是。
- macOS 的两处改动（菜单栏图标的「无图标」、切换 Codex 账号不再触发重置提示）只经过 CI 上的编译和单元测试，还没有人在真机上看过效果。
- 其它 Codex 账号这一项还没有管理界面：要显示哪些账号，现在是在配置文件的 `scanRoots.codex` 里列目录，账号显示为目录名。
- 和之前一样：macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上手动运行过。
- 装了搜狗输入法的 Windows 上：退出后 `TokenTracker.exe` 可能在后台短暂停留不到一分钟才退出（输入法模块自身收尾所致），不影响窗口、托盘或数据。

---

### Changes in this release

#### Added

- Settings → Profile splits into three pages: Account, Public profile and Cloud. Cloud, which used to be a section of its own in the sidebar, is one of them now; its Server, Account & devices and Tools & sync pages are unchanged, and old links open the new page.
- With cloud sync on, the three achievements worked out on the device (Project Hopper, Project Devotion, Night Owl) follow the account, so another device signed in to it shows them too. Only the results are uploaded, never the usage they were worked out from; a device with cloud sync off reads and uploads nothing.
- Settings → Data gains a WSL card: the distros found and their state, a switch to stop looking in WSL, how often to check again (every start, every 6 hours, daily, weekly, only on a click), and a Check now button.
- The interface speaks French (brought by upstream v1.5.44). What this fork added on its own (the Settings sub-pages, the release notes and so on) has no French text yet and shows English there.
- The desktop pet shows what Claude Code is doing right now: waiting for you, thinking, running a command, writing code, reading a file.
- Local models are counted too: `ollama-proxy enable` sends Ollama through a local proxy that notes each model's tokens, and `init` drops a small hook into each Python environment that has MLX-LM, which notes model names and token counts. Both record names and counts only, never the conversation.
- The macOS menu bar icon gains a None choice (upstream #1227): the menu bar shows the usage and quota numbers with no character in front of them, and still opens the panel when clicked. The character in the Dynamic Island and the widgets is unchanged.
- Settings → Model prices has a new "Your own prices" section (upstream #1194, #1118). A model the built-in table does not know (a GPT-6.2 id with a gateway suffix, for example) used to show as "Unpriced"; it can now get a rule. A rule is kept per tool and model ("Any tool" works too) and is either "Price of another model" or "Prices I set": four rates of your own, input, output, cache read and cache write, in US dollars per million tokens (a field left empty is not charged).
- The same place takes a "Multiplier" for one model under one tool: 1 is the computed cost, 0.5 is half of it, 2 is twice, and the number in the menu bar and in the tray follows. These prices hold on this device only and are an estimate: the cloud account views and the leaderboard still compute with the built-in table. The rules are kept in a file on this device (`pricing-overrides.json`, beside `config.json`) and may be edited by hand; a file that is not valid is not used at all, and the page says which rule is at fault.
- The custom date range on the Usage page can now take a start time and an end time, for example 14:00 to 18:00 on one day only (upstream #1073). Usage is recorded in half-hour steps, and a step counts when it starts inside the time range; with no time filled in, the range covers whole days as before. With times set, the totals, the per-day table, the model breakdown, the daily trend, the project list and its detail window, and this device's device totals count just that span. The activity map, the 7-day and 30-day figures and the "Quality per dollar" and "Session insights" cards still cover whole days; the account-wide view does too and says so on the page.
- The Sessions page has a collapsible "By model" table under its summary strip (shown when two or more models match): for each model in the current filter, how many sessions used it, how many tokens, how much it cost and how fast it was (tokens per second). The speed is computed like the "Estimated speed" figure and only from requests that have a timing; a model without one shows "—".
- The Codex card on the Limits page now shows the limits of the other Codex accounts on this computer side by side (upstream #1163). Every folder listed under `scanRoots.codex` in `~/.tokentracker/tracker/config.json` that is signed in gets its own block with the folder's name, the plan, and the 5-hour and weekly limits with their reset times; a block's title folds it away. Those accounts are only read: no sign-in is refreshed, no file is changed and nothing is uploaded. When one of them has expired or cannot be read just then, only its own block says so and the others still show.

#### Improved

- A faster start: the check of the local runtime files on every launch runs in parallel, and the modules a launch has no use for are no longer loaded for it; the time from launch to reading local data drops from about 18 seconds to about 5 (measured on the development machine). The Windows app also notices the local server is up sooner.
- The first sync at launch runs in a process of its own, so the page's requests no longer wait for it: measured over a whole launch, no request took more than 20 milliseconds (it was up to about 0.6 seconds).
- The skills list (about 950 skills) is no longer scanned synchronously on every request; the result is kept in memory and scanned again only when something changed.
- The first screen loads only the scripts it needs; the text of Traditional Chinese, Japanese, Korean, German and French is downloaded when one of them is chosen.
- The Limits page shows the previous reading first while it is fetched again; the refresh icon turns while that runs, the new reading replaces the old one by itself, and the refresh button is there as before.
- The WSL check no longer wakes a stopped distro to look for AI tools, and its answer is kept for a day by default.
- The picture uploaded in Settings now shows at the top left of the panel, and the separate avatar row and the name-and-email row on the Profile page are one row.
- The What's new sheet shown after an update: long notes scroll in the middle, with Don't show this again fixed in the bottom left corner and Got it in the bottom right.
- Opening the sheet from the sidebar's update button asks GitHub again, instead of showing a version left over in the cache.
- The feature comparison under About gains rows for the model prices table, every version's notes, sidebar management and the custom picture, and the achievements row says Partly where that is what there is.
- The Linux app falls back to WebKit's compatibility renderer only under Wayland while an NVIDIA card drives the display; everywhere else it keeps the accelerated one.

#### Fixed

- Fixed the macOS app's own update check following upstream, calling 2.1.1 the latest version and never updating in the app: it follows this fork's releases now.
- Model prices: Antigravity ids with a `-control` or `-tiered` suffix and the like are priced, and MiniMax-M4 and MiniMax-M3.1-Flash have their official rates.
- On Windows the Antigravity program is `agy.exe`; its usage help was not recognised, which stood in the way of reading the limits.
- The macOS desktop widget follows the Used / Remaining display setting.
- The Antigravity menu bar metrics are named in every language.
- When the pet's spritesheet cannot be read to the end, the local server no longer fails with it.
- Kiro: the macOS app started from the Finder or as a login item could not find a kiro-cli installed in ~/.local/bin or a directory like it, so its card showed the local count alone. It is looked for in the usual install directories now, like the other command-line tools. Amounts with thousands separators (1,250.50) are read correctly as well.
- Qoder: when its session files could be listed but not read (upstream #1242: the app on macOS 27 is refused every read in ~/.qoder), what was missing was taken for deleted and the totals were zeroed. A file that cannot be read now counts as not seen: the earlier numbers stay, and the sync log says how many files could not be read.
- One very large local database (upstream #1241: OpenCode after some months, a few GB) could run the sync out of memory halfway, losing what every tool had gathered in that run, over again at the next launch. A read now stops at a memory budget: that one source reports an error, the rest finish as usual, and the log says why.
- In the macOS menu bar app, switching the Codex (ChatGPT) account no longer brings up the reset notice and confetti (upstream #1110): the new account's windows have other reset times and other usage, which used to pass for a window that had just rolled over. The limits result now carries a name of its own for the account (worked out from the account, and not the account id), and the first reading after a switch is only the new account's starting point. After a switch, a sign-in that ran out or a failed read no longer puts the earlier account's old reading in its place either.

### Upgrading

- **Windows**: as before, with automatic updates on the package downloads in the background and installs on Restart to update.
- **macOS**: the 2.2.0 and earlier apps still follow upstream with their own check and will not find this version, so download the package from the release page once by hand; in-app updates work from there.
- **Linux**: download the new package from the release page.

### For those who run their own instance

- Regenerate and run the install SQL to append step 18 (a table, `tokentracker_user_device_badges`, and a database function, `tokentracker_device_badges_merge`); rebuild and deploy the functions to go from 18 to 19. On an instance that has not, achievements stay local to the device as before, without an error.

### Known limitations

- The other twelve achievements are worked out server-side from leaderboard data and remain on the official cloud only; so do likes on the leaderboard and README SVG badges.
- Two macOS changes (the None choice of the menu bar icon, and no reset notice on switching the Codex account) are compiled and unit-tested in CI only; nobody has watched them work on a Mac yet.
- The other Codex accounts have no screen of their own yet: which ones show is the `scanRoots.codex` list of the config file, and an account is named after its folder.
- As before, the macOS and Linux packages are built on GitHub's runners and have not been run by hand on a real Mac or Linux desktop.
- On Windows with Sogou Pinyin installed, `TokenTracker.exe` may linger in the background for up to a minute after quitting while the IME module finishes shutting down; the window, tray, and usage data are unaffected.

## [2.2.0] — 2026-12-09 · 上游 v1.5.42

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.2.0

### 这一版有什么

#### 新增

- 设置页引入子页分段切换（地址保留在 `?view=` 里），把较长的分区拆成几页：「外观」分为主题与格式、侧边栏、提醒与动效；「用量与限额」分为显示、自定义额度、服务商；「云服务」分为服务器、账号与设备、工具与同步；「关于」新增「更新」子页（共五页），把更新设置和各版本的更新说明放在一起。
- 「设置 → 外观 → 侧边栏」支持管理侧边栏入口：除「设置」外都可以隐藏或显示，可以跨分组拖动排序或用上下按钮调整顺序，也可以一键恢复默认；桌面侧边栏、窄窗抽屉和命令面板即时同步。
- 「设置 → 账号 → 云服务 → 工具与同步」在打开云同步后新增「立即同步到云端」按钮，可以随时手动把本机用量上传到云端。
- 自托管安装包自带独立的排行榜和公开主页（建库新增第 17 步，后端函数从 15 个增至 18 个：`tokentracker-public-visibility`、`tokentracker-leaderboard`、`tokentracker-leaderboard-profile`）。实例里的账号同步过用量即默认上榜，点人可打开个人资料弹窗和 `/u/<用户 ID>` 公开主页；在「设置 → 资料」的「公开主页」卡片里可以开关「在排行榜上显示我」、切换匿名上榜，以及打开或复制自己的公开主页链接。
- 「设置 → 关于 → 更新」补齐更新偏好：更新检查总开关（关掉后不再检查也不显示侧边栏更新按钮）、更新后自动弹出更新内容开关（弹窗内也可勾选「以后不再打开」并显示旧版本 → 新版本）、检查间隔（仅启动时 / 6 小时 / 12 小时 / 每天 / 每周）、版本通道（稳定版 / 尝鲜版预发布）和更新源（自动 / GitHub 官方源 / Gitee 镜像），并同步到 Windows 托盘后台检查。
- 「设置 → 模型价格」新增只读的模型价格参考表，内置 2,200+ 模型的每百万 token 输入、输出和缓存读取价格，支持按模型或厂商搜索。
- 「设置 → 资料」支持自定义账号头像：选择本地图片后自动裁成方形并压缩保存，支持恢复默认，自定义头像优先于登录提供方自带头像显示。

#### 改进

- 「设置 → 账号 → 云服务 → 服务器」里的服务器选择从一行按钮改为下拉列表，列出每台服务器的名称和域名（官方云、本分支在线版 `token.lcean.com`、自部署），支持点击和键盘选择。
- 调整设置项归属：原「App 与更新」改为「应用」（只保留启动与菜单栏项），原「本地数据」改为「数据」，原「立即同步」改名为「立即刷新用量」并移到「数据」；原本在三处重复出现的「额度重置时显示提示 / 撒花」合并到「外观 → 提醒与动效」。
- 「公开主页」是否可用改为直接向服务器探测，不再按是不是自托管来判断；公开主页链接改为指向当前服务器对应的网页地址。
- 自托管部署脚本 `deploy-functions.cjs` 遇到 InsForge 写入限流（每 5 分钟 15 次）时，会读取 `Retry-After` 或 `RateLimit-Reset` 等待下一个窗口再继续，不再在第 16 个函数处中断。

#### 修复

- 修复「设置 → 外观 → 侧边栏」里的侧边栏显示开关只能打开、关不掉的问题。
- 在没有部署排行榜函数的服务器上，排行榜页显示「这台服务器没有排行榜。」，个人主页和弹窗显示「这台服务器没有公开主页功能。」，不再把缺函数的 404 当成网络报错或「这个用户的资料未公开。」。
- 修复命令面板在 Windows 和 Linux 上仍列出打不开的「小组件」入口的问题。
- 修正六种语言里仍写着旧路径「设置 → 个人 → 云服务」的 7 条文案，以及 README 与部署指南里过时的设置路径。

### 升级

- **Windows**：发现新版本后，开着「自动更新」时安装包会在后台下好，点「重启以更新」完成更新；也可以右键托盘图标点「检查更新」，或在「设置 → 关于 → 更新」里配置检查频率、版本通道与更新源。跟随本分支或官方版本的都可以直接升。
- **macOS 和 Linux**：到发布页下载新的安装包。
- 安装包和官方版用同一个安装标识，会原地互相替换，不改动数据目录。

### 给自己部署实例的人

- 从 2.1.2 及更早版本升级：重新生成并执行安装文件会追加第 17 步（排行榜表、视图、两个数据库函数和按时间索引），重新构建并部署函数会从 15 个增至 18 个（第 16 个会触及 5 分钟限流，脚本会自动等待约 300 秒后完成），最后重新构建网页。已有账号不用做任何操作，升级后默认在榜上；不想上榜的账号自己关掉开关即可。
- 2026-12-08 已在 InsForge v2.3.3（PostgreSQL 15.18）的本地容器环境里按部署指南走过两遍（从 2.1.2 升级一遍，清空数据卷从零安装一遍）；2026-12-09 已在在线版后端 `token-api.lcean.com`（InsForge v2.3.5）用同一套步骤完成升级。

### 已知限制

- 和前几版一样：macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上手动运行过。
- 排行榜上的点赞、成就徽章和 README SVG 徽章属于官方云功能，自托管与社区在线版暂不提供。
- 装了搜狗输入法的 Windows 上：退出后 `TokenTracker.exe` 可能在后台短暂停留不到一分钟才退出（输入法模块自身收尾所致），不影响窗口、托盘或数据。

---

### Changes in this release

#### Added

- Settings sections with many options now have sub-pages kept in `?view=`: Appearance splits into Theme & format, Sidebar, and Alerts & effects; Usage & Limits into Display, Custom credit, and Providers; Cloud into Server, Account & devices, and Tools & sync; About adds an Updates page (five pages in all) holding update settings and release notes.
- Settings → Appearance → Sidebar lets you manage sidebar items: hide or show any page except Settings, drag items across groups or move them with the arrow buttons, and reset to defaults; the desktop sidebar, narrow drawer, and command palette follow at once.
- Settings → Account → Cloud → Tools & sync adds a "Sync now" button whenever cloud sync is enabled, to trigger an immediate upload to the cloud by hand.
- The self-host bundle now ships its own leaderboard and public profile pages (installer step 17, 15 → 18 functions: `tokentracker-public-visibility`, `tokentracker-leaderboard`, `tokentracker-leaderboard-profile`). Accounts with synced usage appear on the board by default; clicking a row opens the profile modal and `/u/<user id>` page. The Public profile card under Settings → Profile has a "Show me on the leaderboard" toggle, anonymous mode, and Open page / Copy link actions.
- Settings → About → Updates gains full update controls: master check toggle (disables background checks and hides the sidebar update button), "Show what changed after an update" toggle (plus a "Don't show this again" checkbox and old → new version summary in the dialog), check interval (at startup only / 6 h / 12 h / daily / weekly), release track (Stable / Beta pre-releases), and update source (Auto / GitHub / Gitee mirror fallback), synced to the Windows tray updater.
- Settings → Model prices adds a searchable, read-only reference table of bundled LiteLLM pricing across 2,200+ models (input, output, and cache read per million tokens).
- Settings → Profile supports custom profile pictures: pick a local image to square-crop and save to your profile, or reset to default; custom avatars take priority over provider avatars in the header.

#### Improved

- The server picker under Settings → Account → Cloud → Server is now a dropdown listing each server's name and domain (official cloud, this fork's hosted instance `token.lcean.com`, self-hosted), usable by pointer and keyboard.
- Moved settings rows to where they belong: "App & Updates" is now "App" (startup and menu bar only), "Local Data" is "Data", the local "Sync now" is renamed "Refresh usage now" under Data, and the limit-reset toast/confetti switches duplicated in three places are merged under Appearance → Alerts & effects.
- Whether a server supports public profiles is probed from the server instead of inferred from hosting mode, and the profile link points at the active server's own dashboard URL.
- `deploy-functions.cjs` now waits through InsForge's 15-writes-per-5-minutes window using `Retry-After` or `RateLimit-Reset`, so deploying all 18 functions finishes cleanly instead of failing on the sixteenth.

#### Fixed

- Fixed the sidebar visibility toggle under Settings → Appearance → Sidebar, which could turn the sidebar on but never off.
- On servers without the leaderboard functions, the leaderboard page now says "This server has no leaderboard." and profile pages/modals say "This server has no public profile pages." instead of showing a red HTTP 404 error or "This profile is not public.".
- Removed the Widgets entry from the command palette on Windows and Linux, where it cannot be opened.
- Updated seven strings across all six locales that still pointed at the removed "Settings → Personal → Cloud" group, along with outdated settings paths in the README and server guide.

### Upgrading

- **Windows**: with automatic updates on, new releases download in the background and install on "Restart to update"; you can also right-click the tray icon and choose "Check for updates", or adjust check interval, release track, and source under Settings → About → Updates. Builds following this fork or upstream can upgrade directly.
- **macOS and Linux**: download the new package from the release page.
- The installer shares the official app's install identity, so the two replace each other in place without touching your data directory.

### For those who run their own instance

- Upgrading from 2.1.2 or earlier: regenerate and run the install SQL to append step 17 (leaderboard tables, view, two database functions, and a time index on hourly usage), rebuild and deploy the 18 functions (the sixteenth hits the 5-minute write limit and the script waits ~300 seconds before continuing), and rebuild the web dashboard. Existing accounts need nothing done and appear on the board automatically; anyone who prefers not to be listed can turn the switch off.
- Rehearsed twice on 2026-12-08 against InsForge v2.3.3 (PostgreSQL 15.18) in local Docker containers (once upgrading from 2.1.2 and once from an empty volume), and applied on 2026-12-09 to this fork's hosted backend `token-api.lcean.com` (InsForge v2.3.5).

### Known limitations

- As before, the macOS and Linux packages are built on GitHub's runners and have not been run by hand on a real Mac or Linux desktop.
- Likes, achievement badges, and README SVG badges remain official-cloud features and are not included on self-hosted or community instances.
- On Windows with Sogou Pinyin installed, `TokenTracker.exe` may linger in the background for up to a minute after quitting while the IME module finishes shutting down; the window, tray, and usage data are unaffected.

## [2.1.2] — 2026-12-07 · 上游 v1.5.42

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.1.2

### 这一版有什么

#### 新增

- 登录被拒后，可以直接点「还没有账号？注册一个」去注册，刚才输入的邮箱会带过去。服务器开放注册时才有这个入口。

#### 改进

- 登录窗口把服务器的回答变成能照着做的话，中文界面不再直接显示英文。邮箱或密码不对时，窗口说明每台服务器的账号是分开的，并写明这次登录的是哪台服务器；在桌面程序里，还提示到「设置 → 账号 → 云服务」切换服务器。
- 用已经注册过的邮箱注册时，窗口回到登录这一边，并说明这个邮箱在这台服务器上已经有账号了。
- 服务器关闭注册时，登录窗口不再显示「创建账户」这一栏。

#### 修复

- 服务器没有配置邮件服务时，「忘记密码」是一条走不通的路：点了只看到一句英文 `No email provider is configured.`。现在窗口直接说明在这台服务器上没法通过邮件重置密码、该找谁（在线版：到仓库提 issue；自己部署的实例：找实例的管理员），之后不再重复请求，登录被拒时也会写出这句话。
- 登录窗口顶部「换服务器」写的还是 2.1.0 的位置「设置 → 云服务」，现在是「设置 → 账号 → 云服务」。

### 升级

- **Windows**：发现新版本后，开着「自动更新」时安装包会在后台下好，点「重启以更新」完成更新；也可以右键托盘图标点「检查更新」。跟随本分支或官方版本的都可以直接升。
- **macOS 和 Linux**：到发布页下载新的安装包。
- 安装包和官方版用同一个安装标识，会原地互相替换，不改动数据目录。
- **登录时仍然看到「邮箱或密码不对」？** 这一版让窗口说出原因和下一步，不改变服务器对密码的判断。密码想不起来时：服务器开放注册的，可以换一个邮箱注册一个新账号，本机的用量数据不受影响；要找回原来的账号，需要有人能给它设一个新密码。在线版目前没有配置邮件服务和第三方登录，请到仓库提 issue；自己部署的实例，做法在部署指南的「有人忘记密码，而实例没有配置邮件服务」一节。

### 给自己部署实例的人

- 服务端安装包里的文件和 2.1.0 以来的一样（建库脚本、15 个函数、部署脚本），不用重新部署。包里的说明书只改了版本号，并多了一条指向下面这一节的提示。
- 部署指南多了一节「有人忘记密码，而实例没有配置邮件服务」。InsForge v2.3.5 没有给管理员设置用户密码的接口，这一节给了管理员直接给账号设新密码的命令；2026-12-06 在本分支的在线版上用一个测试账号核对过。

### 已知限制

- 和 2.1.1 一样：macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上手动运行过。
- 从 2.1.1 更新到这一版，是 Windows 后台更新在真实环境里的第一次运行；发布之前它只在单元测试里验证过。
- 装了搜狗输入法的 Windows 上（我们在一台电脑上遇到）：退出后 TokenTracker.exe 还会在后台停留不到一分钟才消失，其中一段占满一个核心。窗口和托盘图标是立刻消失的，用量数据不受影响，马上重新启动也正常。原因在输入法模块自己的退出处理，不在 TokenTracker：调用栈显示程序本身早已退出，是系统加载进程序里的输入法模块还在收尾。

---

### Changes in this release

#### Added

- After a refused sign-in, "No account here yet? Create one" leads straight to sign-up with the address that was typed. It is there only where the server takes new accounts.

#### Improved

- The sign-in window turns the server's answers into words a person can act on, in the interface's language instead of English. When the email or password is wrong, it says that accounts are kept per server and names the server it signed in to; in the desktop app it also says where to change servers, under Settings → Account → Cloud.
- Signing up with an email that already has an account brings the window back to sign-in and says so.
- Where the server takes no new accounts, the sign-in window no longer shows the "Create account" tab.

#### Fixed

- On a server with no mail service, "Forgot password?" was a dead end: it only showed an English sentence, `No email provider is configured.` The window now says that a password cannot be reset by mail on this server and who can help (on the hosted instance: open an issue in the repository; on a self-hosted instance: its administrator), does not ask again, and says the same under a refused sign-in.
- The "change servers" note at the top of the sign-in window still named the place Cloud sat in 2.1.0, Settings → Cloud; it is Settings → Account → Cloud now.

### Upgrading

- **Windows**: once a newer release is found, the package is downloaded in the background while automatic updates are on; click "Restart to update" to finish. You can also right-click the tray icon and choose "Check for updates". A build following this fork or the official releases can update directly.
- **macOS and Linux**: download the new package from the release page.
- The installer shares the official app's install identity, so the two replace each other in place and leave your data directory alone.
- **Still told the email or password is wrong?** This release makes the window say why and what to do next; it does not change what the server decides about a password. If the password will not come back to you: where the server takes new accounts, create a new account under another address; the usage data on this device is not affected. Getting the original account back takes someone who can set its password. The hosted instance has neither a mail service nor a connected account provider at the moment, so open an issue in the repository; for a self-hosted instance, see "Someone forgot a password and the instance has no mail service" in the server guide.

### For those who run their own instance

- The files in the server package are the ones they have been since 2.1.0 (schema installer, 15 functions, deploy script); there is nothing to deploy again. Only the readme inside changed: its version and a pointer to the section below.
- The server guide has a new section, "Someone forgot a password and the instance has no mail service". InsForge v2.3.5 has no administrator API for a user's password, so the section gives the commands that set one directly; they were checked on 2026-12-06 on this fork's hosted instance with a test account.

### Known limitations

- As in 2.1.1: the macOS and Linux packages are built on GitHub's build machines and have not been run by hand on a real Mac or Linux desktop.
- Updating from 2.1.1 to this release is the first real run of background updates on Windows; before the release it was covered by unit tests only.
- On Windows with the Sogou Pinyin input method installed (we met it on one computer): after quitting, TokenTracker.exe can stay in the background for up to a minute before it goes, busy on one core for part of that time. Its window and tray icon go at once, the usage data is not affected, and starting it again right away works. The cause is the input method module's own exit handling, not TokenTracker: its stack shows the program itself long gone, and the input method module, which Windows loads into it, still finishing.

## [2.1.1] — 2026-12-05 · 上游 v1.5.42

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.1.1

### 这一版有什么

#### 新增

- 「更新内容」页重做：有新版本时，从你现在的版本到它之间每一版的变化都在这一页，先按「新增 / 改进 / 修复」归纳，完整说明折叠在下面。Windows 上点「下载并更新」，下好后变成「重启以更新」。
- 更新后第一次启动，会自动展示一次这一版的变化；每个版本只出现一次。从 2.1.0 升到这一版的这一次不会出现，因为 2.1.0 还不记录运行过的版本。
- 更新说明离线可看：更新日志随安装包内置，连不上 GitHub 时也读得到。
- 「关于」多了「路线图」一页：下一版的计划和之后的想法，随安装包内置，离线可看。
- 「关于」多了「对比」一页：本地程序、社区云、官方云逐项比较，一眼看出每种用法有什么。
- 「关于」多了「提交记录」一页：本分支向上游提过的每一个 PR 和它的状态，从 GitHub 读取；连不上 GitHub 时用程序内置的清单。
- 侧边栏可以隐藏：「设置 → 外观」里关掉后页面更宽，左下角的按钮随时把它调回来。
- 「静默启动」：Windows 的托盘菜单和「设置 → App 与更新」里各有一个开关，macOS 在菜单栏，Linux 在托盘菜单。开着时，启动后只待在托盘里，不打开面板，也不显示桌面宠物；再次手动启动时照常打开面板。
- 「用量限制」里可以接入一个按模型上报额度的网关：填网关地址和 API 密钥（密钥只保存在本机），设每日、每周、每月的额度，额度消耗会显示在用量限制页和 macOS 的灵动岛里；网关临时不通时，保留故障前有效的读数。
- 仓库里有了[路线图](https://github.com/LceAn/DuneTally/blob/main/ROADMAP.md)和[更新日志](https://github.com/LceAn/DuneTally/blob/main/CHANGELOG.md)：接下来要做什么、每一版改了什么，都写在仓库里。发布页的说明由更新日志生成，和「更新内容」页是同一份。

#### 改进

- Windows 的更新不再打断正在用的程序：发现新版本时，托盘提示「发现新版本 X，点击查看更新了什么」。开着「自动更新」时，跟随本分支的安装包在后台下好并校验，托盘菜单变成「重启以更新到 X」；点它，或者下次启动时，才安装。换到别的渠道的版本，仍然是确认后马上安装。
- Windows 的安装向导重做：开头说明这是社区版、基于哪个上游版本；认出这台电脑上已经装着的版本（官方版或社区版），说明会原地升级、重新安装还是降级。程序在运行时，2.1.1 及之后的版本会先被请自行退出，退不掉才强制结束；更早的版本和官方版不认识这个请求，在安装时直接关闭，用量数据不受影响。
- 设置页分成「通用 / 账号 / 其他」三组，云服务归在账号下面；原来的「账号」一栏改叫「资料」。
- 侧边栏的入口按用途重排：技能移到用量旁边，成就归到账号一组，「账号」入口代替了原来的「云服务」入口。
- 侧边栏的「更新」按钮只在有新版本时出现，并且带上版本号；没有新版本时，入口在「关于」和「App 与更新」里。
- macOS 的灵动岛显示本机用量，启动时先加载它。
- Antigravity 的额度改为通过官方命令行工具读取，不再走 OAuth 和私有接口；窗口里显示官方额度窗口的进度，没装官方工具时给出可复制的安装命令。
- Qoder：国际版 Teams 的额度从组织的资源包和命令行的登录信息读取，不再显示「未连接」；共享额度的重置不再附带套餐到期时间。
- Kiro：kiro-cli 3.x 刷新用量时带 `--v2`。
- macOS：菜单里多了「使用系统证书」（默认关闭）。打开后内置运行时信任钥匙串里的证书，适合有公司代理检查 TLS 的网络。

#### 修复

- 打开排行榜不再自动弹出登录窗口；页面里本来就有登录按钮。
- Grok：历史记录恢复期间继续接收新会话，日志回来后重建费用覆盖。
- Claude Code：没有匹配到 OmO 响应的 SDK 用量也计入。
- 排行榜：设备重置之后可以继续生成快照；刷新快照不再因为 Grok 的费用来源查询超时而中断。
- 云同步：从官方 InsForge 迁到 Cloudflare 之后，上传位置、基线和节流保持不变。

### 升级

- **Windows**：发现新版本后，开着「自动更新」时安装包会在后台下好，点「重启以更新」完成更新；也可以右键托盘图标点「检查更新」。跟随本分支或官方版本的都可以直接升。
- **macOS 和 Linux**：到发布页下载新的安装包。
- 安装包和官方版用同一个安装标识，会原地互相替换，不改动数据目录。
- **连着在线版或自部署实例时**：每台服务器的账号是分开的。登录时看到 `Invalid credentials`，说明这台服务器上没有这组邮箱和密码——账号不在这里，或者当初是用 Google、GitHub 注册的、没有设过密码。在本分支的在线版上，用邮箱和密码注册一个账号就能登录（开放注册，不需要邮箱验证）；自己部署的服务器按它的设置。「忘记密码」要服务器配置了邮件服务才能用：在线版没有配置，点了会提示 `No email provider is configured.`

### 给自己部署实例的人

- 服务端没有变化：这一版的服务端安装包和 2.1.0 的逐个文件相同（建库脚本、15 个函数、部署脚本）。已经按 2.1.0 部署的实例不用重新部署。
- 本分支的在线版已经运行 2.1.0 的服务端，绑定官方云账号的卡片可以在那里使用。

### 已知限制

- 和 2.1.0 一样：macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上手动运行过。
- Windows 的后台更新只在单元测试里验证过；从发现新版本、后台下载到点「重启以更新」安装的完整过程，要到下一次发版才会在真实环境里走到。
- 装了搜狗输入法的 Windows 上（我们在一台电脑上遇到）：退出后 TokenTracker.exe 还会在后台停留不到一分钟才消失，其中一段占满一个核心。窗口和托盘图标是立刻消失的，用量数据不受影响，马上重新启动也正常。原因在输入法模块自己的退出处理，不在 TokenTracker：调用栈显示程序本身早已退出，是系统加载进程序里的输入法模块还在收尾。

---

### Changes in this release

#### Added

- The What's new page is rebuilt: with a newer release, it shows the changes of every version between yours and that one, summed up as New, Improved and Fixed first, with the full notes folded below. On Windows the button is "Download and update", and "Restart to update" once the package is in.
- After an update, the first launch shows this version's changes once; each version does so only once. Not on the step from 2.1.0 to this one: 2.1.0 did not yet remember the version it ran.
- The notes are there offline: the changelog ships inside the app, so they can be read without reaching GitHub.
- About has a Roadmap page: the next version's plans and the ideas after it, read from the copy shipped in the app, so it works offline.
- About has a Compare page: the local apps, the community cloud and the official cloud side by side, one row per capability.
- About has a Pull requests page: every pull request this fork has proposed upstream and its state, read from GitHub, or from the list built into the app when GitHub cannot be reached.
- The sidebar can be hidden: turn it off under Settings → Appearance for a wider page; the button at the bottom left brings it back.
- Silent Start: on Windows a switch in the tray menu and under Settings → App & Updates; a menu bar item on macOS and a tray menu item on Linux. While it is on, a launch stays in the tray without opening the dashboard or the pet; a later manual launch still opens the dashboard.
- Usage limits can follow a gateway that reports credits by model: give its address and API key (the key stays on this device), set a daily, weekly and monthly limit, and the spend shows on the usage limits page and in the Dynamic Island on macOS; when the gateway is unreachable, the last valid reading is kept.
- The repository has a [roadmap](https://github.com/LceAn/DuneTally/blob/main/ROADMAP.md) and a [changelog](https://github.com/LceAn/DuneTally/blob/main/CHANGELOG.md): what comes next and what each release changed are written there. The notes on the release page are generated from the changelog, so they are the same text the What's new page shows.

#### Improved

- Windows updates no longer interrupt the app in use: when a newer release is found, the tray says "Version X is available. Click to see what's new." With automatic updates on, a release this fork builds is downloaded and verified in the background, and the tray menu becomes "Restart to update to X"; it is installed on that click, or at the next launch. A release from another channel is still installed right after you confirm.
- The Windows setup wizard is rebuilt: it opens by saying this is the community edition and which upstream version it is built on, and it recognises the release already installed on the computer, official or community, and says whether it will upgrade in place, install again or go back a version. When the app is running, a build from 2.1.1 on is asked to quit first and ended by force only if it does not; an older build and the official release do not know the request and are closed while installing, with the usage data unaffected.
- Settings is grouped as General, Account and Other, with Cloud under Account; the old Account section is called Profile.
- The sidebar's entries are ordered by what each page is for: Skills sits with the usage pages, Achievements with the account ones, and an Account entry replaces the Cloud link.
- The sidebar's update button is there only while a newer release exists, and then names it; without one, the entry is under About and App & Updates.
- The Dynamic Island on macOS shows local usage, and loads it first on launch.
- Antigravity limits are read through the official command-line tool instead of OAuth and a private endpoint; the window shows the progress through the official quota window, and a copyable install command appears when the tool is missing.
- Qoder: international Teams limits come from the organization's package and the command-line sign-in, so they no longer read as not connected; a shared credit reset no longer carries the plan's expiry date.
- Kiro: refreshing usage on kiro-cli 3.x passes `--v2`.
- macOS: a Use System Certificates item in the menu, off by default. On, the bundled runtime trusts the certificates in the keychain, for networks where a corporate proxy inspects TLS.

#### Fixed

- Opening the leaderboard no longer opens the sign-in window by itself; the page has its own button.
- Grok: new sessions keep being ingested while the history is recovered, and the cost coverage is rebuilt when the logs return.
- Claude Code: SDK usage is counted unless it is matched to an OmO response.
- Leaderboard: snapshots can be written again after a device reset, and a refresh is no longer aborted by a timeout in Grok's cost lookup.
- Cloud sync: the upload cursor, baseline and throttle carry over from the official InsForge to Cloudflare.

### Upgrading

- **Windows**: once a newer release is found, the package is downloaded in the background while automatic updates are on; click "Restart to update" to finish. You can also right-click the tray icon and choose "Check for updates". A build following this fork or the official releases can update directly.
- **macOS and Linux**: download the new package from the release page.
- The installer shares the official app's install identity, so the two replace each other in place and leave your data directory alone.
- **On the hosted instance or a self-hosted server**: every server keeps its own accounts. `Invalid credentials` at sign-in means this server has no account with that email and password: the account is not there, or it was opened through Google or GitHub and never had a password. On this fork's hosted instance, signing up with an email and a password is enough to sign in (signup is open and needs no email verification); a self-hosted server goes by its own settings. "Forgot password" works only where the server has an email provider: the hosted instance has none, and answers `No email provider is configured.`

### For those who run their own instance

- Nothing changes on the server: this release's server bundle is identical to 2.1.0's, file for file (schema installer, 15 functions, deploy script). An instance deployed with 2.1.0 does not need to deploy again.
- This fork's hosted instance already runs the 2.1.0 server side, so the official cloud account card works there.

### Known limitations

- As in 2.1.0: the macOS and Linux packages are built on GitHub's build machines and have not been run by hand on a real Mac or Linux desktop.
- Background updates on Windows are covered by unit tests only; the whole path, from finding a newer release and downloading it in the background to installing on "Restart to update", is first exercised in the real world by the next release.
- On Windows with the Sogou Pinyin input method installed (we met it on one computer): after quitting, TokenTracker.exe can stay in the background for up to a minute before it goes, busy on one core for part of that time. Its window and tray icon go at once, the usage data is not affected, and starting it again right away works. The cause is the input method module's own exit handling, not TokenTracker: its stack shows the program itself long gone, and the input method module, which Windows loads into it, still finishing.

## [2.1.0] — 2026-11-30 · 上游 v1.5.34

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.1.0

### 这一版有什么

#### 新增

- 「设置 → 云服务」卡片顶部可以直接选：官方云、本分支的在线版，或自部署（填地址和 anon key）。选在线版不用手填任何东西。
- 切换服务器有引导：先说明会退出登录，并可以直接在新服务器上创建账号（昵称和邮箱已填好），或者选择「我已有账号」。切换后账号页会提示重新登录。
- 账号页面：当前账号、公开资料和官方云账号放在同一页。
- 登录窗口写明登录的是哪台服务器：连着官方云时有一行说明，免得把别的服务器上的账号输进去；连着别的服务器时显示它的地址。
- 绑定官方云账号：连着自部署实例或在线版时，密码只发给官方的登录接口，实例只保存官方的用户 ID。目前只记录关联；「同步到官方云」还没有推出。
- Windows 版的更新渠道多了「自定义…」：跟随你指定的 GitHub 仓库。只有对方的版本更高时才提示，下载必须在该仓库的 Releases 下并带 `SHA256SUMS` 校验文件，而且从不自动安装。
- 三个平台的仪表盘都有「更新内容」弹窗：显示当前版本、有没有新版本、最近几个版本的更新说明，按界面语言显示中文或英文那一半。
- 「关于」多了一页功能介绍：原项目的功能、本分支新增的内容，以及提交给上游的 PR 和它们在 GitHub 上的状态。
- 在线版（token.lcean.com）有了社区版自己的站点：链接都指向本分支，有自己的隐私政策和条款页；没有配置自己的统计密钥时，不发送任何统计数据。

#### 改进

- 新安装默认连在线版；从旧版本升级的保持原来的后端不变。

#### 修复

- Pi 会话通过几个后端使用同一个模型时，每个后端按自己的价格计费，按小时计价的模型按每一分钟各自的时间计价；按日期范围查看时结果一致，费用不完整时会标出来，后端费率不同的模型不再显示单一价卡。升级后重新扫描时如果遇到读不了的记录，会先保留原来的会话，直到扫描成功。
- Cursor 的用量导出读不了时（缺列、取不到，或者返回的是登录页/错误页），同步会说明原因，而不是什么都不显示；桌面程序的自动同步也会把这条记进日志。
- 安装在 T3 Code 自己的 `T3CODE_HOME` 下的 Antigravity 配置，不用额外设置也能找到。这一项已被上游合并。
- 自托管的实例补上了账单接口列出订单时要读的四列；2.1.0 之前，这个接口在这类实例上一律返回 503。

### 升级

- **Windows**：右键托盘图标，点「检查更新」；或者点侧边栏的「更新」。跟随本分支或官方版本的都可以直接升。
- **macOS 和 Linux**：到发布页下载新的安装包。
- 安装包和官方版用同一个安装标识，会原地互相替换，不改动数据目录。

### 给自己部署实例的人

- 安装器从 16 步增加到 18 步，后端函数从 14 个增加到 15 个。2.1.0 之前部署的实例要重新执行安装文件、重新部署函数、重新构建网页，绑定官方云账号的卡片才能用；步骤见部署指南的「日常维护」。
- 本分支的在线版如果还没完成这次升级，在那里绑定会报错，其他功能不受影响。
- 发布页里的 `TokenTracker-server-2.1.0.zip` 是现成的服务端安装包：建库脚本、15 个后端函数和部署脚本，不用克隆仓库也能升级。
- 这个安装包在 2026-12-01 在本机的 InsForge v2.3.3 上实测过两种情形：从零安装；以及先用 v2.0.0 标签的建库脚本建库（16 步），再用它升级。两种情形下建库、15 个函数、注册登录都通过。升级只新增两步，原有的 16 步不变，账号保留；账单接口升级前返回 503，升级后返回 200（不带令牌返回 401）。

### 已知限制

- 「同步到官方云」只有入口，还没有推出。
- 和 2.0.0 一样：macOS 和 Linux 的包由 GitHub 的构建机器构建，没有在真实的 Mac 或 Linux 桌面上手动运行过；托盘的更新菜单只做了单元测试。

---

### Changes in this release

#### Added

- At the top of the card under Settings → Cloud: the official cloud, this fork's hosted instance, or a self-hosted server (address and anon key). The hosted instance needs nothing typed in.
- Switching servers is guided: it says first that it signs you out, and offers to create an account on the new server with your name and email filled in, or to use one you already have. The account page then asks you to sign in again.
- Account page: your account, your public profile and your official cloud account on one page.
- The login window says which server it signs in to: on the official cloud a line says so, so that an account from another server is not typed into it; on another server it shows that server's address.
- Link an official cloud account: on a self-hosted server or the hosted instance, the password goes to the official sign-in API only, and the server stores just the official user ID. Today the link is all it keeps; "sync to the official cloud" has not shipped.
- The Windows app's update channel has a third choice, "Custom…": follow a GitHub repository you name. An update is offered only at a higher version, the download must live under that repository's Releases with a `SHA256SUMS` file, and it never installs on its own.
- The dashboard on all three platforms has a What's new dialog: the version running, whether a newer one exists, and the notes of the latest releases, the Chinese or the English half by interface language.
- About has a Features page: the original project's features, what this fork adds, and the pull requests proposed upstream with their state on GitHub.
- The hosted instance (token.lcean.com) has a site of the community edition's own: its links all lead to this fork, it has its own privacy and terms pages, and with no analytics key of its own configured it sends no analytics at all.

#### Improved

- New installs start on the hosted instance, and an install upgraded from an earlier version stays on the backend it had.

#### Fixed

- A pi session that reaches a model through several backends is billed by each backend's own rate, and a model priced by the hour is billed by the hour of each minute; a date range gives the same answer, an incomplete cost is marked as one, and a model whose backends have different rates shows no single rate card. Should the rescan after this version find a transcript it cannot read, the sessions from before are kept until it succeeds.
- When Cursor's usage export cannot be read (a column missing, the request failing, or a sign-in or error page coming back), sync says why instead of showing nothing; the desktop apps' automatic sync logs it too.
- Antigravity profiles kept under T3 Code's own `T3CODE_HOME` are found without a second setting. Merged upstream.
- A self-hosted instance gets the four columns the billing endpoint reads when it lists orders; before 2.1.0 the endpoint answered 503 on such an instance every time.

### Upgrading

- **Windows**: right-click the tray icon and choose "Check for updates", or click Update in the sidebar. Followers of this fork and of the official release can both update directly.
- **macOS and Linux**: download the new package from the release page.
- The installer shares the official app's install identity, so the two replace each other in place and leave your data directory alone.

### If you run your own instance

- The installer went from 16 steps to 18, and the backend functions from 14 to 15. An instance deployed before 2.1.0 has to run the install file again, redeploy the functions and rebuild the web page before the official cloud account card works on it; see "Day-to-day maintenance" in the deployment guide.
- Until this fork's hosted instance has had that upgrade, linking an account there fails with an error; nothing else is affected.
- `TokenTracker-server-2.1.0.zip` on the release page is the server side ready made: the schema installer, the 15 backend functions and the deploy script, so an upgrade needs no clone of the repository.
- On 2026-12-01 that bundle was tried on a local InsForge v2.3.3 in two ways: installed from scratch, and used to upgrade an instance whose schema came from the v2.0.0 tag's installer (16 steps). In both, schema, 15 functions, sign-up and sign-in passed. The upgrade adds two steps and leaves the 16 earlier ones and the accounts as they were; the billing endpoint answered 503 before it and 200 after it (401 without a token).

### Known limits

- "Sync to the official cloud" is an entry only; it has not shipped.
- As with 2.0.0: the macOS and Linux packages were built on GitHub's build machines and have not been run by hand on a real Mac or Linux desktop, and the tray's update menu is unit-tested only.

## [2.0.0] — 2026-11-28 · 上游 v1.5.34

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v2.0.0

本分支第一个自己编号的版本，内容是上游 v1.5.34 加上本分支的功能。上一个版本是 [v1.5.29-fork.1](https://github.com/LceAn/DuneTally/releases/tag/v1.5.29-fork.1)。

### 为什么是 2.0.0

从这个版本起，本分支自己编版本号，不再跟着上游的号走（之前的写法是「上游版本 + `-fork.N`」）。每次发布说明里写明基于上游哪个版本。

### 这一版有什么

#### 新增

- macOS 和 Linux 有了安装包（dmg、AppImage、deb、rpm），和 Windows 版出自同一份源码。
- 服务端部署指南：怎样部署自己的云端，客户端怎样连上去。

#### 改进

上游从 v1.5.30 到 v1.5.34 的更新：

- Windows：最大化时仪表盘不再被任务栏挡住。
- 升级时保留 Codex 的历史用量计数。
- Antigravity 配额：面板里 5 小时窗口排在 7 天窗口前面。
- 账号视图把尚未上传的用量也计入总量。
- 用量趋势可以关联到对应的会话；新增 T3 Code 的配额。

上游从 v1.5.31 起把官方账号的后端换成了 Cloudflare。这只影响使用官方地址的客户端：在设置里选了自部署服务器之后，读取和上传仍然走你自己的实例。

#### 修复

来自上游 v1.5.30 → v1.5.34：

- Claude 用量去重、Windows 上的钩子、Antigravity 凭据等问题。
- Codex 归档无法读取时，会话缓存不再丢失。

### 下载与安装

- 三个平台用的是同一份源码（本标签），都带着本分支的改动，包括在「设置 → 云服务」里切换云端后端。
- macOS 版是临时签名的，和官方版的做法一样。第一次打开会被系统拦下：先试着打开一次，然后到「系统设置 → 隐私与安全性」里往下翻，点「仍要打开」。旧系统可以右键点程序 → 「打开」。如果提示「已损坏」，在终端执行 `xattr -cr /Applications/TokenTracker.app` 后再打开。
- macOS 和 Linux 没有本分支的更新渠道：macOS 版自带的更新检查仍然连着上游的发布，Linux 版不检查更新。本分支的版本号高于上游当前的版本，所以 macOS 版不会被替换成官方版；有新版本时请手动下载安装包。

### 升级

- **从 v1.5.29-fork.1 升级**：右键托盘图标，点「检查更新」，会提示「更新到 2.0.0」。也可以直接下载安装包运行。
- **和官方版的关系**：安装包和官方版用同一个安装标识，会原地互相替换，不改动数据目录。
- **想换回官方版本**：在「设置 → App 与更新 → 更新渠道」里选「官方版本」，之后托盘会出现「切换到官方版本」。换回去之后想再回到本分支，需要重新运行本分支的安装包。

### 已知限制

- macOS 和 Linux 的包是在 GitHub 的构建机器上打出来的。机器上跑了两套测试（Node 包和网页面板），解包核对过版本、签名和内容，并从打好的包里启动过内置服务。程序本身还没有在真实的 Mac 或 Linux 桌面上手动运行过。
- 自托管服务端目前是技术预览，说明见部署指南。
- 这个安装包由自动化流程构建和验证：单元测试、界面测试、完整的打包流程，以及用包里的更新代码对 GitHub 做的实测。托盘里的更新菜单和确认弹窗只做了代码走查和单元测试，没有在真实桌面上手动点过。遇到问题请[提 issue](https://github.com/LceAn/DuneTally/issues)。

---

The first release this fork numbers itself. It carries upstream v1.5.34 plus the fork's additions. The previous release was [v1.5.29-fork.1](https://github.com/LceAn/DuneTally/releases/tag/v1.5.29-fork.1).

### Why 2.0.0

From this release on the fork numbers its own releases instead of following upstream's number (it used to be "upstream version + `-fork.N`"). Each set of release notes names the upstream version it is based on.

### Changes in this release

#### Added

- macOS and Linux packages (dmg, AppImage, deb, rpm), built from the same source as the Windows app.
- A server deployment guide: how to deploy your own cloud, and how to point a client at it.

#### Improved

Upstream's changes from v1.5.30 to v1.5.34:

- Windows: a maximized dashboard no longer hides behind the taskbar.
- Codex usage counts from earlier versions are preserved on upgrade.
- Antigravity quotas: the 5-hour window is listed above the 7-day one.
- The account view includes usage that has not been uploaded yet.
- Usage trends link to the sessions behind them, and T3 Code quotas were added.

From v1.5.31 upstream moved the backend of official accounts to Cloudflare. That only affects clients on the official address: after picking a self-hosted server in Settings, reads and uploads still go to your own instance.

#### Fixed

From upstream v1.5.30 → v1.5.34:

- Claude usage deduplication, the hooks on Windows, Antigravity credentials and the like.
- Session caches no longer disappear when a Codex archive cannot be read.

### Download and install

- All three platforms are built from the same source (this tag) and carry the fork's additions, including switching the cloud backend under Settings → Cloud.
- The macOS app is ad-hoc signed, the same as the official release. macOS blocks the first launch. Try to open it once, then scroll down in System Settings → Privacy & Security and click Open Anyway. On older systems, right-click the app → Open instead. If macOS says the app is damaged, run `xattr -cr /Applications/TokenTracker.app` in Terminal and open it again.
- These two apps have no update channel for this fork: the macOS app's own update check still follows the upstream releases, and the Linux app does not check. Because the fork's number is above upstream's current one, the macOS app will not be replaced by the official release; download the new package by hand when one comes out.

### Upgrading

- **From v1.5.29-fork.1**: right-click the tray icon and choose "Check for updates"; it offers "Update to 2.0.0". You can also download the installer and run it.
- **Next to the official app**: the installer shares the official app's install identity, so the two replace each other in place and leave your data directory alone.
- **Going back to the official release**: under Settings → App & Updates → Update channel, pick the official release. The tray then offers to switch. Once you are on the official release, coming back to this fork means running this fork's installer again.

### Known limits

- The macOS and Linux packages were built on GitHub's build machines. There the test suites ran (the Node package and the dashboard), each package was unpacked to check its version, signature and contents, and the bundled server was started from the finished package. The apps themselves have not been run by hand on a real Mac or Linux desktop.
- The self-hosted server is a technical preview; see the deployment guide.
- This build was made and verified by automation: unit tests, dashboard tests, the complete packaging pipeline, and a live check against GitHub with the updater code from the package itself. The tray's update menu and confirmation dialogs were only desk-checked and unit-tested, never clicked through on a real desktop. If something goes wrong, please [open an issue](https://github.com/LceAn/DuneTally/issues).

## [1.5.29-fork.1] — 2026-11-27 · 上游 v1.5.29

发布页 / Release page: https://github.com/LceAn/DuneTally/releases/tag/v1.5.29-fork.1

社区分支的第一个版本，不是官方发布。基于上游 v1.5.29（MIT 协议），包含上游 v1.5.29 的全部内容。

### 这一版有什么

#### 新增

- 更新渠道可选：「设置 → App 与更新 → 更新渠道」里可以选「社区分支」或「官方版本」。
- 在设置里切换云端后端：「设置 → 云服务」新增服务器卡片，可以在官方云和自部署实例之间切换，也可以随时恢复官方云（[#1082](https://github.com/xiufengsun/TokenTracker/pull/1082)）。
- 保存前测试连接：由本地服务探测目标地址是否可达，并区分证书错误和地址错误（[#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)）。
- 切换前确认：已登录时切换服务器或更换 anon key 会退出登录，所以先弹窗确认（[#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)）。
- 当前服务器状态：打开设置时自动检查当前后端，显示「已连接」或「服务器不可达」（[#1086](https://github.com/xiufengsun/TokenTracker/pull/1086)）。
- 「关于」页面：「设置 → 应用 → 关于」，项目介绍和贡献者列表（[#1081](https://github.com/xiufengsun/TokenTracker/pull/1081)）。

#### 修复

- 云服务子页面的「设置」标题比其他子页面小，已修正（[#1079](https://github.com/xiufengsun/TokenTracker/pull/1079)）。

### 更新渠道

- **社区分支**（默认）：跟随本仓库的发布，会自动下载并安装新版本。
- **官方版本**：跟随上游的官方发布。选中后，下一次更新会把社区分支版本替换成官方版本，社区分支独有的功能会被移除。安装前一定会让你确认，不会在后台自己换掉。

换到官方版本之后，官方客户端不认识本分支，想换回来需要重新下载本页的安装包安装。

### 安装说明

- 和官方版用同一个安装位置和产品标识，可以直接覆盖安装，不会动你的数据目录。
- 安装包没有数字签名（官方的 Windows 安装包同样没有），首次运行时 Windows 可能会弹出 SmartScreen 提示。
- 通过 npm、Homebrew 等方式安装的是官方版本，不包含上面的改动。

### 换回官方版本

两种方式：在「设置 → App 与更新 → 更新渠道」里选「官方版本」再检查更新；或者直接去[上游 Releases](https://github.com/xiufengsun/TokenTracker/releases/latest) 下载官方安装包覆盖安装。

---

The community fork's first release, not an official one. Based on upstream v1.5.29 (MIT license) and including everything in upstream v1.5.29.

### Changes in this release

#### Added

- Choice of update channel: Settings → App & Updates → Update channel lets you follow the community fork or the official releases.
- Switch the cloud backend in Settings: a Server card under Settings → Cloud switches between the official cloud and a self-hosted instance, and restores the official cloud at any time ([#1082](https://github.com/xiufengsun/TokenTracker/pull/1082)).
- Test the connection before saving: the local server probes the target and tells certificate errors apart from address errors ([#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)).
- Confirm before switching: switching servers or changing the anon key signs you out, so the card asks first ([#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)).
- Current server status: opening Settings checks the active backend and shows Connected or Server unreachable ([#1086](https://github.com/xiufengsun/TokenTracker/pull/1086)).
- About page: Settings → App → About, with the project introduction and contributors ([#1081](https://github.com/xiufengsun/TokenTracker/pull/1081)).

#### Fixed

- The Settings title on the Cloud sub-page was smaller than on other sub-pages ([#1079](https://github.com/xiufengsun/TokenTracker/pull/1079)).

### Update channel

- **Community fork** (the default): follows this repository's releases and installs new versions automatically.
- **Official release**: follows the upstream releases. The next update replaces the fork build with the official version, which removes the fork-only features. You are always asked to confirm first; it never switches on its own in the background.

Once you are on the official release, the official app does not know about this fork. To come back, download the installer from this page and run it again.

### Installing

- It shares the official app's install location and product identity, so it installs over it in place and leaves your data directory alone.
- The installer is not code-signed (neither is the official Windows installer), so Windows may show a SmartScreen prompt the first time you run it.
- Installing through npm, Homebrew and the like gives you the official release, without the changes above.

### Going back to the official release

Either pick **Official release** under Settings → App & Updates → Update channel and check for updates, or download the official installer from [upstream Releases](https://github.com/xiufengsun/TokenTracker/releases/latest) and install it over this one.
