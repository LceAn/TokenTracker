# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

2.1.1，还没有发布。上一个发布的版本是 [2.1.0](CHANGELOG.md)（2026-11-30，基于上游 v1.5.34）。

### 下一个版本：2.1.1

这一版把界面收拾一遍，并把「计划 → 更新内容 → 更新提示」连成一条线：用户在应用里就能看到接下来要做什么、这一版更新了什么，更新时先看说明再决定。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 界面整理 | 设置页分成「通用 / 账号 / 其他」，云服务归在账号下面；侧边栏的入口按用途重排，可以隐藏；打开排行榜不再弹登录框 | 中 | 已完成，等发布 | — |
| 「关于」多了对比和提交记录 | 「对比」把本地程序、社区云、官方云逐项比较；「提交记录」列出向上游提过的全部 PR 和它们的状态 | 中 | 已完成，等发布 | — |
| 更新弹窗的摘要 | 先按「新增 / 改进 / 修复」归纳这一版的变化，完整说明折叠在下面 | 小 | 已完成，等发布 | — |
| 路线图和更新日志 | 仓库里有 `ROADMAP.md` 和 `CHANGELOG.md`；发布说明由更新日志生成，不再写两遍 | 小 | 已完成，等发布 | [CHANGELOG.md](CHANGELOG.md) |
| 更新内容说明页 | 发现新版本先提示；点开列出从当前版本到新版本之间每一版的内容；升级后第一次启动时再展示一次这一版的变化 | 中 | 已完成，等发布 | — |
| Windows 的更新方式 | 安装包在后台下好，点「重启以更新」或下次启动时才安装，不再打断正在用的程序 | 中 | 已完成，等发布 | — |
| 应用里的路线图 | 「关于」里能看到下一版的计划，离线可看 | 小 | 已完成，等发布 | — |
| 安装向导 | 写明是社区版和它的来历；认出已经装着的版本（官方版或社区版）并说明会原地升级；程序在运行时先请它正常退出 | 中 | 已完成，等发布 | — |
| 在线版后端升级 | 在线版升到 2.1.0 的服务端（18 步、15 个函数），绑定官方云账号的卡片才能用 | 小 | 计划中 | [部署指南](server/README.md) |

#### 等外部条件

