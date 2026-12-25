# TokenTracker · 社区版

[![Release](https://img.shields.io/github/v/release/LceAn/TokenTracker?style=flat-square)](https://github.com/LceAn/TokenTracker/releases)[![License](https://img.shields.io/badge/license-MIT-green.svg?style=flat-square)](LICENSE)[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-8a7aff?style=flat-square)](#下载)[![Upstream](https://img.shields.io/badge/upstream-xiufengsun%2FTokenTracker-181717?style=flat-square)](https://github.com/xiufengsun/TokenTracker)

**简体中文** · [English](README.en.md)

Token Tracker 是一个本地优先的 AI 用量统计工具：它读取 Claude Code、Codex、Cursor、Gemini CLI 这些 AI 编程工具留在你电脑上的记录，统计用了多少 token、花了多少钱，在一个仪表盘里看趋势和成本。本仓库是它的社区分支，在原版之上多了三样东西：**一个可以自己选的云端**、**一套能整个换掉的外观**、**一个跟着账号走的排行榜与成就**。

> **这是社区版（Community Edition），不是原项目的官方仓库。** 本仓库是 [xiufengsun/TokenTracker](https://github.com/xiufengsun/TokenTracker)（作者 [@xiufengsun](https://github.com/xiufengsun)）的社区维护分支，由 [@LceAn](https://github.com/LceAn) 维护，遵循 MIT 协议。它有自己编号的版本、自己构建的安装包、自己部署的云端实例，全部免费，没有订阅和内购。原项目、官方云和官方 npm 包都由原作者运营，和这里的东西互不相干。下面说的「本分支」和「社区版」是同一件事。

Token Tracker 的全部基础能力都来自原作者。**完整的功能介绍、截图和使用说明请看上游仓库**：[中文](https://github.com/xiufengsun/TokenTracker/blob/main/README.zh-CN.md) · [English](https://github.com/xiufengsun/TokenTracker) · [日本語](https://github.com/xiufengsun/TokenTracker/blob/main/README.ja.md) · [한국어](https://github.com/xiufengsun/TokenTracker/blob/main/README.ko.md) · [Deutsch](https://github.com/xiufengsun/TokenTracker/blob/main/README.de.md)。这里只写两件事：这个工具怎么用，以及本分支多了什么。

![社区版的仪表盘，浅色：左边是侧栏，左上角标着「社区版」；右边是用量统计，包括 token 总数、花费、热力图和各模型的占比](docs/readme/zh/dashboard-light.png)

*仪表盘。图中的数字是演示数据。*

## 三步上手

1. **下载安装。** 到 [Releases](https://github.com/LceAn/TokenTracker/releases) 下载对应平台的安装包，见[下载](#下载)。
2. **照常使用你手里的 AI 编程工具。** 用量记录本来就留在你的电脑上，Token Tracker 只是读这些记录：token 数量、时间、模型名。它不读对话内容。
3. **点开仪表盘。** 托盘（Windows、Linux）或菜单栏（macOS）里的图标就是入口。

到这里已经能用了：不需要账号，数据不出本机。想在几台设备之间同步、上排行榜，再走第四步——在「设置 → 云服务」里选一台服务器（本分支的在线版已经预置），登录并打开云同步。

## 三种用法，怎么选

同一个程序、同一个仪表盘，连不连云、连哪朵云，由你定：

|  | 只在本地用 | 社区云 | 官方云 |
| --- | --- | --- | --- |
| 账号 | 不需要 | 需要，免费 | 需要 |
| 几台设备之间同步 | 没有 | 有 | 有 |
| 排行榜与公开主页 | 没有（成就只在本机） | 实例自己的 | 官方的 |
| 费用 | 免费 | 免费，没有订阅和内购 | 免费还是收费，由原项目决定 |
| 服务器 | 你的电脑 | 本分支的在线版，或者你自己部署的 | 原作者运营 |
| 适合谁 | 一台电脑，数据一步也不离开它 | 想要排行榜和同步，又不想自己运维 | 想用原项目自己的云 |

三种用法之间随时可以换。逐项的对比表在[功能对比](https://token.lcean.com/features)。

## 本分支多了什么

官方云服务推出付费订阅之后，想用云同步但不付费的用户会被引向「自己部署」；但客户端只认官方云，想换后端只能靠环境变量，设置里没有入口。本分支就是为了补上这条路（缘由见上游 issue [#1119](https://github.com/xiufengsun/TokenTracker/issues/1119)），后来又不止这一条。下面按类说；每一版具体改了什么，见[更新日志](CHANGELOG.md)。

### 云端：连哪台服务器，由你选

- **在设置里切换云端后端。** 「设置 → 云服务」的下拉列表列出每台服务器的名称和域名：官方云、本分支的在线版（`token.lcean.com`），或者自部署（填地址和 anon key），随时可以换回去。新安装默认连在线版。
- **保存前测试连接，并显示服务器状态。** 保存时由页面自己向填的地址发一个请求，有回应就算连得上；打开设置时显示「已连接」或「服务器不可达」，地址没写协议时自动补上 `https://`。
- **有引导的切换。** 切换服务器会退出登录，所以先说明。已登录时可以直接在新服务器上创建账号（昵称和邮箱已经填好），或者选「我已有账号」；切换完成后还没登录的话，登录窗口直接弹出来。
- **账号与公开主页分开放。** 设置里的「账号」页是登录的入口：一页是当前账号（含自定义头像）和官方云账号，一页是公开主页——「在排行榜上显示我」、匿名上榜、`/u/<用户 ID>` 的主页链接都在这里。「云服务」单独列在左侧，下面是「服务器」「账号与设备」「工具与同步」三页。
- **绑定官方云账号。** 连着自部署实例时，可以在账号页绑定官方云账号：密码只发给官方的登录接口，实例只保存官方的用户 ID。目前只记录关联，「同步到官方云」还没有推出。
- **把历史用量带过来。** 两条路，服务器都不用升级。一是**从官方云导入**：在桌面程序的「设置 → 账号」里登录一次官方云，勾选要带过来的设备，那边保存的用量按天传到这台服务器。二是**从文件导入**：选一个桌面程序用「导出本机用量」保存的文件，官方程序的或本程序的都行，不经过官方云，网页上也能用。已经在服务器上的设备默认不选；再导入一次，只补之后的日子。
- **合并重复的设备记录。** 同一台电脑改过名，或者导入过历史时，「用量」页的设备卡片多了一个「合并」：先列出合并的结果，确认后才执行，总计不会把同一段用量算两遍。这需要服务器用的是 2.2.2 以后的安装包。
- **自己部署一套云端。** 照[部署指南](server/README.md)在一台装了 Docker 的 Linux 服务器上从零部署：InsForge 平台、本仓库的应用部分（22 个后端函数），和一份可选的网页仪表盘；两个域名，大约半小时。部署出来的实例是你自己的——账号、数据、排行榜、公开主页和成就都在里面，谁可以注册也由你定。

### 外观

- **主题：整个界面跟着换。** 「设置 → 外观 → 主题」自带六款主题——森林绿（默认）、海盐蓝、琥珀、紫罗兰、樱花、石墨（高对比）。强调色、灰色的色调、液态玻璃的强度、透明度、模糊、圆角、密度和背景氛围都能调。一个主题就是一份 JSON，能导出、导入。有三款主题要靠成就解锁。
- **全界面的液态玻璃。** 按钮和开关之外，卡片、面板和弹窗也是液态玻璃，可以关；Windows 和 macOS 程序窗口的透明度跟着主题走。
- **浅色与深色。** 侧栏底部有昼夜切换，也可以跟随系统。网站也一样：首页和「功能对比」「主题」「关于」每页的页头上都有一枚切换按钮，首页在浅色下是白天的样子。
- **侧边栏随心排。** 在「设置 → 外观 → 侧边栏」里可以隐藏单个页面、跨分组拖动排序、恢复默认。三套布局随时切换、立刻生效：「社区版 V2」（默认）、「社区版 V1」和「官方原版」。
- **设置分成一页一页的。** 「通用 / 账号 / 其他」三组；外观、用量与限额、云服务和关于各带子页。
- **网站上有主题页。** [token.lcean.com/themes](https://token.lcean.com/themes) 列出自带的主题，点「复制主题代码」，到设置里粘贴就能换上。

| 主题 | 换成深色 |
| --- | --- |
| ![「设置 → 外观 → 主题」：六款主题各有一张卡片和预览，下面是强调色、灰色的色调和液态玻璃的选项](docs/readme/zh/theme.png) | ![同一个仪表盘，深色](docs/readme/zh/dashboard-dark.png) |

### 统计

- **日期范围。** 日、周、月、年（最近 12 个月）、总计（从第一条记录起）和自定义。自定义里有今天、最近 7 天、本月、今年这些快捷项，也能填到几点几分。跨度超过 92 天自动按周看，超过两年按月。
- **分析表。** 「用量」页的数据明细里有一张「分析」表，按工具、按模型列出用量，带缓存命中率和估算速度，可以查看 CSV。
- **模型价格。** 「设置 → 模型价格」是 2,200 多个模型的参考价格表，能搜索。表里没有的模型，可以按另一个模型的价格算、自己填四个单价，或者设一个倍率，只在本机生效。同一个模型在不同工具里的叫法不一样时（带厂商前缀、带日期后缀、换了名字），可以在下面把它们合并成一行：仪表盘只显示一行，点一下展开，看每一种写法各自的用量和来源。
- **额度页。** 连上的服务商是一张张卡片，没连接的默认不显示。布局在页面上选：网格、紧凑、按紧急程度排，卡片能直接拖动排序。本机的 Codex、Qoder、Qoder CN 账号目录也能添加进来，各起名字、单独刷新。
- **会话页。** 按模型的表带着每个模型的速度。

### 社区：排行榜、公开主页与成就

- **实例自己的排行榜。** 在线版和每个自部署实例各有一个排行榜，和官方的互不相干，按实例里实际在用的工具分列。「工具榜」点一个工具，就按它的用量给开发者排名，表格的列可以自选。
- **公开主页。** `/u/<用户 ID>`：横幅上是头像、名字和名次，下面是四个数字和五张卡片。可以不上榜，也可以匿名上榜。
- **分享卡片和分享图。** 「分享」弹窗有三张卡片：战绩、星际，和霓虹（本分支的年度报告），卡片上的月份跟着界面语言走。成就墙能生成一张分享图。
- **成就。** 十六枚徽章：十二枚按上传的用量算，在线版和自部署实例都自己算；四枚在每台设备上用本机用量算，跟着账号走。新拿到或升级时有提示，首页和成就页写着「下一个目标」。一枚徽章可以设为称号，另挑几枚放进主页的「展示柜」。个人主页上还有能放进 README 的徽章和卡片。

![成就页：顶部是「下一个目标」和「生成分享图」，下面是几排徽章，各自标着名称和等级](docs/readme/zh/achievements.png)

### 更新与关于

- **更新随你定。** 可以关掉更新检查、设检查频率、选稳定版或尝鲜版、选 GitHub 或 Gitee 镜像。Windows 版还能选跟随谁的发布，见[更新](#更新)；同一页上还有「更新后打开仪表盘」的开关，装完更新后自动把仪表盘带到最前面。
- **更新内容一目了然。** 有新版本时，侧栏出现一颗绿色的更新圆钮。点开的弹窗按「新增 / 改进 / 修复」归纳这一版的变化，完整说明折叠在下面，按界面语言显示。每一版的更新说明都在「设置 → 关于 → 更新」里，有没有新版本都能看。
- **「关于」有五页。** 项目介绍和版本（关于）、更新渠道和各版说明（更新）、本分支和原版的逐项对比（功能对比）、本分支向上游提过的每一个 PR 和它的状态（提交记录）、接下来打算做什么（路线图）。

### 网站

**[token.lcean.com](https://token.lcean.com) 不只是一个在线实例，也是这个产品的网站。** 首页的页头和页脚通向其余各页：

- [功能对比](https://token.lcean.com/features)：社区版多了什么，三种用法逐项比较。介绍给别人时发这个链接就行。
- [主题](https://token.lcean.com/themes)：自带的主题，复制代码就能用。
- [关于](https://token.lcean.com/about)：这一版更新了什么，和原版差在哪里。

## 在线版

本分支自己部署了一个实例，可以直接用：**[token.lcean.com](https://token.lcean.com)**。它就是按[部署指南](server/README.md)里的方法部署的——InsForge 平台、本仓库的应用部分和一份网页仪表盘——只是由本分支来运维。

- **在浏览器里用。** 打开上面的地址，注册并登录。网页里看到的是同步到这个实例的用量，所以要先在命令行或桌面程序里用同一个账号登录。
- **让桌面程序连到它。** 在「设置 → 云服务」的下拉列表里选「本分支在线版」，地址和 anon key 已经预置。保存会退出当前登录；在新的服务器上重新登录，或者在切换时的引导里直接创建账号。命令行没有这个选项，用环境变量：`TOKENTRACKER_INSFORGE_BASE_URL=https://token-api.lcean.com`，`TOKENTRACKER_INSFORGE_ANON_KEY=anon_79c2466a4c5e1056782103762bd223554bf33be1`。这个 anon key 是实例的公开访问凭据，本来就包含在公开的网页里，不是秘密。
- **数据在哪里。** 用量记录仍然只在你自己的电脑上解析。登录之后同步到实例的只有用量数据（token 数、时间、模型、费用），不含对话内容。

实例由维护者个人运营，地址和是否开放注册都可能调整。想自己部署一份，照着[部署指南](server/README.md)从头走一遍即可；那套步骤已经从一套空环境从头验证过，客户端的填法相同。

## 下载

| 平台 | 怎么获取 |
| --- | --- |
| Windows | [Releases](https://github.com/LceAn/TokenTracker/releases) 里的 `TokenTracker-Setup.exe`，不需要管理员权限。 |
| macOS | 同一个 Release 里的 `TokenTrackerBar.dmg`，Apple 芯片和 Intel 通用，拖进「应用程序」。 |
| Linux | 同一个 Release 里的 `TokenTracker-linux-x86_64.AppImage`（`chmod +x` 后直接运行）、`.deb`（Debian / Ubuntu）或 `.rpm`（Fedora / RHEL）。 |

macOS 版是临时签名的，和官方版一样：第一次打开会被系统拦下，到「系统设置 → 隐私与安全性」里点「仍要打开」即可。

通过 npm、Homebrew 安装的是官方版本，不包含本分支的改动。

### 更新

| 平台 | 有新版本时 |
| --- | --- |
| Windows | 内置更新，跟随下面选的更新渠道。要不要自动更新、多久检查一次，在「设置 → 关于 → 更新」里。 |
| macOS | 内置的更新检查连的是本分支的发布（2.2.1 起）：点「在应用内更新」，程序自己下载并安装本分支的 DMG。 |
| Linux | 不检查更新，到 [Releases](https://github.com/LceAn/TokenTracker/releases) 下载新的安装包。 |

三个平台的仪表盘都会提示本分支的新版本：侧栏出现那颗绿色的更新圆钮，点开是更新弹窗。

**Windows 的更新渠道**在「设置 → 关于 → 更新 → 更新渠道」里：

- **社区分支**（默认）：跟随本分支的发布。
- **官方版本**：跟随上游的发布。下一次更新会把本分支替换成官方版本，上面说的功能会被移除；安装前一定会让你确认，不会在后台自己换掉。换过去之后，官方客户端里没有这个选项，想换回来要重新运行本分支的安装包。
- **自定义…**：跟随你指定的 GitHub 仓库的发布。只有对方的版本号更高时才提示；下载地址必须在该仓库的 Releases 下，并且带 `SHA256SUMS` 校验文件。和另外两个选项一样，它从不自动安装。

macOS 的 2.2.0 及更早版本连的还是上游的发布，「检查更新」会把它误报成最新版本：先到 [Releases](https://github.com/LceAn/TokenTracker/releases) 手动下载一次 DMG，之后就能在应用内更新。

## 提给上游的改动

本分支的改动保持着能提回上游的形态。已经提交过这些：

| 改动 | 上游 PR | 状态 |
| --- | --- | --- |
| 切换云端后端、保存前测试连接、切换前确认、服务器状态 | [#1082](https://github.com/xiufengsun/TokenTracker/pull/1082)、[#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)、[#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)、[#1086](https://github.com/xiufengsun/TokenTracker/pull/1086) | 2026-12-13 已合并，在上游 v1.5.56 里 |
| T3 Code 自己的 `T3CODE_HOME` | [#1195](https://github.com/xiufengsun/TokenTracker/pull/1195) | 2026-11-30 已合并 |
| 「关于」页面 | [#1081](https://github.com/xiufengsun/TokenTracker/pull/1081) | 已关闭，未合并 |
| Cursor 的用量导出读不了时给出提示 | [#1196](https://github.com/xiufengsun/TokenTracker/pull/1196) | 已关闭，未合并 |
| Pi 会话按后端计费 | [#1197](https://github.com/xiufengsun/TokenTracker/pull/1197) | 已关闭，未合并 |
| 云服务卡片标题的字号 | [#1079](https://github.com/xiufengsun/TokenTracker/pull/1079) | 已关闭，未合并 |

是否已合并，以「设置 → 关于 → 提交记录」页或上游的 PR 页面为准。

## 仓库结构

```
desktop/   桌面程序：本地采集、本地服务、界面，以及 Windows / macOS / Linux 的宿主程序
server/    服务端：可以自己部署的云端（安装器、数据库结构、Cloudflare Worker），指南在 server/README.md
docs/      本分支 README 用的截图
```

## 怎么维护

- **以上游为基线。** `main` 分支 = 上游 `main` + 本分支的改动。每周同步一次上游，每次同步是一条合并提交，标题形如 `chore(fork): sync upstream vX.Y.Z`，看提交记录就知道包含到上游的哪个版本。
- **版本号是自己的。** 从 `2.0.0` 起自己编号，和上游的版本号没有对应关系；每一版的标题里都写明基于上游哪个版本，见[更新日志](CHANGELOG.md)。
- **改动保持能提回上游的形态。** 上游合并了对应的 PR 之后，下一次同步时它就成为上游代码的一部分，本分支不再单独维护。

具体步骤见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 更多文档

| 想知道什么 | 看哪里 |
| --- | --- |
| 每一版改了什么 | [CHANGELOG.md](CHANGELOG.md) |
| 接下来做什么 | [ROADMAP.md](ROADMAP.md) |
| 怎样部署自己的云端 | [server/README.md](server/README.md) |
| 怎样开发、同步上游、发布 | [CONTRIBUTING.md](CONTRIBUTING.md) |

## 反馈

使用问题、部署问题和改进建议，欢迎在本仓库提 [Issue](https://github.com/LceAn/TokenTracker/issues)。请不要在 issue 里贴 token、密钥或 anon key；在线版公开的那个 anon key 除外，它本来就是公开的。

本分支为什么存在、现在能做什么，见仓库 Issues 里的置顶公告；接下来做什么，以 [ROADMAP.md](ROADMAP.md) 为准。

## 许可

MIT License。上游的版权声明完整保留在 [LICENSE](LICENSE)，本分支新增的内容同样以 MIT 协议发布。第三方依赖的许可声明在 [desktop/THIRD_PARTY_NOTICES.md](desktop/THIRD_PARTY_NOTICES.md)。

感谢原作者 @xiufengsun 和所有上游贡献者，本分支的一切都建立在他们的工作之上。
