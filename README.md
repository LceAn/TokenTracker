<div align="center">
  <img src="desktop/dashboard/public/app-icon.png" width="94" height="94" alt="砂记的落日与沙丘图标">
  <h1>DuneTally · 砂记</h1>
  <p><strong>在自己的电脑上，看清 AI 编程的用量和花费。</strong></p>
  <p>简体中文 · <a href="README.en.md">English</a></p>
  <p><a href="https://github.com/LceAn/DuneTally/releases/latest"><strong>下载桌面版</strong></a>　·　<a href="https://token.lcean.com">在线体验</a>　·　<a href="https://token.lcean.com/themes">主题工坊</a>　·　<a href="server/PACKAGE.md">自建服务</a>　·　<a href="CHANGELOG.md">更新日志</a></p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/zh/dashboard-dark.png">
  <img src="docs/readme/zh/dashboard-light.png" width="100%" alt="砂记 3.0.0 的暖砂桌面。左侧显示工具用量、模型卡片和每日明细，右侧显示活跃日历和趋势。">
</picture>

<p align="center"><sub>暖砂 · 模拟数据　/　桌面源码 <a href="desktop/FORK_VERSION">3.0.0</a>　/　服务端源码 <a href="server/VERSION">3.0.0</a>　/　<a href="LICENSE">MIT</a></sub></p>

这个月在 Claude Code 和 Codex 里用了多少 Token？哪一天用量突然上升？砂记把 Claude Code、Codex、Cursor、Gemini CLI 等工具的本地记录放到一张表里。选好时间范围，就能从总量、模型占比和热力图一路看到当天的输入、输出、缓存与推理用量。

**本机统计无需注册。** 需要跨设备汇总时，再连接托管服务或自己的 DuneTally Server。费用按用量和参考单价估算，实际扣费以服务商账单为准。

## 安装与升级

