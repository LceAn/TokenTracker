# Token Tracker 社区版

**简体中文** · [English](README.en.md)　｜　[产品介绍](https://token.lcean.com/features) · [下载桌面版](https://github.com/LceAn/TokenTracker/releases/latest) · [主题市场](https://token.lcean.com/themes) · [社区](https://token.lcean.com/community) · [自己部署](server/PACKAGE.md)

**这个月在 Claude Code 和 Codex 上一共用了多少 token？哪一个项目花费最多？** Token Tracker 把 Claude Code、Codex、Cursor、Gemini CLI 等工具留在电脑上的用量记录汇总到一个仪表盘，按工具、模型和时间查看用量与估算成本。

一台电脑上，安装桌面版就能用，无需注册。想在多台设备间同步，可以选择[社区在线站](https://token.lcean.com)或自己的服务器。想改外观，可以直接打开浏览器，设计一个计时器、一条菜单栏，或者一只会跳的像素猫。

[桌面版 v2.2.13](https://github.com/LceAn/TokenTracker/releases/tag/v2.2.13)　·　[Server 2027.01.01.2](server/VERSION)　·　[MIT](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/zh/dashboard-dark.png">
  <img src="docs/readme/zh/dashboard-light.png" alt="社区版桌面仪表盘。左侧是模型占比和用量热力图，右侧是月度用量、成本估算和每日明细。">
</picture>

*桌面版 v2.2.13 的演示数据。成本按记录与参考价格估算，实际扣费请以服务商账单为准。*

## 先在本机用起来

1. 下载对应平台的社区版，启动后照常使用你的 AI 工具。
2. 点系统托盘或 macOS 菜单栏里的闪电图标，打开「用量」。选择日、周、月、年、总计或自定义范围。
3. 在「每日明细」看哪天用得最多，切到「项目用量」定位项目，再用「分析」比较不同工具和模型的缓存命中率。

| 平台 | 安装文件 | 选择建议 |
| --- | --- | --- |
| Windows x64 | [安装程序](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-Setup.exe) · [便携 ZIP](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-win-x64.zip) | 第一次安装选 `TokenTracker-Setup.exe`，支持当前用户安装 |
| macOS | [TokenTrackerBar.dmg](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTrackerBar.dmg) | Apple 芯片和 Intel 通用，拖入「应用程序」。社区构建使用临时签名 |
| Linux x86_64 | [AppImage](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-linux-x86_64.AppImage) · [DEB](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-linux-x86_64.deb) · [RPM](https://github.com/LceAn/TokenTracker/releases/latest/download/TokenTracker-linux-x86_64.rpm) | AppImage 赋予执行权限后运行，或选择发行版对应的包 |

[全部版本和更新记录](https://github.com/LceAn/TokenTracker/releases) · [最新版 SHA256SUMS](https://github.com/LceAn/TokenTracker/releases/latest/download/SHA256SUMS)。`TokenTracker-Dashboard-*` 和 `TokenTracker-Update-*` 由内置更新器选择。npm 与 Homebrew 的上游发行渠道由原项目维护。

<details>
<summary>更新、计价与常见问题</summary>

- **这一版更新了什么？** v2.2.13 增加了「重置雷达」入口，更新了 Gemini Flash、混元等模型的分时计价，修复 Pi 部分用量漏计。[完整更新日志](CHANGELOG.md)
- **怎么更新？** Windows 在「设置 → 关于 → 更新」检查更新，使用社区版时保留本分支渠道。macOS 支持应用内更新，2.2.0 及更早版本先手动安装一次新 DMG。Linux 从发布页获取新版。
- **数字和账单有差异？** 先核对日期、模型别名和缓存用量。「设置 → 模型价格」可以查参考单价、补充自定义价格和倍率。订阅、折扣和实际账单可能不同。
- **两个工具给同一个模型起了不同的名字？** 在模型价格设置中合并别名，展开合并行仍能查看各来源的用量。
- **刚打开没有记录？** 确认当前工具已写入本地用量记录，所选日期包含这次会话。网页仪表盘仅显示已同步或导入到当前实例的记录。

</details>

## 用自己的方式看用量

在[主题市场](https://token.lcean.com/themes)选一个分类，点模板就能单独编辑该模块。预览下方勾选要一起带走的部分，切换「套用模板」只替换当前模块。浏览、编辑、下载和链接分享都向访客开放。

[![主题市场。可选界面、小组件、菜单栏和桌宠，六份模板中展示了橘猫、计时器与实时预览。](docs/readme/zh/market.png)](https://token.lcean.com/themes)

| 从哪个设计开始 | 可以改什么 |
| --- | --- |
| [界面 · 雨后蕨园](https://token.lcean.com/themes?starter=garden&part=dashboard) | 浅色和深色配色、字体与字号、卡片层次与边缘、圆角、玻璃和背景 |
| [小组件 · 丁香明信片](https://token.lcean.com/themes?starter=postcard&part=widget) | 周历、带秒钟的本地时间、专注计时或额度示例。选择横向或方形布局，搭配不同材质和进度样式 |
| [菜单栏 · 窗边橘猫](https://token.lcean.com/themes?starter=window-cat&part=menubar) | 两个显示位置、图标、排列、分隔符和材质。按自己的顺序放入 1 到 4 个站内快捷入口 |
| [桌宠 · 蓝色轨道](https://token.lcean.com/themes?starter=orbit&part=pet) | 任选内置形象或在 12 × 12 格上绘制像素图，调整四色画笔、大小与动作 |

**试试把两件作品拼起来。** 打开[橘猫菜单栏](https://token.lcean.com/themes?starter=window-cat&part=menubar)，勾选「小组件」，套用「落日余烬」，把专注时长调到 35 分钟。点「固定到网页」就能开始计时。固定项保存在当前浏览器，刷新会重置计时。时间和周历取自本机，网页预览中的用量、额度与费用为示例数据。

<details>
<summary>展开查看菜单栏和周历编辑器</summary>

![橘猫菜单栏的快捷入口顺序、图标和外形设置](docs/readme/zh/menu.png)

![方形周历的实时预览与小组件设置](docs/readme/zh/widget.png)

</details>

- **给朋友试用**　点「链接分享」，对方打开后先预览，再选择「改作」或下载。独立链接携带所选设计、署名和说明，持有链接的人都能读取。也可以直接传 JSON 文件。
- **让社区找到它**　登录后确认发布。其他人能搜索、收藏、下载或在保留来源的基础上改作。作者可以撤下市场作品，独立链接和已下载的文件仍可使用。
- **带回桌面**　网页用 `tt-pack/v1` 组合四个模块。桌面版 v2.2.13 请选择「导出配色」，将 `tt-theme/v1` 导入「设置 → 外观 → 主题」。网页浮窗和快捷菜单运行在浏览器里。

[创作指南与五个可导入示例](docs/theme-packs.md) · [完整橘猫主题包](desktop/dashboard/src/content/themes/window-cat.json) · [社区分享约定](https://token.lcean.com/community#guidelines)

## 账号、同步和公开范围

| 你想做什么 | 从哪里开始 |
| --- | --- |
| 在一台电脑上看统计 | 直接使用桌面版。本地统计无需账号 |
| 在几台设备之间同步 | 在「设置 → 云服务」选同一实例，分别登录同一账号，再打开[个人仪表盘](https://token.lcean.com/dashboard) |
| 迁移历史用量 | 在「设置 → 账号」从原云端或导出文件导入。遇到同一设备的重复记录，先检查合并预览再确认 |
| 在社区展示进度 | 在账号的公开主页设置中管理榜单展示与匿名选项，查看[公开排行榜](https://token.lcean.com/leaderboard) |
| 自己管理账号和数据 | 部署自己的 Server，在客户端填写该实例的 API 地址和公开 anon key |

首页、[产品](https://token.lcean.com/features)、[关于](https://token.lcean.com/about)、主题市场、社区、公开榜单和[自部署指南](https://token.lcean.com/self-host)均可直接浏览。个人仪表盘、同步、发布和收藏需要登录。不同实例各自管理账号与数据，切换实例后需要重新登录。

用量记录在本机解析。开启同步后，所选实例会收到时间、工具、模型、token 数和成本等用量数据。用量同步不上传对话正文。分享作品也请检查署名、简介和来源中是否含有私人信息。[隐私说明](https://token.lcean.com/privacy.html)

## 自己部署 Server

Server 单独编号，可以独立更新。它包括公开网站、个人仪表盘、24 个后端函数、数据库安装与升级脚本，以及可单装的登录配置工具。部署需要独立的 InsForge 实例和 HTTPS 地址。邮箱登录按实例配置使用，Google、GitHub、Microsoft 需要站点所有者登记应用并配置回调。

**获取当前工坊版本**　使用本仓库主分支构建。桌面 v2.2.13 发布页的 `TokenTracker-server-2.2.13.zip` 对应当时的服务端版本。以下命令在带 Git 的干净环境运行，推荐 Node.js 24。

```sh
git clone https://github.com/LceAn/TokenTracker.git
cd TokenTracker
npm --prefix desktop ci
npm --prefix desktop/dashboard ci
node server/self-host/package.cjs ../dist-server
```

`../dist-server` 会生成 `TokenTracker-Server-*.tar.gz`、`TokenTracker-Signin-*.tgz` 和相应的 SHA-256 文件。新实例按完整流程安装。已有步骤 22、23 或 25 的实例可以单独升级主题服务，保留作品、收藏和原链接。

[安装与增量升级](server/PACKAGE.md) · [平台配置](server/README.md) · [第三方登录](server/SIGNIN.md) · [安全、备份与回滚](server/SECURITY.md)

## 一起维护

本仓库是 [@LceAn](https://github.com/LceAn) 维护的免费社区分支，源自 [@xiufengsun 的 TokenTracker](https://github.com/xiufengsun/TokenTracker)。上游提供了本地采集、仪表盘和多平台客户端的基础。这个分支重点维护可选的同步服务、自部署、开放的主题创作和社区功能，独立构建和发布。

- [提交问题或建议](https://github.com/LceAn/TokenTracker/issues)时附上系统、版本、复现步骤和脱敏截图。请勿公开令牌、密钥或会话记录。
- [参与开发](CONTRIBUTING.md) · [路线图](ROADMAP.md) · [桌面源码](desktop/) · [服务端源码](server/) · [关于本分支](FORK.md)
- [MIT 许可](LICENSE) · [第三方声明](desktop/THIRD_PARTY_NOTICES.md)。保留上游版权声明。
