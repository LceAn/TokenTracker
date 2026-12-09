# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

2.2.0，发布于 2026-12-09，基于上游 v1.5.42。这一版的内容在 [CHANGELOG.md](CHANGELOG.md)。

### 下一个版本：2.2.1

2.2.0 之后的跟进版：把桌面端的响应速度提上来，补上 2.2.0 用起来不顺手的几处。标「已完成，等发布」的项目已经在代码里，要等这一版发布后才会出现在装好的程序里。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 启动更快 | 启动后到开始读取本地数据的时间从约 18 秒降到约 5 秒（开发机上实测）：每次启动时核对本机运行文件改成并行进行，启动时不再加载用不到的模块；Windows 程序发现本地服务已经就绪的时间也提前了（按启动日志估算约 2 秒）。首屏只加载用得上的脚本，其它语言的文案等到切换语言时才下载 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 额度页先显示上次的结果 | 打开额度页直接显示上一次的读数，同时在后台重新读取；读取期间刷新图标转动，取到新结果后自动替换，也可以点刷新按钮 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| WSL 检测结果保存下来 | 检测 WSL 发行版的结果保存在本机，默认每天才重新检测一次，间隔可以改（每次启动、每 6 小时、每天、每周、仅手动）；不再为了检测去唤醒已停止的发行版 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 成就跟着账号走 | 开着云同步时，在本机算出来的三枚成就（项目游侠、专情项目、夜猫子）跟着账号走：同一账号在另一台设备上登录也能看到。只上传成就的结果，不上传计算它用的用量；没开云同步的设备只读取、不上传。需要服务器升级到这一版的安装包 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 「资料」分成三页 | 设置里的「资料」分成「账号」「公开主页」「云服务」三页，「云服务」不再单独列在左侧；它下面的服务器、账号与设备、工具与同步三页不变，旧链接会自动打开新的页面 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 头像和账号信息合成一行 | 设置里上传的头像现在同步到面板左上角；资料页里原来分开的「头像」和「昵称、邮箱」合成一行 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 更新后弹窗的两个按钮 | 「以后不再打开」固定在弹窗左下角，「知道了」固定在右下角，更新内容长的时候在中间滚动 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| macOS 版的检查更新连本分支 | 之前 macOS 版自带的检查更新连的是上游，会把 2.1.1 报成最新版本；现在连本分支的发布。左下角的更新按钮点开时会重新问一次，不再只显示缓存里的旧版本号。2.2.0 及更早的 macOS 版需要手动下载一次安装包 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 关于页的功能对比更新 | 补上模型价格表、各版本更新内容、侧边栏管理、自定义头像几行；成就一行按实际情况改成「部分」 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 没有变化时同步更快 | 现在即使本地数据一点没变，一次同步也要花约 7 秒的处理器时间（已经量出来花在哪里）。这一项把它降下来 | 中 | 计划中 | — |
| 启动时的第一次同步不卡界面 | 启动时的第一次同步改到单独的进程里，界面请求不用再等它：实测启动全程没有一次请求超过 20 毫秒（之前最多约 0.6 秒） | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 技能列表不再卡住界面 | 约 950 个技能的列表原来每次都要同步扫描近 1 秒，期间本地服务不响应别的请求；现在结果留在内存里，有变化时才重新扫描 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| Windows 后台更新的第一次实战 | 用户从旧版更新到新版时，安装包在后台下好，点「重启以更新」才安装；持续跟进它在真实环境里暴露的问题 | 小 | 进行中 | [更新日志](CHANGELOG.md) |
| 桌面宠物的渲染线程出故障时不再退出 | 渲染出错后宠物自己恢复，程序和面板不受影响。现在遇到这种错误，整个程序会直接退出 | 中 | 计划中 | — |
| 自托管网页的安装提示和徽章 | 自部署实例网页的空状态提示安装本分支的程序，而不是官方的 npm 包；自建实例上的 README 徽章不再是 404 | 小 | 计划中 | [部署指南](server/README.md) |
| 在线版能自己找回密码 | 在线版配置邮件服务或第三方登录之一：忘记密码的用户可以自己重置，或者换一种方式登录，不用等维护者 | 小 | 计划中 | [部署指南](server/README.md) |