[下载最新已发布版本](https://github.com/LceAn/DuneTally/releases/latest) · [所有版本](https://github.com/LceAn/DuneTally/releases) · [核对 SHA256SUMS](https://github.com/LceAn/DuneTally/releases/latest/download/SHA256SUMS)

下表列出 3.0 起的文件名。仓库首页展示的是当前源码，下载页以实际发布的版本为准。2.x 安装文件沿用原名。

| 平台 | 选择安装包 |
| --- | --- |
| Windows x64 | 用 `DuneTally-Setup.exe` 安装到当前用户，或解压 `DuneTally-win-x64.zip` 运行 `DuneTally.exe` |
| macOS | 将 `DuneTally.dmg` 中的应用拖到「应用程序」。Apple 芯片和 Intel 通用，使用临时签名 |
| Linux x86_64 | 选择 AppImage、Debian / Ubuntu 的 DEB 或 Fedora / RHEL 的 RPM |

从 2.x 升级时，保留已有数据目录和更新通道。Windows 可以在「设置 → 关于 → 更新」检查更新。首次切换到 3.0 需要重启桌面程序。带旧名称的兼容安装包和增量包供更新器使用，手动安装只选上表中的一份。Linux 上，DEB 和 RPM 会将 `token-tracker` 替换为 `dune-tally`，详见[升级说明](desktop/TokenTrackerLinux/README.md#install)。

## 从总量找到具体的一笔

- **找出异常用量**　选日、周、月、年或自定义范围，切换 2D 和 3D 热力图。点开工具卡片查看模型明细，再从每日明细切到项目用量或分析。
- **整理模型和设备**　给不易辨认的名称起别名，把同一模型或设备的多条记录归为一组。调整之前先看预览。
- **定制桌面**　在「设置 → 外观」预览六种侧边栏布局，给标准或 Material 桌面搭配背景和玻璃效果。模型卡片可以只留工具图标，也可以同时显示占比、Token、费用和用量条。

<details>
<summary>查看工具卡片的实时预览与侧边栏选择</summary>

![仅显示工具图标的模型卡片及可选信息](docs/readme/zh/logos.png)

![六种侧边栏布局的预览与图标配色](docs/readme/zh/sidebar.png)

</details>

## 把常看的指标留在桌面

Windows 从系统托盘打开小组件。可选额度、用量概览、趋势、热力图、热门模型、活跃天数、时钟、周历或专注计时，搭配紧凑、标准、宽幅和方形尺寸。托盘可单独设置显示内容、点击行为和额度重置提醒。macOS 的对应入口在菜单栏。

![Windows 的托盘与小组件设置。宽幅暖砂小组件展示近 90 天热力图。](docs/readme/zh/widgets.png)

在[主题工坊](https://token.lcean.com/themes)试试[雨后蕨园的界面](https://token.lcean.com/themes?starter=garden&part=dashboard)、[丁香明信片的周历](https://token.lcean.com/themes?starter=postcard&part=widget)、[窗边橘猫的菜单栏](https://token.lcean.com/themes?starter=window-cat&part=menubar)或[蓝色轨道的桌宠](https://token.lcean.com/themes?starter=orbit&part=pet)。可以组合模板、在浏览器里固定预览、导出 JSON，或分享给朋友改作。链接包含设计、说明和署名，分享前请检查内容。

[主题包格式与示例](docs/theme-packs.md) · [下载橘猫主题包](desktop/dashboard/src/content/themes/window-cat.json) · [社区](https://token.lcean.com/community)

## 同步与排行榜

| 需要 | 操作 |
| --- | --- |
| 合并几台电脑的用量 | 在「设置 → 云服务」选择同一个实例，登录同一账号并开启同步，再打开[个人仪表盘](https://token.lcean.com/dashboard) |
| 迁移历史记录 | 在「设置 → 账号」从原云端或导出文件导入。先检查重复设备与合并预览，再确认 |
| 参与[排行榜](https://token.lcean.com/leaderboard) | 在账号设置中选择公开范围和匿名选项。可以按时间、工具筛选，调整列与行距，或进入大屏展示 |

<details>
<summary>查看暖砂下的工具榜和开发者榜</summary>

![按工具和时间筛选的排行榜，展示相对用量与紧凑行距](docs/readme/zh/ranking.png)

</details>

开启同步后，所选服务接收时间、工具、模型、Token 和费用等用量数据。用量同步不上传对话正文。各实例分别管理账号和数据，切换后需要重新登录。[隐私说明](https://token.lcean.com/privacy.html)

## DuneTally Server

服务端单独发版，包含网页、个人仪表盘、主题市场、排行榜、后端函数和数据库升级脚本。部署需要独立的 InsForge 实例和 HTTPS 地址。已有安装可按文档增量升级，保留作品、收藏和原链接。

<details>
<summary>从当前源码构建服务端和登录工具</summary>

准备 Git 和 Node.js 24，在新的工作目录运行以下命令。

```sh
git clone https://github.com/LceAn/DuneTally.git
cd DuneTally
npm --prefix desktop ci
npm --prefix desktop/dashboard ci
node server/self-host/package.cjs ../dist-server
```

`../dist-server` 中会生成 `DuneTally-Server-*.tar.gz`、`DuneTally-Signin-*.tgz` 及相应的 SHA-256 校验文件。GitHub、Google 和 Microsoft 登录由实例所有者按需配置。

</details>

[安装与升级](server/PACKAGE.md) · [平台配置](server/README.md) · [第三方登录](server/SIGNIN.md) · [安全与备份](server/SECURITY.md)

## 参与项目

[提交问题](https://github.com/LceAn/DuneTally/issues) · [参与开发](CONTRIBUTING.md) · [路线图](ROADMAP.md) · [品牌图标](desktop/dashboard/public/brand-mark.svg)

DuneTally（砂记）由 [@LceAn](https://github.com/LceAn) 基于 [@xiufengsun 的 TokenTracker](https://github.com/xiufengsun/TokenTracker) 二次开发，遵循 [MIT 许可](LICENSE)。
