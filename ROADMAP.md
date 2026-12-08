# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

2.1.2，发布于 2026-12-07，基于上游 v1.5.42。这一版的内容在 [CHANGELOG.md](CHANGELOG.md)。

### 下一个版本：2.2.0

重整设置页分组与子页、支持管理侧边栏入口、把服务器选择改成下拉列表，并把排行榜与公开主页带进自托管安装包和本分支在线版；同时继续跟进 2.1.1 和 2.1.2 遗留的事项。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 设置页重整与子页 | 外观、用量与限额、云服务和关于拆出子页；更新渠道与版本说明归进「关于 → 更新」，撒花提醒合并到「外观 → 提醒与动效」，本机重扫改名「立即刷新用量」放进「数据」 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 侧边栏显示隐藏与拖动排序 | 在「设置 → 外观 → 侧边栏」里可以隐藏或显示除设置外的页面、跨分组拖动或用箭头调整顺序，并一键恢复默认；侧边栏、抽屉和命令面板即时同步 | 中 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 服务器下拉列表与「立即同步到云端」 | 云服务服务器选择改为带域名的下拉列表；打开云同步后可随时点击「立即同步到云端」手动上传 | 小 | 已完成，等发布 | [更新日志](CHANGELOG.md) |
| 自托管包的排行榜与公开主页 | 自部署实例自带排行榜和 `/u/<用户 ID>` 公开主页（18 个函数），默认上榜，可在「设置 → 资料」关闭显示或切匿名；已在本地 InsForge 完成升级与从零安装两遍演练 | 大 | 已完成，等发布 | [部署指南](server/README.md) |
| 在线版升级到完整排行榜与公开主页 | 在本分支在线版执行与自托管包同一套升级步骤，替换手写的列表函数，使在线版点人可以打开公开主页和开关显示 | 小 | 进行中 | [部署指南](server/README.md) |
| Windows 后台更新的第一次实战 | 2.1.1 的用户更新到 2.1.2 时，安装包在后台下好，点「重启以更新」才安装；这是它的第一次真实检验，它暴露的问题在这一版先修 | 小 | 进行中 | [更新日志](CHANGELOG.md) |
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

- macOS 和 Linux 跟随本分支的更新渠道。现在 macOS 版的更新检查连的是上游，Linux 版不检查。
- 社区实例目录：把不同人运营的实例列出来，在设置里直接选（上游 #1119 的第 2 点）。

### 怎么参与

- 想做其中一项：在 issue 里说一声，或者直接提 PR，做法见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 觉得顺序不对，或者少了什么：在 issue 里说明理由，我们一起调整。
- 这份文件由维护者维护，进度以这里为准；它随安装包内置，「关于」页面的「路线图」读的就是它。

---

## English

This file says what comes next. Once a version is released, everything marked **Done, waiting for release** here moves to [CHANGELOG.md](CHANGELOG.md) and "Next version" starts over. There are three states: **Planned**, **In progress** and **Done, waiting for release**. What has shipped is in the changelog; how this file is maintained is in [CONTRIBUTING.md](CONTRIBUTING.md).

### Current version

2.1.2, released on 2026-12-07, on upstream v1.5.42. What is in it is in [CHANGELOG.md](CHANGELOG.md).

### Next version: 2.2.0

Reorganise Settings with sub-pages, let users hide and reorder sidebar pages, turn the server picker into a dropdown, and bring the leaderboard and public profile pages into the self-host bundle and this fork's hosted instance — alongside the items carried over from 2.1.1 and 2.1.2.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| Reorganised Settings with sub-pages | Appearance, Usage & Limits, Cloud, and About gain sub-pages; update settings and release notes sit under About → Updates, limit-reset alerts merge under Appearance → Alerts & effects, and local rescanning moves to Data as "Refresh usage now" | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Hide and reorder sidebar pages | Settings → Appearance → Sidebar lets you hide or show every page except Settings, drag items across groups or move them with arrows, and reset to defaults; the sidebar, drawer, and command palette update immediately | M | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Server dropdown and manual cloud sync | The server picker lists each server's name and domain in a dropdown; Tools & sync adds a "Sync now" button when cloud sync is on | S | Done, waiting for release | [Changelog](CHANGELOG.md) |
| Self-hosted leaderboard and public profile pages | Self-hosted deployments get their own leaderboard and `/u/<user id>` profile pages (18 functions), public by default with opt-out and anonymous toggles under Settings → Profile; rehearsed both as an upgrade from 2.1.2 and as a fresh install on local InsForge | L | Done, waiting for release | [Deployment guide](server/README.en.md) |
| Upgrade the hosted instance to the full 18-function leaderboard | Run the same self-host upgrade on this fork's hosted instance to replace the hand-written list function, so clicking a user opens their profile page and visibility controls work | S | In progress | [Deployment guide](server/README.en.md) |
| The first real run of background updates on Windows | When 2.1.1 users update to 2.1.2, the package is downloaded in the background and installed only on "Restart to update"; that update is the path's first real test, and whatever it turns up is fixed first in this version | S | In progress | [Changelog](CHANGELOG.md) |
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

- An update channel of the fork's own on macOS and Linux. Today the macOS app's update check follows upstream, and the Linux app does not check.
- A community instance registry: instances run by different people, listed and pickable in Settings (point 2 of upstream #1119).

### How to take part

- Want to do one of these: say so in an issue, or send a pull request; see [CONTRIBUTING.md](CONTRIBUTING.md) for how.
- Think the order is wrong, or something is missing: say why in an issue and we will adjust it together.
- The maintainer keeps this file and it is the record of progress; it ships inside the app, and the Roadmap page under About reads it.