#### 等外部条件

| 项目 | 卡在哪里 | 相关 |
| --- | --- | --- |
| 同步到官方云 | 等官方云那边的做法明确之后再做 | [上游 #1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |
| 上游 PR 的 CodeQL 告警 | 「测试连接」被判为服务端请求伪造，要上游维护者在代码扫描页面手动确认 | [#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)、[#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)、[#1086](https://github.com/xiufengsun/TokenTracker/pull/1086) |
| 上游 PR 的评审 | [#1196](https://github.com/xiufengsun/TokenTracker/pull/1196)、[#1197](https://github.com/xiufengsun/TokenTracker/pull/1197) 等维护者再看；[#1081](https://github.com/xiufengsun/TokenTracker/pull/1081) 的 Windows 构建是红的（测试运行器的内部错误），还没有重跑 | — |

### 之后的想法

- Linux 版检查更新。macOS 版从 2.2.1 起连的是本分支的发布，Linux 版还不检查。
- 另外十二枚成就搬到本分支的后端。它们由服务端按排行榜数据算出来，现在只在官方云上有；要先在数据库上演练一遍，再升级在线版。
- 社区实例目录：把不同人运营的实例列出来，在设置里直接选（上游 #1119 的第 2 点）。

### 怎么参与

- 想做其中一项：在 issue 里说一声，或者直接提 PR，做法见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 觉得顺序不对，或者少了什么：在 issue 里说明理由，我们一起调整。
- 这份文件由维护者维护，进度以这里为准；它随安装包内置，「关于」页面的「路线图」读的就是它。

---

## English

This file says what comes next. Once a version is released, everything marked **Done, waiting for release** here moves to [CHANGELOG.md](CHANGELOG.md) and "Next version" starts over. There are three states: **Planned**, **In progress** and **Done, waiting for release**. What has shipped is in the changelog; how this file is maintained is in [CONTRIBUTING.md](CONTRIBUTING.md).

### Current version

2.2.0, released on 2026-12-09, on upstream v1.5.42. What is in it is in [CHANGELOG.md](CHANGELOG.md).

### Next version: 2.2.1

The follow-up to 2.2.0: making the desktop app answer faster, and smoothing the rough edges 2.2.0 left. Anything marked Done, waiting for release is already in the code and reaches installed apps when this version ships.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| A faster start | The time from launch to reading local data drops from about 18 seconds to about 5 (measured on the development machine): the check of the local runtime files on every launch now runs in parallel, and the modules a launch has no use for are no longer loaded for it; the Windows app also notices the local server is up sooner (about 2 seconds by the launch log). The first screen loads only the scripts it needs, and the other languages' text is downloaded when one of them is chosen | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The Limits page shows the last reading first | Opening Limits shows the previous reading at once while it is fetched again; the refresh icon turns while that runs, the new reading replaces the old one by itself, and the refresh button is there as before | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The WSL check is kept | Which WSL distros exist is kept on this computer and asked again once a day by default, on an interval you can change (every start, every 6 hours, daily, weekly, only on a click); a stopped distro is no longer woken for it | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Achievements follow the account | With cloud sync on, the three achievements worked out on the device (Project Hopper, Project Devotion, Night Owl) follow the account, so another device signed in to it shows them too. Only the results are uploaded, never the usage they were worked out from; a device with cloud sync off reads and uploads nothing. It takes the server on this version's bundle | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Profile in three pages | Profile in Settings splits into Account, Public profile and Cloud, and Cloud is no longer a section of its own in the sidebar; its Server, Account & devices and Tools & sync pages stay as they were, and old links open the new page | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The picture and the account on one row | The picture uploaded in Settings now shows at the top left of the panel; on the Profile page the separate avatar row and the name-and-email row become one | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The two buttons of the post-update sheet | "Don't show this again" sits still in the bottom left corner of the sheet and "Got it" in the bottom right, with long notes scrolling between them | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The macOS update check follows this fork | The macOS app's own check used to follow upstream and called 2.1.1 the latest version; it now follows this fork's releases. Opening the sheet from the sidebar button asks GitHub again instead of showing a version left over in the cache. The 2.2.0 and earlier macOS apps need one package downloaded by hand | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The feature comparison is brought up to date | Rows for the model prices table, every version's notes, sidebar management and the custom picture; the achievements row now says Partly where that is what there is | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| A sync with nothing changed is faster | Even when not a byte of local data changed, a sync takes about 7 seconds of processor time (measured, and the places it goes are known). This brings it down | M | Planned | — |
| The first sync at launch stops holding the page | That first sync now runs in a process of its own, so the page's requests no longer wait for it: measured over a whole launch, no request took more than 20 milliseconds (it was up to about 0.6 seconds) | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The skills list stops holding the page | The list of about 950 skills used to be scanned synchronously, for close to a second, on every request, with the local server answering nothing else meanwhile; the result is now kept in memory and scanned again only when something changed | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The first real run of background updates on Windows | When upgrading to newer releases, packages download in the background and install on "Restart to update"; track and fix any issues surfaced in real use | S | In progress | [Changelog](CHANGELOG.md) |
| The desktop pet survives a failed render thread | After a rendering error the pet recovers by itself, and the app and the dashboard carry on. Today an error of that kind quits the whole app | M | Planned | — |
| Install hints and badges on the self-hosted web | The empty state of a self-hosted instance's web page points at this fork's apps instead of the official npm package, and the README badge on a self-built instance is no longer a 404 | S | Planned | [Deployment guide](server/README.en.md) |
| Passwords can be recovered on the hosted instance without the maintainer | The hosted instance gets a mail service or a connected account provider: someone who forgot a password resets it alone, or signs in another way, without waiting for the maintainer | S | Planned | [Deployment guide](server/README.en.md) |

#### Waiting on something else

| Item | What it waits for | Related |
| --- | --- | --- |
| Sync to the official cloud | The official cloud's side of it to be clear | [Upstream #1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |
| CodeQL alerts on the upstream PRs | "Test the connection" is reported as a server-side request forgery; it takes a dismissal by the upstream maintainer on the code scanning page | [#1084](https://github.com/xiufengsun/TokenTracker/pull/1084), [#1085](https://github.com/xiufengsun/TokenTracker/pull/1085), [#1086](https://github.com/xiufengsun/TokenTracker/pull/1086) |
| Review of the upstream PRs | [#1196](https://github.com/xiufengsun/TokenTracker/pull/1196) and [#1197](https://github.com/xiufengsun/TokenTracker/pull/1197) wait for the maintainer; the Windows build on [#1081](https://github.com/xiufengsun/TokenTracker/pull/1081) is red (a test runner's internal error) and has not been re-run | — |

### Later

- Update checks on Linux. From 2.2.1 on the macOS app follows this fork's releases; the Linux app still does not check.
- The other twelve achievements, brought to this fork's backend. They are worked out server-side from leaderboard data and today exist only on the official cloud; it takes a rehearsal on the database first, then the hosted instance upgrade.
- A community instance registry: instances run by different people, listed and pickable in Settings (point 2 of upstream #1119).

### How to take part

- Want to do one of these: say so in an issue, or send a pull request; see [CONTRIBUTING.md](CONTRIBUTING.md) for how.
- Think the order is wrong, or something is missing: say why in an issue and we will adjust it together.
- The maintainer keeps this file and it is the record of progress; it ships inside the app, and the Roadmap page under About reads it.
