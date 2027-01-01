# 路线图 · Roadmap

[中文](#中文) · [English](#english)

## 中文

这份文件说清楚接下来要做什么。一个版本发布之后，这里「已完成，等发布」的内容移到 [CHANGELOG.md](CHANGELOG.md)，「下一个版本」重新开始。状态只有三种：**计划中**、**进行中**、**已完成，等发布**。已经发布了什么，看更新日志；怎么维护这份文件，看 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 现在的版本

当前版本为 2.2.12（2027-01-01），基于上游 v1.5.72。详见[更新日志](CHANGELOG.md)。

### 下一个版本：2.2.13

接下来会继续跟进 Windows 更新体验、同步性能和第三方账号登录。下表列出计划和进度，实际发布内容以更新日志为准。

| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |
| --- | --- | --- | --- | --- |
| 同步上游 v1.5.76 | 三种侧栏布局都能打开重置雷达，补齐 Pi 用量和 Kimi 月额度，保留社区版的外观和更新设置 | 中 | 已完成，等发布 | [上游版本](https://github.com/xiufengsun/TokenTracker/releases/tag/v1.5.76) |
| 按时间计算历史费用 | 新增 LongCat-2.5 和混元 Hy4.1 Flash 价格，Gemini Flash 跨年用量保留各自的单价 | 中 | 已完成，等发布 | [上游 #1400](https://github.com/xiufengsun/TokenTracker/pull/1400)、[上游 #1402](https://github.com/xiufengsun/TokenTracker/pull/1402) |
| 没有变化时同步更快 | 不同来源接力同步时，格式已经正确的用量记录直接沿用原来的键，少做拆分和拼接。旧数据仍走兼容处理 | 中 | 已完成，等发布 | [合成数据复测](desktop/scripts/acceptance/idle-sync-performance.cjs) |
| Windows 后台更新的第一次实战 | 用户从旧版更新到新版时，安装包在后台下好，点「重启以更新」才安装；持续跟进它在真实环境里暴露的问题 | 小 | 进行中 | [更新日志](CHANGELOG.md) |
| 桌面宠物的渲染线程出故障时不再退出 | 渲染出错后宠物自己恢复，程序和面板不受影响。现在遇到这种错误，整个程序会直接退出 | 中 | 计划中 | — |
| 在线版能自己找回密码 | 在线版配置邮件服务或第三方登录之一：忘记密码的用户可以自己重置，或者换一种方式登录，不用等维护者 | 小 | 计划中 | [部署指南](server/README.md) |
| 超大数据库分段读取 | 一个几个 GB 的本地数据库（例如用了几个月的 OpenCode）原来读到内存预算就停下，只让这一个来源报错，同步的其余部分照常完成；上游 v1.5.56 改成了边读边交出每一行，但还没有在几个 GB 的数据库上核对过。这一项先核对它确实读得完，读不完的话按保存的位置分段读完，OpenCode 的用量不再停在那里 | 中 | 计划中 | [上游 #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| 本分支自己加的内容的法语文案 | 上游 v1.5.44 带来了法语；2.2.5 起「功能对比」这一页和侧边栏样式有了法文，2.2.6 起主题页、网站的 `/themes` 页、重新排过的 `/features`、限额页的新看板、首页的日期范围和成就的分享图也有了（日文、韩文、德文是一起补的）；但本分支自己加的其它页面和文案（设置里的其它子页、更新内容等）还没有，这些地方显示英文 | 中 | 计划中 | — |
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

The current release is 2.2.12 (2027-01-01), based on upstream v1.5.72. See the [changelog](CHANGELOG.md).

### Next version: 2.2.13

Work continues on Windows updates, sync performance and sign-in with connected accounts. The table tracks plans and progress. See the changelog for what ships.

| Item | What you will see | Size | State | Related |
| --- | --- | --- | --- | --- |
| Sync upstream v1.5.76 | Reset Radar in all three sidebar layouts, more complete Pi usage and Kimi monthly limits, with community appearance and update settings preserved | Medium | Done, waiting for release | [Upstream release](https://github.com/xiufengsun/TokenTracker/releases/tag/v1.5.76) |
| Historical pricing | LongCat-2.5 and Hy4.1 Flash rates and dated Gemini Flash costs across the new year | Medium | Done, waiting for release | [Upstream #1400](https://github.com/xiufengsun/TokenTracker/pull/1400), [#1402](https://github.com/xiufengsun/TokenTracker/pull/1402) |
| A sync with nothing changed is faster | Successive providers reuse well-formed usage keys instead of splitting and rebuilding them. Older data still goes through migration | M | Done, waiting for release | [Synthetic benchmark](desktop/scripts/acceptance/idle-sync-performance.cjs) |
| The first real run of background updates on Windows | When upgrading to newer releases, packages download in the background and install on "Restart to update"; track and fix any issues surfaced in real use | S | In progress | [Changelog](CHANGELOG.md) |
| The desktop pet survives a failed render thread | After a rendering error the pet recovers by itself, and the app and the dashboard carry on. Today an error of that kind quits the whole app | M | Planned | — |
| Passwords can be recovered on the hosted instance without the maintainer | The hosted instance gets a mail service or a connected account provider: someone who forgot a password resets it alone, or signs in another way, without waiting for the maintainer | S | Planned | [Deployment guide](server/README.en.md) |
| A very large database is read in slices | A local database of a few GB (OpenCode after some months, for example) used to stop at a memory budget and fail as that one source, with the rest of the sync finishing as usual; upstream v1.5.56 now hands out each row as it is read, but that has not been checked on a database of a few GB. This first checks that it is read to the end, and where it is not has it read on in slices from the saved position, so OpenCode usage no longer stops there | M | Planned | [Upstream #1241](https://github.com/xiufengsun/TokenTracker/issues/1241) |
| French text for what the fork added | Upstream v1.5.44 brought French; from 2.2.5 on the comparison page and the sidebar layouts are in French, and from 2.2.6 on so are the Theme page, the site's `/themes` page, the arranged `/features`, the Limits page's new board, the Dashboard's date ranges and the share image (Japanese, Korean and German were added at the same time); but the other pages and text the fork added on its own (the other Settings sub-pages, the release notes and so on) have no French yet and show English there | M | Planned | — |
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
