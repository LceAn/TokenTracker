# DuneTally · 砂记桌面端

[首页](../README.md) · [English](#english) · [参与开发](../CONTRIBUTING.md) · [DuneTally Server](../server/README.md)

桌面端在本机收集并展示 AI 编程用量。三个平台共用一套本地服务和界面，单独使用时无需部署服务器。

| 位置 | 用途 |
| --- | --- |
| [dashboard](dashboard/) | React 界面、主题、图表、排行榜和小组件 |
| [src](src/) 和 [bin](bin/) | DuneTally CLI、本地采集与本地服务 |
| [TokenTrackerWin](TokenTrackerWin/) | Windows 托盘程序、WebView2 窗口、桌面小组件和安装包 |
| [TokenTrackerBar](TokenTrackerBar/) | macOS 菜单栏、窗口与 WidgetKit 扩展 |
| [TokenTrackerLinux](TokenTrackerLinux/) | Linux 桌面端、托盘和 GNOME 扩展 |
| [test](test/) 和 [scripts](scripts/) | 自动化测试、校验与构建脚本 |

从仓库根目录开始，使用 Node.js 24。

```sh
cd desktop
npm ci
npm --prefix dashboard ci
npm run dashboard:build
node bin/tracker.js --version
node bin/tracker.js serve --no-open --no-sync
```

桌面版从 3.0.0 起使用独立名称。应用和安装包读取 [FORK_VERSION](FORK_VERSION)。[package.json](package.json) 的版本用于跟踪基础引擎。版本更新保留已有的本地数据目录、协议、包标识和安装标识。更换图标时请从 [矢量母版](dashboard/public/brand-mark.svg) 重新生成各平台文件，做法见 [Windows 开发说明](TokenTrackerWin/README.md#artwork)。

## English

DuneTally runs the usage collector, local server and dashboard on your machine. Use the commands above to build and start a local instance with Node.js 24. The server prints the address to open. The Windows, macOS and Linux clients bundle this same dashboard.

The product version comes from [FORK_VERSION](FORK_VERSION). The engine keeps its own version in [package.json](package.json). Internal paths, application identifiers and URL schemes stay stable so existing installations can keep their data and integrations.

[Build for Windows](TokenTrackerWin/README.md) · [Build for Linux](TokenTrackerLinux/README.md) · [Contributing](../CONTRIBUTING.md) · [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
