# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

2.2.10，发布于 2026-12-30，基于上游 v1.5.72。这一版的内容在 [CHANGELOG.md](CHANGELOG.md)。

### 下一个版本：2.2.11

2.2.10 之后的版本：把前面留到后面的一处补上——用 GitHub、Google、微软账号登录——以及表里其它的项目。标「已完成，等发布」的项目已经在代码里，要等这一版发布后才会出现在装好的程序里。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 可选的 Material 桌面风格 | 在「外观 → 主题」选窄导航和实色卡片，图标下面有短标签。配色可自由搭配，切回标准界面时恢复原有玻璃设置 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 液态玻璃界面的层次和布局 | 用量页把「全部」和各工具分开，窗口收窄时卡片自动换行，横向滚动明细时日期留在左边。设置、排行榜和侧栏的选中项更清楚，侧栏折叠后账号菜单也能完整显示 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 网站的「关于」页，首页通向整个站 | 在线版首页的页头多了「关于」和「功能对比」，页脚是三栏站点导航。新的 `/about` 页写给访客看：这是什么、现在哪个版本、基于上游哪一版；这一版更新了什么（从随网页打包的更新日志里读，按读者的语言显示，分成新增、改进、修复，点开看全文）；和原版的差异（亮点、三种用法、对比表）；以前的版本 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 网站的昼夜切换，首页的白天样子 | 首页跟着主题走：浅色是一页白天的样子，深色和原来一样。首页的页头和「功能对比」「主题」「关于」每页的页头都有一枚切换按钮（浅色时是月亮，深色时是太阳），和侧栏底部那个开关是同一个设置 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 浏览器里不再弹出「更新了什么」 | 网页每重新构建一次，下一次打开就弹出更新内容——现在只在程序里更新之后才弹；浏览器里不弹，更新内容仍在「关于」页和网站的「关于」页里 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 同步上游 v1.5.59 到 v1.5.67 | 只取新增的，和本分支已经有的做法不重复：年度回顾做成完整的一页、一批新模型的计价、Command Code 的月度额度、上游的修复和性能改动。上游的「更新内容」弹窗和本分支已有的东西没带进来，细节见[更新日志](CHANGELOG.md) | 大 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 同步上游 v1.5.68 到 v1.5.72 | 只取新增的，和本分支已经有的做法不重复：质量每美元卡片（QPD）、统一的日期选择器、用量趋势重新画过、OpenKodo 和 Antigravity CLI 的限额、豆包的桌面端用量跟踪、新模型的计价、Windows 外观策略等，以及上游的修复。上游收紧液态玻璃的那一版没带进来，细节见[更新日志](CHANGELOG.md) | 大 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 同一个模型的多种写法可以合并成一行 | 各软件的模型名带着自己的前缀或后缀（比如 `anthropic/claude-…` 和 `claude-…`、带日期后缀的版本），仪表盘现在把它们分开列，看着像好几个模型。在设置里勾选用量里记录过的模型（也可以手填），再选其中一个作为显示的名称，其余折进这一行；点一下展开，里面是每个写法各自的用量和费用。登录后这份列表存在账号里，换设备、用网页版都一样；没登录时仍只存在这台设备 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 年度回顾最后一页的链接指回本分支 | 年度回顾（Wrapped）最后一页的「前往 TokenTracker 官网」和「在 GitHub 查看源码」原来还是上游的 tokentracker.cc 和 xiufengsun/TokenTracker。现在指向本分支的在线版（token.lcean.com）和仓库（LceAn/TokenTracker），按钮文字、关于弹窗、分享文案、海报和徽章的签名一并改了 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 没有变化时同步更快 | 现在即使本地数据一点没变，一次同步也要花约 7 秒的处理器时间（已经量出来花在哪里）。这一项把它降下来 | 中 | 计划中 | — |
| Windows 后台更新的第一次实战 | 用户从旧版更新到新版时，安装包在后台下好，点「重启以更新」才安装；持续跟进它在真实环境里暴露的问题 | 小 | 进行中 | [更新日志](CHANGELOG.md) |
| 桌面宠物的渲染线程出故障时不再退出 | 渲染出错后宠物自己恢复，程序和面板不受影响。现在遇到这种错误，整个程序会直接退出 | 中 | 计划中 | — |
| 在线版能自己找回密码 | 在线版配置邮件服务或第三方登录之一：忘记密码的用户可以自己重置，或者换一种方式登录，不用等维护者 | 小 | 计划中 | [部署指南](server/README.md) |
| 超大数据库分段读取 | 一个几个 GB 的本地数据库（例如用了几个月的 OpenCode）原来读到内存预算就停下，只让这一个来源报错，同步的其余部分照常完成；上游 v1.5.56 改成了边读边交出每一行，但还没有在几个 GB 的数据库上核对过。这一项先核对它确实读得完，读不完的话按保存的位置分段读完，OpenCode 的用量不再停在那里 | 中 | 计划中 | [上游 #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| 本分支自己加的内容的法语文案 | 上游 v1.5.44 带来了法语；2.2.5 起「功能对比」这一页和侧边栏样式有了法文，2.2.6 起主题页、网站的 `/themes` 页、重新排过的 `/features`、限额页的新看板、首页的日期范围和成就的分享图也有了（日文、韩文、德文是一起补的）；但本分支自己加的其它页面和文案（设置里的其它子页、更新内容等）还没有，这些地方显示英文 | 中 | 计划中 | — |
| 用 GitHub、Google 或微软账号登录 | 在线版和自部署实例除了邮箱，还能用 GitHub、Google、微软账号注册、登录和绑定。面板和桌面程序这边的按钮是现成的，登记应用的脚本（`configure-signin.cjs`）和部署指南的一节也有了；还差实例的管理员在各平台登记应用。带真实应用的完整登录还没有在任何实例上从头走过一遍，所以还不能标完成 | 中 | 进行中 | [部署指南](server/README.md) |
| Gemini 桌面应用的用量 | 调查中：Gemini 的桌面应用（Windows 和 Mac）在本地不保存 token 数，精确的用量拿不到；现在看它的数据目录里有没有可以用来估算的对话缓存。能做的话是估算，由用户自己选择开不开 | 中 | 进行中 | — |
| 社区版 V1 侧边栏换了一种排法，和 V2 一眼就分得开 | 原来两套社区版样式只有更新按钮不同（V1 是带版本号的小胶囊，V2 是绿色圆钮），其余一模一样，没有更新时完全看不出区别。现在两套是上下对调的两面：V2 仍是品牌在左上、Star 在旁边、有新版本时下面一颗绿色圆钮，底部是账号、收起和主题；V1 换成账号和收起在顶部、页面在中间、品牌在底部收尾，旁边是 Star、一枚带版本号（收起后只剩箭头）的更新胶囊和主题切换。两种样式里账号、成就、设置都从账号的菜单里打开，手机上的抽屉也各按各的排法 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |

#### 等外部条件

| 项目 | 卡在哪里 | 相关 |
| --- | --- | --- |
| 同步到官方云 | 等官方云那边的做法明确之后再做 | [上游 #1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |

### 之后的想法

- 每天固定时间段的用量筛选：2.2.1 起有、2.2.5 随上游的做法换掉的那一种（现在只有「从某天几点几分到另一天几点几分」）。要的话和上游的写法并存着做回来。
- Linux 版检查更新。macOS 版从 2.2.1 起连的是本分支的发布，Linux 版还不检查。
- 社区实例目录：把不同人运营的实例列出来，在设置里直接选（上游 #1119 的第 2 点）。

### 怎么参与

- 想做其中一项：在 issue 里说一声，或者直接提 PR，做法见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 觉得顺序不对，或者少了什么：在 issue 里说明理由，我们一起调整。
- 这份文件由维护者维护，进度以这里为准；它随安装包内置，「关于」页面的「路线图」读的就是它。

---

## English

This file says what comes next. Once a version is released, everything marked **Done, waiting for release** here moves to [CHANGELOG.md](CHANGELOG.md) and "Next version" starts over. There are three states: **Planned**, **In progress** and **Done, waiting for release**. What has shipped is in the changelog; how this file is maintained is in [CONTRIBUTING.md](CONTRIBUTING.md).

### Current version

2.2.10, released on 2026-12-30, on upstream v1.5.72. What is in it is in [CHANGELOG.md](CHANGELOG.md).

### Next version: 2.2.11

The version after 2.2.10: the one piece left for later — signing in with a GitHub, Google or Microsoft account — and the other items in the table. Anything marked Done, waiting for release is already in the code and reaches installed apps when this version ships.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| Optional Material desktop style | In Appearance → Theme, choose a narrow rail with short labels below icons and solid cards. Pair it with any palette, or switch back to Standard to restore the glass settings | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Layout and contrast in Liquid Glass | Usage separates All from individual tools, fits cards to the available space and keeps dates visible as the table scrolls. Selections stand out in Settings, the leaderboard and the sidebar. The account menu opens in full even with the sidebar collapsed | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The site's About page, and a home page that leads to the rest of the site | The home page of the hosted instance gains About and Compare in its header and a footer of the site in three columns. The new `/about` page is for a visitor: what this is, which version is out and on which upstream version; what the version brings (read from the release notes that ship with the web page, in the reader's language, under what was added, what got better and what was fixed, each unfolding to the whole of it); how it differs from the original (the highlights, the three ways, the comparison); and the versions before | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The site's light/dark switch, and a home page for the day | The home page follows the theme: light is a look for the day, dark is as it was. A switch sits in the home page's header and in the header of every public page (Compare, Themes, About) — a moon on a light page, a sun on a dark one — and is the same setting as the switch at the bottom of the sidebar | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| No more What's new in a browser | Each rebuild of the site made the sheet open on the next visit; it now opens inside the apps only, after an update. In a browser it never opens by itself, and the notes stay under About and on the site's About page | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Synced upstream v1.5.59 to v1.5.67 | Only what is new and not what the fork already does another way: the annual review as a full page, pricing for a batch of new models, Command Code's monthly window, upstream's fixes and performance work. Upstream's What's new dialog and what the fork already has were not taken; see the [changelog](CHANGELOG.md) | L | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Synced upstream v1.5.68 to v1.5.72 | Only what is new and not what the fork already does another way: the quality-per-dollar (QPD) card, one date picker across the dashboard, the redesigned Usage Trend, OpenKodo and Antigravity CLI limits, Doubao desktop usage tracking, pricing for new models, the Windows appearance policy and upstream's fixes. Upstream's Liquid Glass restraint release was not taken; see the [changelog](CHANGELOG.md) | L | Done, waiting for release | [Changelog](CHANGELOG.md) |
| One model under several names can be merged into one row | Each tool spells a model its own way, with its own prefix or suffix (for example `anthropic/claude-…` and `claude-…`, or a dated build), and the dashboard lists them apart, as if they were different models. In Settings you tick the models the usage has recorded (or type them by hand), pick one of them as the name shown, and the rest fold into it; clicking the merged row unfolds each spelling with its own usage and cost. Signed in, the list is kept with your account, so it follows you to every device and the hosted site; signed out it stays on this device | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The Wrapped film's last page links to the fork | The last page of the annual review (Wrapped) still sent "Visit TokenTracker" and "Source on GitHub" to upstream's tokentracker.cc and xiufengsun/TokenTracker. They now lead to this fork's site (token.lcean.com) and repository (LceAn/TokenTracker), and so do the button label, the About dialog, the caption and the poster and badge signature | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| A sync with nothing changed is faster | Even when not a byte of local data changed, a sync takes about 7 seconds of processor time (measured, and the places it goes are known). This brings it down | M | Planned | — |
| The first real run of background updates on Windows | When upgrading to newer releases, packages download in the background and install on "Restart to update"; track and fix any issues surfaced in real use | S | In progress | [Changelog](CHANGELOG.md) |
| The desktop pet survives a failed render thread | After a rendering error the pet recovers by itself, and the app and the dashboard carry on. Today an error of that kind quits the whole app | M | Planned | — |
| Passwords can be recovered on the hosted instance without the maintainer | The hosted instance gets a mail service or a connected account provider: someone who forgot a password resets it alone, or signs in another way, without waiting for the maintainer | S | Planned | [Deployment guide](server/README.en.md) |
| A very large database is read in slices | A local database of a few GB (OpenCode after some months, for example) used to stop at a memory budget and fail as that one source, with the rest of the sync finishing as usual; upstream v1.5.56 now hands out each row as it is read, but that has not been checked on a database of a few GB. This first checks that it is read to the end, and where it is not has it read on in slices from the saved position, so OpenCode usage no longer stops there | M | Planned | [Upstream #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| French text for what the fork added | Upstream v1.5.44 brought French; from 2.2.5 on the comparison page and the sidebar layouts are in French, and from 2.2.6 on so are the Theme page, the site's `/themes` page, the arranged `/features`, the Limits page's new board, the Dashboard's date ranges and the share image (Japanese, Korean and German were added at the same time); but the other pages and text the fork added on its own (the other Settings sub-pages, the release notes and so on) have no French yet and show English there | M | Planned | — |
| Signing in with GitHub, Google or Microsoft | Besides email, the hosted instance and self-hosted servers take a GitHub, Google or Microsoft account to sign up, sign in and link. The buttons in the dashboard and the desktop app are there, and so are the script that registers the applications (`configure-signin.cjs`) and a section of the deployment guide; what is left is for the administrator of an instance to register an application with each provider. A complete sign-in with a real application has not yet been gone through from the start on any instance, so it cannot be marked done | M | In progress | [Deployment guide](server/README.en.md) |
| Usage of the Gemini desktop app | Under investigation: the Gemini desktop app (Windows and Mac) keeps no token counts on the machine, so the exact usage cannot be had; what is being looked at now is whether its data folder holds a conversation cache to estimate from. What can be had is an estimate, switched on by the user and not by default | M | In progress | — |
| Community V1 sidebar turned the other way up, so it no longer looks like V2 | The two community layouts differed only in the update button — V1 a small pill naming the version, V2 a green round button — and the rest was the same, so with no update to install there was no telling which one was chosen. They are mirror images now. Community V2 is as it was: the brand at the top left with the Star beside it and, while there is an update, a green round button under them, and the account, the collapse control and the theme switch on one row at the bottom. Community V1 is the other way up: the account and the collapse control open the sidebar (the account still opens its menu: profile, achievements, settings), the pages follow, and the brand closes it — under the brand, the Star, an update shown as a pill naming its version, and the theme switch; collapsed, the icon alone with the arrow. The phone's drawer follows the order of its layout too | M | Done, waiting for release | [Changelog](CHANGELOG.md) |

#### Waiting on something else

| Item | What it waits for | Related |
| --- | --- | --- |
| Sync to the official cloud | The official cloud's side of it to be clear | [Upstream #1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |

### Later

- Usage filtered to the same hours every day: the kind there was from 2.2.1 on, which 2.2.5 gave up for upstream's way (there is only "from that day at that time to that day at that time" now). If it is wanted, it can be made again beside upstream's.
- Update checks on Linux. From 2.2.1 on the macOS app follows this fork's releases; the Linux app still does not check.
- A community instance registry: instances run by different people, listed and pickable in Settings (point 2 of upstream #1119).

### How to take part

- Want to do one of these: say so in an issue, or send a pull request; see [CONTRIBUTING.md](CONTRIBUTING.md) for how.
- Think the order is wrong, or something is missing: say why in an issue and we will adjust it together.
- The maintainer keeps this file and it is the record of progress; it ships inside the app, and the Roadmap page under About reads it.
