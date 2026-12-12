# TokenTracker · 社区分支

**简体中文** · [English](README.en.md)

本仓库是 [xiufengsun/TokenTracker](https://github.com/xiufengsun/TokenTracker)（作者 [@xiufengsun](https://github.com/xiufengsun)）的社区维护分支，由 [@LceAn](https://github.com/LceAn) 维护，遵循 MIT 协议。

> **这是社区版（Community Edition），不是原项目的官方仓库。** 它有自己编号的版本、自己构建的安装包、自己部署的云端实例，全部免费，没有订阅和内购。原项目、官方云和官方 npm 包都由原作者运营，和这里的东西互不相干。下面说的「本分支」和「社区版」是同一件事。

Token Tracker 的全部基础能力都来自原作者。**完整的功能介绍、截图和使用说明请看上游仓库**：[中文](https://github.com/xiufengsun/TokenTracker/blob/main/README.zh-CN.md) · [English](https://github.com/xiufengsun/TokenTracker) · [日本語](https://github.com/xiufengsun/TokenTracker/blob/main/README.ja.md) · [한국어](https://github.com/xiufengsun/TokenTracker/blob/main/README.ko.md) · [Deutsch](https://github.com/xiufengsun/TokenTracker/blob/main/README.de.md)。这里只写两件事：这个工具是什么，以及本分支多了什么。

## 这个工具是什么

Token Tracker 是一个本地优先的 AI 用量统计工具。它读取你电脑上各个 AI 编程工具（Claude Code、Codex、Cursor、Gemini CLI 等）留下的记录，统计用了多少 token、花了多少钱，并在一个仪表盘里展示趋势和成本。

- **本地运行。** 解析和统计都在你自己的电脑上完成，不需要云账号和 API Key。
- **只读用量。** 只记录 token 数量、时间和模型名，不读取对话内容。
- **多种形态。** 命令行工具（npm 包）、网页仪表盘，以及 Windows、macOS、Linux 的桌面程序。

## 本分支多了什么

官方云服务推出付费订阅之后，想用云同步但不付费的用户会被引向“自己部署”；但客户端一直只认官方云，想换后端只能靠环境变量，设置里没有入口。本分支就是为了补上这条路，缘由见上游 issue [#1119](https://github.com/xiufengsun/TokenTracker/issues/1119)。

| 新增 | 说明 |
| --- | --- |
| **在设置里切换云端后端** | 「设置 → 账号 → 云服务 → 服务器」的下拉列表列出每台服务器的名称和域名：官方云、本分支在线版（`token.lcean.com`），或自部署（填地址和 anon key）；随时可以换回去。新安装默认连在线版。 |
| **保存前测试连接** | 由本地服务探测目标地址是否可达，并区分证书错误和地址错误。 |
| **有引导的切换** | 切换服务器会退出登录，所以先说明；已登录时可以直接在新服务器上创建账号（昵称和邮箱已填好），或选择「我已有账号」。切换后账号页会提示重新登录。 |
| **显示当前服务器状态** | 打开设置时自动检查，显示「已连接」或「服务器不可达」；地址没写协议时自动补上 `https://`。 |
| **账号页面与公开主页** | 「设置 → 账号 → 资料」是账号自己的地方，分成「账号」「公开主页」「云服务」三页：「账号」是当前账号（含自定义头像上传与裁剪）和官方云账号；「公开主页」可开关「在排行榜上显示我」、切换匿名上榜、打开或复制 `/u/<用户 ID>` 公开主页链接。「云服务」是其中的一页（2.2.1 起不再单独列在左侧），下面再分服务器、账号与设备、工具与同步三页，打开云同步后可随时点击「立即同步到云端」。 |
| **界面整理、模型价格与侧边栏管理** | 设置页分成「通用 / 账号 / 其他」三组，外观、用量与限额、云服务和关于均带子页；「设置 → 模型价格」是 2,200+ 个模型的参考价格表（支持搜索），2.2.1 起还能给自己的模型定价：指定按另一个模型的价格算、自己填四个单价，或设一个倍率，只在本机生效；原「立即同步」改名「立即刷新用量」归入「数据」，额度重置提醒与撒花合并到「外观 → 提醒与动效」。在「设置 → 外观 → 侧边栏」里可以隐藏侧边栏，也可以隐藏/显示单个页面、跨分组拖动排序或恢复默认，侧边栏、抽屉和命令面板即时同步。打开排行榜不再自动弹出登录窗口。侧边栏左上角是应用的品牌（图标、「Token Tracker」和一枚「社区版」标识），下面是 Star 和更新两个按钮；底部一行是账号和主题切换。喜欢原作者布局的，可以在同一页的「侧边栏样式」里切回「官方原版」，立刻生效。 |
| **按时段看用量、几个 Codex 账号的额度** | 2.2.1 起，「用量」页的自定义日期范围可以再填开始时间和结束时间（精确到半小时）；「会话」页多了一张按模型的表，带每个模型的速度（token/秒）；「额度」页的 Codex 卡片并列显示本机其它 Codex 账号的额度（账号目录在配置文件的 `scanRoots.codex` 里）。 |
| **合并重复的设备记录** | 2.2.2 起，同一台电脑改过名，或者从别的服务器导入过历史时，「用量」页的设备卡片多了一个「合并」：先列出合并的结果，确认后才执行，总计不再把同一段用量算两遍。需要服务器升级到 2.2.2 的安装包，本分支的在线版已经升级。 |
| **绑定官方云账号** | 连着自部署实例时，可以在账号页绑定官方云账号：密码只发给官方的登录接口，实例只保存官方的用户 ID。目前只记录关联；「同步到官方云」还没有推出。 |
| **更新渠道与偏好** | 支持开关更新检查、配置检查频率、选择稳定版 / 尝鲜版通道以及 GitHub / Gitee 镜像源；Windows 版还可在「设置 → 关于 → 更新」里切换跟随本分支、官方版本或自定义 GitHub 仓库，见下文。 |
| **更新内容弹窗** | 有新版本时，侧边栏左上角品牌下方出现带版本号的「更新」按钮，和 Star 按钮并排（「官方原版」样式里在侧边栏底部）。它打开的弹窗先按「新增 / 改进 / 修复」归纳这一版的变化，完整说明折叠在下面，按界面语言显示中文或英文那一半。更新渠道、自动更新和各版本的更新说明都在「设置 → 关于 → 更新」里，有没有新版本都能看。 |
| **「关于」页面** | 「设置 → 其他 → 关于」有五页。「关于」：项目介绍、版本、许可证和贡献者；「更新」：更新渠道、自动更新和各版本的更新说明；「功能对比」：把本地程序、社区云和官方云逐项并排比较；「提交记录」：本分支向上游提过的每一个 PR 和它的状态，从 GitHub 读取，读不到时用程序内置的清单；「路线图」：接下来打算做什么。 |
| **自托管排行榜与部署指南** | 新增 [`server/README.md`](server/README.md)：怎样部署自己的云端（2.2.2 的安装包含 20 个函数、实例独立的排行榜与公开主页、跟着账号走的成就，以及设备记录的合并；在线版按同一套方法部署），以及客户端怎样连上去。 |
| **在线实例** | 本分支自己部署了一个实例：[token.lcean.com](https://token.lcean.com)。不想自己搭服务器的可以直接用，见下文「在线版」。 |

切换云端后端、测试连接、切换前确认和服务器状态，以及「关于」页面，已经作为 PR 提交给上游（[#1082](https://github.com/xiufengsun/TokenTracker/pull/1082)、[#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)、[#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)、[#1086](https://github.com/xiufengsun/TokenTracker/pull/1086)、[#1081](https://github.com/xiufengsun/TokenTracker/pull/1081)）；另有三处修复也提了上去：T3 Code 自己的 `T3CODE_HOME`（[#1195](https://github.com/xiufengsun/TokenTracker/pull/1195)）、Cursor 的用量导出读不了时给出提示（[#1196](https://github.com/xiufengsun/TokenTracker/pull/1196)）、Pi 会话按后端计费（[#1197](https://github.com/xiufengsun/TokenTracker/pull/1197)）。2026-11-30，T3CODE_HOME 那一个（#1195）已被上游合并，其余还在等待；云服务卡片标题字号的那一个（[#1079](https://github.com/xiufengsun/TokenTracker/pull/1079)）已关闭、未合并。是否已合并以「关于 → 提交记录」页或上游页面为准。

## 在线版

本分支自己部署了一个实例，可以直接用：**[token.lcean.com](https://token.lcean.com)**。它就是按 [server/README.md](server/README.md) 里的方法部署的——InsForge 平台、本仓库的应用部分和一份网页仪表盘——只是由本分支来运维；不想自己搭服务器的，可以直接用它。

- **在浏览器里用。** 打开上面的地址，注册并登录。网页里看到的是同步到这个实例的用量，所以要先在命令行或桌面程序里登录同一个账号。
- **让桌面程序连到它。** 在「设置 → 账号 → 云服务 → 服务器」的下拉列表里选「本分支在线版」即可，地址和 anon key 已经预置，不用手填；保存会退出当前登录，在新的服务器上重新登录，或者在切换时的引导里直接创建账号。命令行没有这个选项，用环境变量：`TOKENTRACKER_INSFORGE_BASE_URL=https://token-api.lcean.com`，`TOKENTRACKER_INSFORGE_ANON_KEY=anon_79c2466a4c5e1056782103762bd223554bf33be1`。这个 anon key 是实例的公开访问凭据，本来就包含在公开的网页里，不是秘密。
- **数据在哪里。** 用量记录仍然只在你自己的电脑上解析。登录之后同步到实例的只有用量数据（token 数、时间、模型、费用），不含对话内容。

实例由维护者个人运营，地址和是否开放注册都可能调整。想自己部署一份，照着 [server/README.md](server/README.md) 从头走一遍即可；那套步骤已经从一台空环境从头验证过，客户端的填法相同。

## 下载

| 平台 | 怎么获取 |
| --- | --- |
| Windows | 到 [Releases](https://github.com/LceAn/TokenTracker/releases) 下载 `TokenTracker-Setup.exe`，不需要管理员权限。 |
| macOS | 同一个 Release 里的 `TokenTrackerBar.dmg`，Apple 芯片和 Intel 通用，拖进「应用程序」。 |
| Linux | 同一个 Release 里的 `TokenTracker-linux-x86_64.AppImage`（`chmod +x` 后直接运行）、`.deb`（Debian / Ubuntu）或 `.rpm`（Fedora / RHEL）。 |

macOS 版是临时签名的，和官方版一样：第一次打开会被系统拦下，到「系统设置 → 隐私与安全性」里点「仍要打开」即可。

通过 npm、Homebrew 安装的是官方版本，不包含上面的改动。

### 更新渠道（仅 Windows）

Windows 版可以在「设置 → 关于 → 更新 → 更新渠道」里选择：

- **社区分支**（默认）：跟随本分支的发布。
- **官方版本**：跟随上游的发布。下一次更新会把本分支替换成官方版本，上表的功能会被移除。安装前一定会让你确认，不会在后台自己换掉。
- **自定义…**：跟随你指定的 GitHub 仓库的发布。只有对方的版本号更高时才提示；下载地址必须在该仓库的 Releases 下，并且必须带 `SHA256SUMS` 校验文件。和另外两个选项一样，它从不自动安装。

换成官方版本之后，官方客户端里没有这个选项；想换回来需要重新安装本分支的安装包。

macOS 和 Linux 版没有更新渠道这个选项。macOS 版自带的更新检查连的是本分支的发布（2.2.1 起）：点「在应用内更新」后，由程序自己下载并安装本分支的 DMG。2.2.0 及更早的 macOS 版连的还是上游的发布，「检查更新」会把它误报成最新版本，这一类版本要先到这里面的 [Releases](https://github.com/LceAn/TokenTracker/releases) 手动下载一次 DMG，之后就能在应用内更新。Linux 版不检查更新，有新版本时同样从这里下载。

三个平台的仪表盘都会提示本分支的新版本：有新版本时，侧边栏左上角品牌下方出现带版本号的「更新」按钮（「官方原版」样式里在底部），点开是更新弹窗，打开时会向 GitHub 再问一次，不会只显示上一次缓存的版本号。

## 仓库结构

```
desktop/   桌面程序：本地采集、本地服务、界面，以及 Windows / macOS / Linux 的宿主程序
server/    服务端：可以自己部署的云端（安装器、数据库结构、Cloudflare Worker）
```

在「设置 → 账号 → 云服务 → 服务器」里可以选官方云、上面在线版这样的现成实例，或者自己部署的一份（方法见 [server/README.md](server/README.md)），填上地址和 anon key 即可。

## 接下来做什么

接下来要做什么、哪些在等外部条件，见 [ROADMAP.md](ROADMAP.md)；每个版本改了什么，见 [CHANGELOG.md](CHANGELOG.md)。

## 怎么维护

- **以上游为基线。** `main` 分支 = 上游 `main` + 上表的改动。
- **每周同步一次上游。** 每次同步是一条合并提交，标题形如 `chore(fork): sync upstream vX.Y.Z`，看提交记录就知道包含到上游的哪个版本。
- **版本号是自己的。** 分支从 `2.0.0` 起自己编号，和上游的版本号没有对应关系；每次发布说明里写明基于上游哪个版本。
- **改动保持能提回上游的形态。** 上游合并了对应的 PR 之后，下一次同步时它就成为上游代码的一部分，本分支不再单独维护。

具体步骤见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 反馈

本分支为什么存在、现在能做什么，见仓库 Issues 里的置顶公告；接下来做什么，以 [ROADMAP.md](ROADMAP.md) 为准。

使用问题、部署问题和改进建议，欢迎在本仓库提 [Issue](https://github.com/LceAn/TokenTracker/issues)。请不要在 issue 里贴 token、密钥或 anon key；在线版公开的那个 anon key 除外，它本来就是公开的。

## 许可

MIT License。上游的版权声明完整保留在 [LICENSE](LICENSE)，本分支新增的内容同样以 MIT 协议发布。第三方依赖的许可声明在 [desktop/THIRD_PARTY_NOTICES.md](desktop/THIRD_PARTY_NOTICES.md)。

感谢原作者 @xiufengsun 和所有上游贡献者，本分支的一切都建立在他们的工作之上。
