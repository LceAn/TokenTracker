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
| **在设置里切换云端后端** | 「设置 → 云服务」里新增服务器卡片，可以在官方云和自部署实例之间切换（填地址和 anon key），也可以随时恢复官方云。 |
| **保存前测试连接** | 由本地服务探测目标地址是否可达，并区分证书错误和地址错误。 |
| **切换前确认** | 切换服务器会退出登录，所以先弹窗说明；表单里附了部署指南的链接。 |
| **显示当前服务器状态** | 打开设置时自动检查，显示「已连接」或「服务器不可达」；地址没写协议时自动补上 `https://`。 |
| **更新渠道可选**（仅 Windows） | 在设置里选择跟随本分支还是官方版本的发布，见下文。 |
| **「关于」页面** | 「设置 → 应用 → 关于」：项目介绍、版本、许可证和贡献者。 |
| **服务端部署指南** | 新增 [`server/README.md`](server/README.md)：怎样部署自己的云端（在线版就是按它部署的），以及客户端怎样连上去。 |
| **在线实例** | 本分支自己部署了一个实例：[token.lcean.com](https://token.lcean.com)。不想自己搭服务器的可以直接用，见下文「在线版」。 |

前四项和「关于」页面已经作为 PR 提交给上游（[#1082](https://github.com/xiufengsun/TokenTracker/pull/1082)、[#1084](https://github.com/xiufengsun/TokenTracker/pull/1084)、[#1085](https://github.com/xiufengsun/TokenTracker/pull/1085)、[#1086](https://github.com/xiufengsun/TokenTracker/pull/1086)、[#1081](https://github.com/xiufengsun/TokenTracker/pull/1081)），通过了测试并按评审意见返工过；截至 2026-11-28 还没有合并，是否已合并请以上游页面为准。

## 在线版

本分支自己部署了一个实例，可以直接用：**[token.lcean.com](https://token.lcean.com)**。它就是按 [server/README.md](server/README.md) 里的方法部署的——InsForge 平台、本仓库的应用部分和一份网页仪表盘——只是由本分支来运维；不想自己搭服务器的，可以直接用它。

- **在浏览器里用。** 打开上面的地址，注册并登录。网页里看到的是同步到这个实例的用量，所以要先在命令行或桌面程序里登录同一个账号。
- **让桌面程序连到它。** 在「设置 → 云服务 → 服务器」里点「使用自部署服务器」，「服务器地址」填 `https://token-api.lcean.com`，anon key 填 `anon_79c2466a4c5e1056782103762bd223554bf33be1`。先点「测试连接」，通过后再保存；保存会退出当前登录，在新服务器上重新登录即可。这个 anon key 是实例的公开访问凭据，本来就包含在公开的网页里，不是秘密。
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

Windows 版可以在「设置 → App 与更新 → 更新渠道」里选择：

- **社区分支**（默认）：跟随本分支的发布。
- **官方版本**：跟随上游的发布。下一次更新会把本分支替换成官方版本，上表的功能会被移除。安装前一定会让你确认，不会在后台自己换掉。

换成官方版本之后，官方客户端里没有这个选项；想换回来需要重新安装本分支的安装包。

macOS 和 Linux 版没有更新渠道这个选项：macOS 版自带的更新检查连的还是上游的发布，Linux 版不检查更新。因为本分支的版本号（2.0.0）高于上游当前的版本，macOS 版不会被替换成官方版；这两个平台有新版本时，需要手动下载安装包。

## 仓库结构

```
desktop/   桌面程序：本地采集、本地服务、界面，以及 Windows / macOS / Linux 的宿主程序
server/    服务端：可以自己部署的云端（安装器、数据库结构、Cloudflare Worker）
```

在设置里选「自部署实例」，可以选上面在线版这样的现成实例，也可以自己部署一份，方法见 [server/README.md](server/README.md)。

## 怎么维护

- **以上游为基线。** `main` 分支 = 上游 `main` + 上表的改动。
- **每周同步一次上游。** 每次同步是一条合并提交，标题形如 `chore(fork): sync upstream vX.Y.Z`，看提交记录就知道包含到上游的哪个版本。
- **版本号是自己的。** 分支从 `2.0.0` 起自己编号，和上游的版本号没有对应关系；每次发布说明里写明基于上游哪个版本。
- **改动保持能提回上游的形态。** 上游合并了对应的 PR 之后，下一次同步时它就成为上游代码的一部分，本分支不再单独维护。

具体步骤见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 反馈

本分支为什么存在、现在能做什么、接下来做什么，见仓库 Issues 里的置顶公告。

使用问题、部署问题和改进建议，欢迎在本仓库提 [Issue](https://github.com/LceAn/TokenTracker/issues)。请不要在 issue 里贴 token、密钥或 anon key；在线版公开的那个 anon key 除外，它本来就是公开的。

## 许可

MIT License。上游的版权声明完整保留在 [LICENSE](LICENSE)，本分支新增的内容同样以 MIT 协议发布。第三方依赖的许可声明在 [desktop/THIRD_PARTY_NOTICES.md](desktop/THIRD_PARTY_NOTICES.md)。

感谢原作者 @xiufengsun 和所有上游贡献者，本分支的一切都建立在他们的工作之上。
