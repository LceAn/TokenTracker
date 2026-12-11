# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

2.2.1，发布于 2026-12-10，基于上游 v1.5.44。这一版的内容在 [CHANGELOG.md](CHANGELOG.md)。

### 下一个版本：2.2.2

2.2.1 之后的跟进版：把这一版留到后面的几处补上。标「已完成，等发布」的项目已经在代码里，要等这一版发布后才会出现在装好的程序里。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 没有变化时同步更快 | 现在即使本地数据一点没变，一次同步也要花约 7 秒的处理器时间（已经量出来花在哪里）。这一项把它降下来 | 中 | 计划中 | — |
| Windows 后台更新的第一次实战 | 用户从旧版更新到新版时，安装包在后台下好，点「重启以更新」才安装；持续跟进它在真实环境里暴露的问题 | 小 | 进行中 | [更新日志](CHANGELOG.md) |
| 桌面宠物的渲染线程出故障时不再退出 | 渲染出错后宠物自己恢复，程序和面板不受影响。现在遇到这种错误，整个程序会直接退出 | 中 | 计划中 | — |
| 自托管网页的安装提示和徽章 | 空状态的提示已经改好，等发布：网页让新用户下载本分支的桌面程序，或把官方命令行指向这台服务器，不再让人去装官方的 npm 包。还剩一项：自建实例上的 README 徽章不再是 404 | 小 | 进行中 | [部署指南](server/README.md) |
| 在线版能自己找回密码 | 在线版配置邮件服务或第三方登录之一：忘记密码的用户可以自己重置，或者换一种方式登录，不用等维护者 | 小 | 计划中 | [部署指南](server/README.md) |
| 超大数据库分段读取 | 一个几个 GB 的本地数据库（例如用了几个月的 OpenCode）现在读到内存预算就停下，只让这一个来源报错，同步的其余部分照常完成；这一项让它按保存的位置分段读完，OpenCode 的用量不再停在那里 | 中 | 计划中 | [上游 #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| 多个 Codex 账号的管理界面 | 额度页已经能并列显示本机的其它 Codex 账号，但账号目录现在要写在配置文件的 `scanRoots.codex` 里；这一项在设置里列出、命名、移除账号，并且能单独刷新某一个 | 中 | 计划中 | [上游 #1163](https://github.com/xiufengsun/TokenTracker/issues/1163) |
| 本分支自己加的内容的法语文案 | 上游 v1.5.44 带来了法语，但本分支自己加的页面和文案（设置里的各个子页、更新内容等）还没有法语文案，这些地方显示英文 | 中 | 计划中 | — |
| 重复的设备记录可以合并 | 同一台电脑改过名，或者从别的服务器导入过历史时，「用量」页的设备卡片多了一个「合并」：先列出合并的结果，确认后才执行，总计不再把同一段用量算两遍 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 侧边栏的社区版样式 | 左上角是应用图标、「Token Tracker」和「社区版」标识，下面是 Star 和更新按钮，底部一行是账号和主题切换；在「设置 → 外观 → 侧边栏」里可以随时换回原作者的「官方原版」布局，立刻生效 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |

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

2.2.1, released on 2026-12-10, on upstream v1.5.44. What is in it is in [CHANGELOG.md](CHANGELOG.md).

### Next version: 2.2.2

The follow-up to 2.2.1: the pieces this version left for later. Anything marked Done, waiting for release is already in the code and reaches installed apps when this version ships.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| A sync with nothing changed is faster | Even when not a byte of local data changed, a sync takes about 7 seconds of processor time (measured, and the places it goes are known). This brings it down | M | Planned | — |
| The first real run of background updates on Windows | When upgrading to newer releases, packages download in the background and install on "Restart to update"; track and fix any issues surfaced in real use | S | In progress | [Changelog](CHANGELOG.md) |
| The desktop pet survives a failed render thread | After a rendering error the pet recovers by itself, and the app and the dashboard carry on. Today an error of that kind quits the whole app | M | Planned | — |
| Install hints and badges on the self-hosted web | The empty-state hint is done and waits for release: the web has new users download this fork's desktop app or point the official command line at this server, no longer the official npm package. One piece remains: the README badge on a self-built instance is no longer a 404 | S | In progress | [Deployment guide](server/README.en.md) |
| Passwords can be recovered on the hosted instance without the maintainer | The hosted instance gets a mail service or a connected account provider: someone who forgot a password resets it alone, or signs in another way, without waiting for the maintainer | S | Planned | [Deployment guide](server/README.en.md) |
| A very large database is read in slices | A local database of a few GB (OpenCode after some months, for example) now stops at a memory budget and fails as that one source, with the rest of the sync finishing as usual; this has it read on in slices from the saved position, so OpenCode usage no longer stops there | M | Planned | [Upstream #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| A settings page for several Codex accounts | The Limits page already shows this computer's other Codex accounts side by side, but the list of them is the `scanRoots.codex` entry of the config file; this lists, names and removes accounts in Settings, and refreshes one of them on its own | M | Planned | [Upstream #1163](https://github.com/xiufengsun/TokenTracker/issues/1163) |
| French text for what the fork added | Upstream v1.5.44 brought French, but the pages and text the fork added on its own (the Settings sub-pages, the release notes and so on) have no French yet and show English there | M | Planned | — |
| Duplicate device records can be merged | When one machine was renamed, or its history was imported from another server, the device card on the Usage page gains a merge action: it lists what the merge would do first and acts only on confirmation, and the account total no longer counts the same usage twice | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| The sidebar's community layout | The top left holds the app's icon, the name Token Tracker and the community edition mark, with the Star and update buttons under it; the bottom row holds the account and the theme switch. Under Settings → Appearance → Sidebar the original project's layout stays a choice away, and takes effect at once | M | Done, waiting for release | [Changelog](CHANGELOG.md) |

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
