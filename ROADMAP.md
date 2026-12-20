# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

2.2.5，发布于 2026-12-17，基于上游 v1.5.57。这一版的内容在 [CHANGELOG.md](CHANGELOG.md)。

### 下一个版本：2.2.6

2.2.5 之后的版本：把前面留到后面的两处补上——用 GitHub、Google、微软账号登录，以及原来只在官方云上有的十二枚成就（后一处已经在代码里）——以及表里其它的项目。标「已完成，等发布」的项目已经在代码里，要等这一版发布后才会出现在装好的程序里。2026-12-18 又记进来一批：网页版的对比页、主题接口和全界面的玻璃、首页的日期范围、限额页的布局、成就的深化。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 另外十二枚成就搬到本分支的后端 | 自部署实例和本分支的在线版自己算「Token 巨擘」到「老兵」这 12 枚徽章：排行榜的每一行带着这个人最好的三枚和总数，公开主页显示已获得的，自己的成就页能看到每一枚的进度。规则和阈值跟官方云是同一份；自部署实例要重新执行一次安装文件 | 中 | 已完成，等发布 | [部署指南](server/README.md) |
| 网页版的功能对比页 | 「社区版多了什么」做成一个给访客看的网页：自己的页头和页脚、首屏、三种用法各一张卡片；对比表可以只看三边不一样的、只看社区版有的，可以搜索，宽屏下表头吸顶，手机上一次看一列、在上面的卡片里点选。「关于 → 功能对比」里的复制链接按钮换成「在网页上查看」 | 中 | 已完成，等发布 | 在线版的 `/features` 页面（网页重新部署后） |
| 主题接口和全界面的液态玻璃 | 一份主题就是一份 JSON（配色，玻璃的强度、透明度和模糊，圆角）。设置里多一页「主题」：几个内置主题，强调色自己调，能导入、导出；卡片和弹窗的玻璃、背景氛围和窗口的透明度都在这一页里调。网站上有主题页 `/themes`：自带的主题在那里复制代码就能用，页面上写了怎么做主题、到哪里提交自己做的 | 大 | 已完成，等发布 | 在线版的 `/themes` 页面（网页重新部署后） |
| 首页的日期范围 | 「总计」是全部用量，不再是最多 24 个月，从第一个有用量的月份画起（连着云端账号时写明云端的数据最早到哪一天）；多一个「年」（最近 12 个月）；「自定义」里有今天、最近 7 天、本月、今年这些快捷项；跨度超过 92 天按周看，超过两年按月，明细跟着变 | 中 | 已完成，等发布 | — |
| 限额页的布局 | 没连接的服务商默认不显示（设置里有开关，默认开）；可以换成网格、紧凑，或按紧急程度排；页面上直接拖动排序；卡片重新画过 | 中 | 已完成，等发布 | — |
| 成就更有用 | 拿到或升级徽章时有提示；成就页和首页写着离下一枚还差多少；可以选一枚当称号、挑几枚放在主页最上面（要给实例加第 21 步）；能生成成就墙的图片；达到指定徽章解锁对应主题 | 大 | 已完成，等发布 | [部署指南](server/README.md) |
| 没有变化时同步更快 | 现在即使本地数据一点没变，一次同步也要花约 7 秒的处理器时间（已经量出来花在哪里）。这一项把它降下来 | 中 | 计划中 | — |
| Windows 后台更新的第一次实战 | 用户从旧版更新到新版时，安装包在后台下好，点「重启以更新」才安装；持续跟进它在真实环境里暴露的问题 | 小 | 进行中 | [更新日志](CHANGELOG.md) |
| 桌面宠物的渲染线程出故障时不再退出 | 渲染出错后宠物自己恢复，程序和面板不受影响。现在遇到这种错误，整个程序会直接退出 | 中 | 计划中 | — |
| 自托管网页上的 README 徽章 | 自建实例上的 README 徽章和个人主页卡片不再是 404：两个图片函数随自托管包一起部署，数字取自实例自己的榜单，谁拿得到和榜单一致；个人主页上的「复制 README 徽章」在这类实例上也出现了。自部署实例要重新部署一次函数 | 小 | 已完成，等发布 | [部署指南](server/README.md) |
| 在线版能自己找回密码 | 在线版配置邮件服务或第三方登录之一：忘记密码的用户可以自己重置，或者换一种方式登录，不用等维护者 | 小 | 计划中 | [部署指南](server/README.md) |
| 超大数据库分段读取 | 一个几个 GB 的本地数据库（例如用了几个月的 OpenCode）原来读到内存预算就停下，只让这一个来源报错，同步的其余部分照常完成；上游 v1.5.56 改成了边读边交出每一行，但还没有在几个 GB 的数据库上核对过。这一项先核对它确实读得完，读不完的话按保存的位置分段读完，OpenCode 的用量不再停在那里 | 中 | 计划中 | [上游 #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| 本分支自己加的内容的法语文案 | 上游 v1.5.44 带来了法语；2.2.5 起「功能对比」这一页和侧边栏样式有了法文，但本分支自己加的其它页面和文案（设置里的各个子页、更新内容等）还没有，这些地方显示英文 | 中 | 计划中 | — |
| 用 GitHub、Google 或微软账号登录 | 在线版和自部署实例除了邮箱，还能用 GitHub、Google、微软账号注册、登录和绑定。面板和桌面程序这边的按钮是现成的，登记应用的脚本（`configure-signin.cjs`）和部署指南的一节也有了；还差实例的管理员在各平台登记应用。带真实应用的完整登录还没有在任何实例上从头走过一遍，所以还不能标完成 | 中 | 进行中 | [部署指南](server/README.md) |
| Gemini 桌面应用的用量 | 调查中：Gemini 的桌面应用（Windows 和 Mac）在本地不保存 token 数，精确的用量拿不到；现在看它的数据目录里有没有可以用来估算的对话缓存。能做的话是估算，由用户自己选择开不开 | 中 | 进行中 | — |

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

2.2.5, released on 2026-12-17, on upstream v1.5.57. What is in it is in [CHANGELOG.md](CHANGELOG.md).

### Next version: 2.2.6

The version after 2.2.5: the two pieces left for later — signing in with a GitHub, Google or Microsoft account, and the twelve achievements that existed only on the official cloud (the second of them already in the code) — and the other items in the table. Anything marked Done, waiting for release is already in the code and reaches installed apps when this version ships. A batch was added on 2026-12-18: the comparison page designed for the web, the theme interface with glass over the whole interface, the Dashboard's date ranges, the Limits page's layout, and achievements that do more.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| The other twelve achievements, brought to this fork's backend | A self-hosted instance and this fork's hosted instance work out the twelve badges from Token Titan to Veteran themselves: each row of the leaderboard carries a user's best three and how many they have, a profile page shows the ones earned, and the owner's own achievements page shows the progress of every one. The rules and the thresholds are the official cloud's own; a self-hosted instance runs the install file once more | M | Done, waiting for release | [Deployment guide](server/README.en.md) |
| The comparison page designed for the web | "What the community edition adds" becomes a page for visitors: its own header and footer, a hero, a card for each way to run it; the comparison table can show only what differs or only what the community edition has, can be searched, keeps its head over the page on a wide screen, and on a phone shows one column at a time, picked from the cards above. The copy-link button under About → Compare becomes "See it on the web" | M | Done, waiting for release | the hosted instance's `/features` page (once the web page is deployed again) |
| A theme interface, and liquid glass over the whole interface | A theme is one piece of JSON (the colours; the strength, transparency and blur of the glass; radius). Settings has a Theme page: a few built-in themes, an accent of your own, import and export, and the glass on cards and dialogs, the backdrop and the window's transparency, all set on that page. The website has a themes page, `/themes`: the themes that come with the app are copied from there to use, and the page says how a theme is made and where to offer one of your own | L | Done, waiting for release | the hosted instance's `/themes` page (once the web page is deployed again) |
| The Dashboard's date ranges | "Total" is all the usage, not the last 24 months at most, drawn from the first month that has usage (on a cloud account it says from which day the cloud's data starts); there is a "Year" (the last 12 months); "Custom" offers Today, Last 7 days, This month, This year and more; longer than 92 days is shown by week and longer than two years by month, and the breakdown follows | M | Done, waiting for release | — |
| The Limits page's layout | Providers that are not connected are hidden by default (a switch under Settings, on by default); the list can be a grid, compact, or ordered by what runs out first; rows are dragged into order on the page; the cards are drawn again | M | Done, waiting for release | — |
| Achievements that do more | A notice when a badge is earned or moves up a tier; the achievements page and the Dashboard say how far the next one is; one badge can be worn as a title and a few picked for the top of the profile page (step 21 for an instance); an image of the wall can be made; a badge unlocks the theme that goes with it | L | Done, waiting for release | [Deployment guide](server/README.en.md) |
| A sync with nothing changed is faster | Even when not a byte of local data changed, a sync takes about 7 seconds of processor time (measured, and the places it goes are known). This brings it down | M | Planned | — |
| The first real run of background updates on Windows | When upgrading to newer releases, packages download in the background and install on "Restart to update"; track and fix any issues surfaced in real use | S | In progress | [Changelog](CHANGELOG.md) |
| The desktop pet survives a failed render thread | After a rendering error the pet recovers by itself, and the app and the dashboard carry on. Today an error of that kind quits the whole app | M | Planned | — |
| The README badge on the self-hosted web | The README badge and the profile card on a self-built instance are no longer a 404: the two image functions come with the self-host bundle and read the instance's own board, for whoever is on it, and "Copy README badge" on a profile page is offered there too. A self-hosted instance deploys the functions once more | S | Done, waiting for release | [Deployment guide](server/README.en.md) |
| Passwords can be recovered on the hosted instance without the maintainer | The hosted instance gets a mail service or a connected account provider: someone who forgot a password resets it alone, or signs in another way, without waiting for the maintainer | S | Planned | [Deployment guide](server/README.en.md) |
| A very large database is read in slices | A local database of a few GB (OpenCode after some months, for example) used to stop at a memory budget and fail as that one source, with the rest of the sync finishing as usual; upstream v1.5.56 now hands out each row as it is read, but that has not been checked on a database of a few GB. This first checks that it is read to the end, and where it is not has it read on in slices from the saved position, so OpenCode usage no longer stops there | M | Planned | [Upstream #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| French text for what the fork added | Upstream v1.5.44 brought French; from 2.2.5 on the comparison page and the sidebar layouts are in French, but the other pages and text the fork added on its own (the Settings sub-pages, the release notes and so on) have no French yet and show English there | M | Planned | — |
| Signing in with GitHub, Google or Microsoft | Besides email, the hosted instance and self-hosted servers take a GitHub, Google or Microsoft account to sign up, sign in and link. The buttons in the dashboard and the desktop app are there, and so are the script that registers the applications (`configure-signin.cjs`) and a section of the deployment guide; what is left is for the administrator of an instance to register an application with each provider. A complete sign-in with a real application has not yet been gone through from the start on any instance, so it cannot be marked done | M | In progress | [Deployment guide](server/README.en.md) |
| Usage of the Gemini desktop app | Under investigation: the Gemini desktop app (Windows and Mac) keeps no token counts on the machine, so the exact usage cannot be had; what is being looked at now is whether its data folder holds a conversation cache to estimate from. What can be had is an estimate, switched on by the user and not by default | M | In progress | — |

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