| 项目 | 卡在哪里 | 相关 |
| --- | --- | --- |
| 同步到官方云 | 等官方云那边的做法明确之后再做 | [上游 #1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |
| 上游 PR 的 CodeQL 告警 | 「测试连接」被判为服务端请求伪造，要上游维护者在代码扫描页面手动确认 | [#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)、[#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)、[#1086](https://github.com/xiufengsun/TokenTracker/pull/1086) |
| 上游 PR 的评审 | [#1196](https://github.com/xiufengsun/TokenTracker/pull/1196)、[#1197](https://github.com/xiufengsun/TokenTracker/pull/1197) 等维护者再看；[#1081](https://github.com/xiufengsun/TokenTracker/pull/1081) 的 Windows 构建是红的（测试运行器的内部错误），还没有重跑 | — |

### 之后的想法

- macOS 和 Linux 跟随本分支的更新渠道。现在 macOS 版的更新检查连的是上游，Linux 版不检查。
- 社区实例目录：把不同人运营的实例列出来，在设置里直接选（上游 #1119 的第 2 点）。
- 桌面宠物的渲染线程出故障时，程序会直接退出；上游同样存在。
- 自托管网页空状态里的安装提示还指向官方的 npm 包；自建实例上的 README 徽章是 404。

### 怎么参与

- 想做其中一项：在 issue 里说一声，或者直接提 PR，做法见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 觉得顺序不对，或者少了什么：在 issue 里说明理由，我们一起调整。
- 这份文件由维护者维护，进度以这里为准；它随安装包内置，「关于」页面的「路线图」读的就是它。

---

## English

This file says what comes next. Once a version is released, everything marked **Done, waiting for release** here moves to [CHANGELOG.md](CHANGELOG.md) and "Next version" starts over. There are three states: **Planned**, **In progress** and **Done, waiting for release**. What has shipped is in the changelog; how this file is maintained is in [CONTRIBUTING.md](CONTRIBUTING.md).

### Current version

2.1.1, not released yet. The last release was [2.1.0](CHANGELOG.md) (2026-11-30, on upstream v1.5.34).

### Next version: 2.1.1

This version tidies the interface and joins "what is planned → what changed → the update prompt" into one line: in the app you can see what comes next and what this version changed, and read the notes before you update.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| A tidier interface | Settings is grouped as General, Account and Other, with Cloud under Account; the sidebar's entries are ordered by what they are for and the sidebar can be hidden; opening the leaderboard no longer opens the sign-in window | M | Done, waiting for release | — |
| Compare and Pull requests under About | Compare sets the local apps, the community cloud and the official cloud side by side; Pull requests lists every PR proposed upstream with its state | M | Done, waiting for release | — |
| A summary in the update dialog | Each release is summed up as New, Improved and Fixed first, with the full notes folded below | S | Done, waiting for release | — |
| Roadmap and changelog | `ROADMAP.md` and `CHANGELOG.md` in the repository; release notes are generated from the changelog instead of being written twice | S | Done, waiting for release | [CHANGELOG.md](CHANGELOG.md) |
| The What's new page | A notice when a newer release exists; on click, the changes of every version between yours and the newest; after an update, the first launch shows this version's changes once more | M | Done, waiting for release | — |
| How Windows updates | The package is downloaded in the background and installed on "Restart to update" or at the next launch, never interrupting the app in use | M | Done, waiting for release | — |
| The roadmap in the app | The next version's plans under About, readable offline | S | Done, waiting for release | — |
| The setup wizard | Says it is the community edition and where it comes from; recognises the version that is installed (official or community) and says it upgrades in place; when the app is running, asks it to quit first | M | Done, waiting for release | — |
| Hosted instance backend | The hosted instance moves to the 2.1.0 server side (18 steps, 15 functions), so the official cloud account card works there | S | Planned | [Deployment guide](server/README.en.md) |

#### Waiting on something else

| Item | What it waits for | Related |
| --- | --- | --- |
| Sync to the official cloud | The official cloud's side of it to be clear | [Upstream #1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |
| CodeQL alerts on the upstream PRs | "Test the connection" is reported as a server-side request forgery; it takes a dismissal by the upstream maintainer on the code scanning page | [#1084](https://github.com/xiufengsun/TokenTracker/pull/1084), [#1085](https://github.com/xiufengsun/TokenTracker/pull/1085), [#1086](https://github.com/xiufengsun/TokenTracker/pull/1086) |
| Review of the upstream PRs | [#1196](https://github.com/xiufengsun/TokenTracker/pull/1196) and [#1197](https://github.com/xiufengsun/TokenTracker/pull/1197) wait for the maintainer; the Windows build on [#1081](https://github.com/xiufengsun/TokenTracker/pull/1081) is red (a test runner's internal error) and has not been re-run | — |

### Later

- An update channel of the fork's own on macOS and Linux. Today the macOS app's update check follows upstream, and the Linux app does not check.
- A community instance registry: instances run by different people, listed and pickable in Settings (point 2 of upstream #1119).
- When the desktop pet's render thread fails, the app quits; it is the same upstream.
- The self-hosted web page's empty state still points at the official npm package, and the README badge answers 404 on a self-built instance.

### How to take part

- Want to do one of these: say so in an issue, or send a pull request; see [CONTRIBUTING.md](CONTRIBUTING.md) for how.
- Think the order is wrong, or something is missing: say why in an issue and we will adjust it together.
- The maintainer keeps this file and it is the record of progress; it ships inside the app, and the Roadmap page under About reads it.
