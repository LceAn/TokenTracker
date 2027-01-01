# 参与与维护 / Contributing and maintaining

[中文](#中文) · [English](#english)

## 中文

### 仓库结构

```
desktop/   桌面程序：在用户电脑上运行的那一部分
server/    服务端：可以自己部署的云端，见 server/README.md
```

`desktop/` 里是一个 npm 包加三个平台的宿主程序：

| 路径 | 内容 |
| --- | --- |
| `package.json`、`src/`、`bin/` | npm 包 `tokentracker-cli`：本地采集、本地服务、命令行 |
| `dashboard/` | 界面（React + Vite） |
| `TokenTrackerWin/`、`TokenTrackerWin.Tests/` | Windows 托盘程序（.NET 8）及其测试 |
| `TokenTrackerBar/` | macOS 菜单栏程序（Swift） |
| `TokenTrackerLinux/` | Linux 托盘程序（Tauri） |
| `test/`、`scripts/` | 测试、校验器和构建脚本 |
| `docs/` | 上游的内部文档 |
| `CLAUDE.md` | 给 AI 协作工具看的项目说明，人读也有用 |
| `LICENSE`、`THIRD_PARTY_NOTICES.md` | npm 包的许可文件。打包脚本从包的根目录读取它们；`LICENSE` 和仓库根目录的那份内容相同，上游改动时两份一起改 |

`.github/workflows/` 里有两类流程。`fork-build-mac-linux.yml` 是本分支自己的，在 GitHub 上构建 macOS 和 Linux 的安装包，见下文「发布 macOS 和 Linux 版」。其余 11 个是从上游继承的发布和运维流程：它们面向原作者的账号和基础设施，路径仍按上游的目录结构书写，在本分支里跑不通，已经在仓库的 Actions 设置里逐个停用。每次同步上游之后看一眼 Actions 页面：上游如果新增了流程文件，默认是启用的，要手动停用，否则其中的定时任务会空跑，跑多了 GitHub 会把整个仓库的 Actions 停掉（2026 年 10 月发生过一次，恢复需要仓库主人在 Actions 页面点「Enable workflows」）。

### 开发环境

需要 Node.js 20 或更高版本。

```bash
cd desktop
npm ci
npm --prefix dashboard ci
```

构建 Windows 桌面程序另需 .NET 8 SDK；macOS 需要 Xcode 和 xcodegen；Linux 需要 Rust 和 Tauri 的依赖，见各目录下的 README。

### 常用命令

都在 `desktop/` 下执行：

```bash
npm test                                   # 根测试套件
node --test test/<name>.test.js            # 单个测试文件
npm run validate:copy                      # 文案登记是否完整
npm run validate:locale                    # 多语言覆盖率
npm run validate:ui-hardcode               # 界面里没有写死的文案
npm run validate:guardrails                # 架构约束
npm run validate:versions                  # 各处版本号是否一致
node scripts/ops/changelog.cjs check        # 更新日志的结构（路线图的结构由 test/roadmap.test.js 检查）
npm --prefix dashboard run test            # 界面测试
npm --prefix dashboard run build           # 构建界面到 dashboard/dist/
npm run dashboard:dev                      # 界面开发服务器
node bin/tracker.js serve --no-sync        # 本地仪表盘服务
dotnet test TokenTrackerWin.Tests/TokenTrackerWin.Tests.csproj -c Release   # Windows 测试
```

关于测试：

- `npm test` 是上游的完整测试套件。在 Windows 上有三十多条通不过，在纯上游代码上同样如此：有的依赖数据库、符号链接或 macOS 工具链，有的对时序、文件读写速度或机器上安装的其它软件敏感。判断有没有改坏东西，请对比改动前后的**失败清单**，不要只看失败数量；拿不准的时候，在一份纯上游的检出上跑同一个测试来对照。
- Windows 上如果 `%TEMP%` 所在的盘写入很慢（例如安全软件会扫描每个新文件），带时间预算的用例可能超时。把测试用的临时目录指到更快的盘即可：运行前设置 `TMP` 和 `TEMP` 环境变量。
- 上游的两条规则：用户可见的文案一律登记在 `dashboard/src/content/copy.csv`，不写在组件里；`zh` 和 `zh-TW` 的覆盖率必须达到 100%。

### 构建在线实例的网页

`server/README.md` 是给别人的通用部署指南。本分支自己的实例（token.lcean.com）用下面这条命令构建，三个变量缺一不可——尤其 `VITE_INSFORGE_BASE_URL`，不传的话界面会回退到官方云，登录后读的是别人家的数据：

```bash
cd desktop
VITE_INSFORGE_BASE_URL=https://token-api.lcean.com \
VITE_INSFORGE_ANON_KEY=anon_79c2466a4c5e1056782103762bd223554bf33be1 \
VITE_TOKENTRACKER_SITE_URL=https://token.lcean.com \
npm --prefix dashboard run build
```

anon key 是实例的公开访问凭据，本来就在网页源码里，不是秘密。产物在 `dashboard/dist/`，整目录传到网页根目录即可。改了 `public/` 下的静态页、`copy.csv` 的 meta、或 `config.ts` 里的仓库地址，都要重新构建。

### 主题格式

界面的主题是一份 `tt-theme/v1` 的 JSON。字段和取值范围以 `dashboard/src/lib/theme/schema.ts` 为准，校验也在那里：不是主题的、颜色写错的、文字和底色太接近看不清的，导入时逐条说出原因并拒绝。自带的五份在 `dashboard/src/content/themes/`，由 `built-ins.js` 列出。网站 `/themes` 页的「怎么做主题」是写给访客看的同一份说明，改格式时两处一起改。改这一块要守住下面几条：

- **不选主题时，界面和加主题之前一模一样。** 色板类写成 `rgb(var(--tt-rgb-…) / <alpha-value>)`，每个变量的回退值就是样式表原来的颜色，`tokens.test.ts` 把这些回退值逐个钉住了。改 `tailwind.config.cjs` 里的色板，或者改 `lib/theme/tokens.ts` 把一个主题展开成变量的规则，这条都要仍然成立。
- **`glass.controls` 导出时写，戴上时不读。** 控件是不是液态玻璃，是外观自己的设置（`tokentracker-appearance`），它比主题先到各个平台的宿主程序里；戴上一个主题不会改它。导出的主题里带着这个开关的值，只是为了让文件说出这个主题是在什么设置下做的。不要反过来让主题去动这个开关。
- **只有程序自带的主题能靠成就解锁。** 主题里的 `unlock`（一枚徽章和它的等级）只对 `built-ins.js` 列出的主题有用，判断在 `dashboard/src/ui/theme/unlock.js`。要给一款自带主题加门槛或者去掉，改它那份 JSON。粘贴进来的、从文件导入的、在设置里自己调出来的主题，写了这个字段也不起作用，并且要保持这样：这是本分支给自己的主题发的奖励，不是谁能给别人加的锁。
- **表示含义的颜色不跟主题走。** 成功、警告、错误、各个服务商的颜色，还有图表和热力图的配色，都保持原样，`tokens.test.ts` 也钉住了这一条。要给它们换颜色，走各自的设置，不接主题的变量。
- **上游的液态玻璃组件库不改。** `dashboard/vendor/components/liquid-glass` 的许可要求原样分发。本分支的玻璃效果都写在自己的文件里：`ui/components/GlassControls.jsx`（控件）、`ui/foundation/surface-glass.css`（卡片和面板）、`lib/theme/look.ts`（这些设置怎么存、怎么写成变量）。
- **文案照旧登记。** 主题页、主题的导入和导出、`/themes` 页的每一句话都在 `copy.csv` 里；`zh` 和 `zh-TW` 必须有，本分支还一起补 `ja`、`ko`、`de`、`fr`。

### 提交约定

- 提交信息用英文，使用 `feat:`、`fix:`、`refactor:`、`docs:`、`test:`、`chore:`、`ci:` 这些前缀。
- 本分支独有的提交带 `(fork)` 作用域，例如 `feat(fork): …`，方便和上游的提交区分。
- 功能改动尽量保持能直接作为 PR 提交给上游的形态。

### 每周同步上游

「官方原版」导航只同步侧边栏视图。获取基础项目的源提交后，在 `desktop/` 下执行 `node scripts/sync-official-sidebar.cjs <源提交>`，再加 `--check` 校验。图标、更新地址、页面权限和显示偏好由砂记独立维护。

假设 `upstream` 指向原仓库，`origin` 指向本分支：

```bash
git fetch upstream main
git switch main
git -c merge.renameLimit=30000 -c merge.directoryRenames=true merge --no-ff upstream/main -m "chore(fork): sync upstream vX.Y.Z"
```

目录整体搬进了 `desktop/` 和 `server/`，但内部布局没有变，所以 git 能跟上改名，把上游的改动和新文件自动落到新位置。`merge.directoryRenames=true` 的意思是直接接受新文件的新位置；不加的话，git 会把每个新文件都标成冲突让你确认，内容其实没有冲突。

合并后先看一眼仓库根目录：上游新增在根目录的文件不会被自动移动。属于 npm 包的，用 `git mv` 移进 `desktop/`；属于服务端的，移进 `server/`。然后验证：

```bash
cd desktop
npm run validate:copy && npm run validate:locale && npm run validate:ui-hardcode && npm run validate:versions
npm --prefix dashboard run test && npm --prefix dashboard run build
dotnet test TokenTrackerWin.Tests/TokenTrackerWin.Tests.csproj -c Release
```

遇到冲突时：

1. `README.md`、`README.en.md`、`CONTRIBUTING.md`、`FORK.md`、`ROADMAP.md`、`CHANGELOG.md`、`server/README*.md`、`desktop/README.md` 和 `docs/readme/`（两份 README 用的截图）是本分支自己的文档，保留本分支的版本。上游对 README 的修改不需要带过来。
2. 下面这些文件里，本分支只改过路径。保留本分支的路径写法，同时带上游的其它改动：
   - `desktop/test/` 下读取 `.github/workflows/` 的 8 个测试；
   - `desktop/test/`、`desktop/scripts/` 下读取 `server/migrations/` 的约 28 个文件；
   - `desktop/test/` 下调用 `server/self-host/` 的 3 个文件；
   - `server/self-host/` 下的 `manifest.cjs`、`build-functions.cjs`、`acceptance.cjs`（`manifest.cjs` 里保留 `readMigration` 和 `readOwn` 的写法）；
   - `server/cloudflare/worker/` 下指向 `desktop/` 的十来个文件；
   - `server/docs/`、`desktop/docs/` 里跨目录的链接；
   - `.gitignore`、`.github/dependabot.yml`。
3. `desktop/TokenTrackerWin/installer/` 下的 `TokenTracker.iss`、`make-wizard-images.ps1`、`wizard-community*.png` 是本分支自己的安装向导（社区版介绍、识别已装版本、请运行中的程序退出）。保留本分支的版本；上游对安装脚本的功能性改动手动带过来。

4. 本分支提给上游的修复被上游合并之后，同一个文件两边各有一个版本。上游合并进去的是维护者定稿的那一份，以它为准：整个文件取上游的，再确认本分支没有别的改动留在里面（和上游的文件比一遍就知道）。

5. 侧边栏：社区版的两套布局在 `desktop/dashboard/src/ui/components/CommunitySidebar.jsx` 和 `SidebarBrand.jsx` 里，是单独的文件（V2 是默认的，V1 是 2.2.2–2.2.4 的样子；同一个组件，靠 `earlier` 属性区分）。原作者的 `Sidebar.jsx` 里本分支只加了四样：一行 `import`、两处把 `<SidebarBody` 换成 `<LayoutSidebarBody`、手机顶栏里的 `<TopBarBrand />`，和文件末尾一行 `export { … }`。另有两样也定义在这个文件里：更新圆钮（`UpdatesPill`，两种布局共用，本分支把它改成了不带版本号的圆钮），和带版本号的那一块（`UpdateVersionPill`，2.2.5 起只给 V1 用）。同步时上游对 `Sidebar.jsx` 的改动照常合进来，不要把社区版的布局写回这个文件。上游如果改了导航列表、折叠按钮或抽屉关闭按钮的写法，`CommunitySidebar.test.jsx` 里逐字比对的三个测试会失败：把上游的新写法照抄到 `CommunitySidebar.jsx` 对应的位置就好。

6. 本分支和上游各自做过同一件事时，取上游的做法：整块换成上游的实现，本分支为它写的测试、文案一起拿掉，两边规则相反的测试不能都留。合并提交之前，把每个冲突过的文件和上游的版本比一遍（`git diff --no-index`），上游有而合并结果里没有的行，逐行确认是有意拿掉的。

重组之后的第一次同步是 2026-11-28 的 v1.5.29 → v1.5.34：上游的 98 处改动全部自动落位，13 个新增文件进了 `desktop/`，唯一的冲突是 `server/self-host/manifest.cjs`。

第二次是 2026-12-05 的 v1.5.34 → v1.5.42。Cursor 导出诊断和 pi 按后端计价这两组文件按上面第 4 条取了上游的版本；`TokenTrackerWin/Program.cs` 和 `TrayApplicationContext.cs` 两边加的是不同的功能（本分支的 `--quit`、上游的静默启动），手动合成，两个都留。

第三次是 2026-12-10 的 v1.5.42 → v1.5.44。法语是和其它四种语言一样按需加载的一份文案（`copy-catalogs/fr.js`），本分支自己加的文案还没有法语，显示英文；`minimax-m4-pricing.test.js` 读 Worker 的路径按第 2 条改成 `server/` 下的。

第四次是 2026-12-15 的 v1.5.44 → v1.5.56，80 个文件冲突。本分支和上游各自做过同一件事的有四处——#1073 的按时刻筛选、#1163 的多个 Codex 账号、#1242 的 Qoder 文件读不到、#1084 的测试连接——都按第 6 条取了上游的。上游把液态玻璃控件（`liquid-glass/`）新增在 npm 包的根目录下，合并后挪进 `desktop/dashboard/vendor/components/`。全量测试的结果和同步前的那一份按测试标题比，不按行号（行号会挪）；这台电脑上装着那些工具时，上游有些测试会把 `%APPDATA%` 下真实的数据算进去，测试里要把 `APPDATA`、`LOCALAPPDATA` 也指到临时目录。

第五次是 2026-12-16 的 v1.5.56 → v1.5.57，7 个文件冲突：`README.md`，Windows 的 `Program.cs`、`TrayApplicationContext.cs`、`UpdateChecker.cs`，面板的 `App.jsx`、`ui/components/index.js`，和 `AppearanceSection.test.jsx`。上游的「更新内容」弹窗（`WhatsNewModal`、`SidebarUpdatePill`）和内置在安装包里的 1.5.x 更新说明没有带进来——本分支有自己的更新弹窗，「关于 → 更新」里也有各版本的说明——所以 `App.jsx` 和 `index.js` 取本分支的结构，上游为它写的几个文件和 24 行文案一并拿掉；本机接口里读发布说明的服务（`src/lib/whats-new.js`）和它的测试留着，弹窗里「更新后打开仪表盘」的开关带进了 Windows 程序和「关于 → 更新」。Windows 的三个 C# 文件两边加的是不同的东西（本分支的更新设置、上游的这个开关），手动合成，两个都留。

第六次是 2026-12-18 的 v1.5.57 → v1.5.59，18 个文件冲突，都是下面这几类。上游把星标的数量和加星并成了一个 hook（`useGithubStar`），能在面板里直接给仓库加星，但本机的加星服务只认原作者的仓库；`Sidebar.jsx` 的 `StarPill` 和 `HeaderGithubStar.jsx` 取上游的实现，默认仓库仍是本分支的（`RELEASE_REPO`），点一下照旧打开本分支的仓库页面。上游为按钮新写的测试（`HeaderGithubStar.test.jsx`）把仓库写成原作者的，所以每一处渲染都显式写上 `repo`；本分支默认仓库的行为另写在 `HeaderGithubStar.fork.test.jsx` 里。`CommunitySidebar.test.jsx` 的文案表补上按钮现在读的 `shared.github.star_aria`。`de`、`ja`、`ko` 的 `core.json`，上游是在文件末尾加的，而本分支在同一个位置删过 `whats_new.*` 那一块，git 当成「一边删、一边改」：三个语言各补上上游新加的三条星标文案；法语上游没有加，本分支补了。`llms.txt` 和 `index.html` 的工具数改成 49，安装说明保留本分支的写法。`sqlite-reader.test.js` 两边都在文件末尾加了测试，都留着。上游又动过的「更新内容」弹窗文件和 1.5.58、1.5.59 的说明（`whats-new/*.json`）照第五次的做法再删一次，上游其它语言的五个 README 也不带进来。

第七次是 2026-12-25 的 v1.5.59 → v1.5.67，按「只取新增、不照搬」做的：上游八个版本里新加的、和本分支已有做法不重复的才带进来。带进来的：年度回顾（Wrapped）做成一页年鉴（`wrapped` 的聚合器、徽章、海报和年鉴 HTML、仪表盘的 `WrappedPage`、`WrappedBanner`、`WrappedLink`、`use-wrapped-report`、`wrapped-cloud`、`wrapped-year` 等）、一批新模型的计价（curated overrides、matcher、index 和 cloudflare 的五个 edge patch）、Command Code 的月度额度窗口（`usage-limits-provider-specs`、`commandcode-limits`、`use-limits-display-prefs`、`use-usage-limits`）、上游的修复（同步视图选择器、`owner_synced` 冷却、限额恢复时的存储写入、Wrapped 关闭状态的持久化、已加星时 GitHub 图标、玻璃控件的弹层、#1313、#1305、#1293、#1242、#1128、#1287、豆包 keychain 单飞与冷却、401/402/403 清缓存）、性能（计价和时区键、运行时 HTML 记忆化；会话不再重新解析没变化的记录）、macOS 菜单栏的 Core Animation 图标。没带进来的：上游的「更新内容」弹窗和 1.5.6x 说明（本分支有自己的）；上游对根目录文档（README、CONTRIBUTING、ROADMAP、CHANGELOG）的修改；官方云运营方面的 cloudflare 文件（83 个）；上游给官方云新加的私密分享（`SharedWrappedPage`、`wrapped-links`、`wrapped-snapshot` 和对应的新建函数、表），它要在实例上新建函数和表，这一版先用实例已有的函数；上游会自动弹出的 `WrappedAnnouncement`（按本分支的规矩网页不自己弹窗，只留它的四条文案键进 `copy.csv` 和六个语言的 `dashboard.json`，`wrapped-entry.test.js` 要这四条）；液态玻璃 kit（`vendor/components/liquid-glass/glass-popup.tsx`）恢复成本分支原来那一份——上游对它的改动（`data-glass-fill` 触发器在合上的样子）没有带进来。macOS、Linux、Windows 三个应用目录里本分支改过的 25 个文件，改动和同步前一样（`compare-apps-delta` 对过：25/25）。上游新增的 30 个根目录测试文件也按 `desktop/test/` 落位了。全量 Node 测试在这台机器上会在 Claude 限额那组失败——会话里设了 `ANTHROPIC_BASE_URL` 时 `claude-backend` 的 `readCustomBackend` 会把 Claude 当成自定义后端，跑 `usage-limits` 那几个文件前要 `unset ANTHROPIC_BASE_URL`；`local-device-token-cache` 在并行全量跑时 15 秒超时，单个文件跑就过。

第四次漏过一处，到 GitHub 上的 macOS 测试才报出来：`CodexLimits` 里 `accountKey` 声明了两次——本分支为 #1110 加过，上游后来也加了，合并时两处都留下了——另有两个测试文件还留着本分支的测试，它们调用的接口已被上游的实现取代。所以：macOS 和 Linux 应用的源码（Swift、Rust）在这台 Windows 电脑上编译不了，只有 GitHub 上只跑测试的那次构建能编译它们，每次同步之后先推分支、跑一次它，再做别的；再把这两个应用目录下的每个文件和上游的同名文件比一遍（本分支在那里只改自己的仓库地址），不一样的逐个说明是什么。

### 路线图和更新日志

发布说明只写一次，写在仓库根目录的 [CHANGELOG.md](CHANGELOG.md) 里；[ROADMAP.md](ROADMAP.md) 说接下来要做什么。这两份文件随安装包内置，应用里的「更新内容」和「关于」读的就是它们。

- **开始做一项之前**，在 `ROADMAP.md`「下一个版本」的表里记一行，状态写「进行中」；做完改成「已完成，等发布」。中文和英文两半都要改，状态只用这三种词。
- **合入 `main` 的每一条用户看得见的改动**，都在 `CHANGELOG.md` 的「未发布」一节里记一笔，放在「新增 / 改进 / 修复」对应的组下面，中文一半和英文一半各一条。仪表盘的更新内容页按这三组归纳，没有分组的小标题时它只能按字面猜。
- **发版时**，把「未发布」的标题改成 `## [版本号] — 日期 · 上游 vX.Y.Z`，在标题下面加一行 `发布页 / Release page: <地址>`；删掉 `ROADMAP.md` 里「已完成，等发布」的行，把「现在的版本」改成新版本号。
- **检查和生成**：`node scripts/ops/changelog.cjs check` 检查结构，`npm test` 会跑这个检查；`node scripts/ops/changelog.cjs release-body <版本号>` 输出这一版的 Release 正文，下载表里的大小由上传脚本填。不要再手写发布说明。

### 发布 Windows 版

DuneTally（砂记）自 3.0.0 起使用独立品牌。应用版本取自 `desktop/FORK_VERSION`，服务端独立读取 `server/VERSION` 和 `server/RELEASE_DATE`。两边使用三段式版本号，各自按变更范围递增。`desktop/package.json` 和同步管理的文件记录基础引擎版本，便于跟进维护更新。

**版本号按顺序走，不跳号。** 发布时用紧接着上一个已发布版本的号码：末位加 1，按上面的规则该升中位或首位时就进位。一个号码哪怕已经打过测试包，或者只部署过在线版，也照它发布，不因为测试包先用过这个号码就跳到下一个；测试包比正式版旧时，持有人装上正式版就好。要跳过某个号码，由仓库的主人决定，发版时不自行定。（2026-12-14 定下：此前 2.2.3 只出过测试包，发布时把 2.2.3 和之后的改动并成了一版 v2.2.4，号码从 v2.2.2 直接跳到了 v2.2.4。）

分支的第一个版本 `1.5.29-fork.1` 用的是「上游版本 + `-fork.N`」的写法。更新器仍然认得它，并且把它之后的任何发布都视为更新。所以新的版本号必须保持在 `2.0.0` 或以上，发布脚本会检查这一点。

从 `2.0.0` 起也是安装向导区分社区版和官方版的依据：它读已装版本的号码，不低于 `2.0.0` 的就算社区版。官方版目前还在 `1.x`；如果哪天官方版的号码越过了 `2.0.0`，`TokenTracker.iss` 里的 `FirstCommunityVersion` 要跟着改。

先提交所有改动，改好 `FORK_VERSION`，然后在 `desktop/` 下运行：

```powershell
powershell -ExecutionPolicy Bypass -File TokenTrackerWin\scripts\build-fork-release.ps1
```

脚本会跑测试和校验、构建界面、打包 Node 运行时和 CLI、发布、确认打出来的程序版本正确且带着分支的标识、生成压缩包、安装包和校验文件，放在 `TokenTrackerWin\installer\Output\<版本号>\`。它只负责构建，不打标签也不发布。需要本机装有 .NET 8 SDK 和 Inno Setup 6。

2.2.13 把 npm 自动生成的 `node_modules/.package-lock.json` 放进小包，随本地服务更新。给 2.2.11 和 2.2.12 打这个过渡包时，从校验通过的 2.2.12 便携版中取出 `TokenTracker.runtime.json`，在构建命令后加 `-PreviousRuntimeManifest <该文件的路径>`。小包按旧清单命名，安装后写入新的清单。其余运行文件有任何增删或内容变化，构建就会停止。日常发布使用默认命令即可。

推送 `main` 和标签 `v<版本号>`，用 `node scripts/ops/changelog.cjs release-body <版本号>` 生成发布说明。将 Windows 输出目录内 5 个安装或更新文件及 `SHA256SUMS` 一并上传，核对远端摘要后发布。追加其他平台的包时，保留 Windows 的 5 条记录。

| Windows 文件 | 用途 |
| --- | --- |
| `DuneTally-Setup.exe` 和 `DuneTally-win-x64.zip` | 桌面安装程序与便携版 |
| `TokenTracker-Setup.exe` | 与安装程序逐字节一致，供已安装的 2.x 更新器识别 |
| `TokenTracker-Dashboard-<host>.zip` | 托盘、CLI 和运行环境兼容时，只换网页资源。用户确认后刷新仪表盘、宠物和额度窗口 |
| `TokenTracker-Update-<runtime>.exe` | 已安装的运行环境一致时，更新桌面程序、CLI 和网页，仍须重启。只供更新器使用 |
| `SHA256SUMS` | 5 个文件的校验值。更新器按原始文件名发现兼容包 |

首次升级到支持小包的版本，仍需完整安装一次。之后 Windows 社区版从 GitHub 同一渠道更新，按上表匹配，不依赖上一版的压缩包。打包脚本按实际文件生成运行环境清单，按桌面程序源码、CLI 和运行环境生成界面兼容标识。更新器在下载前和应用前校验要复用的本机文件。切换渠道、使用镜像或缺少匹配的小包时取完整安装包。

热更新会把网页解压到 `EmbeddedServer/tokentracker/dashboard/hot/` 的新目录，验证入口后原子替换同级的 `dashboard/active.json`。原始 `dist` 保留。若界面异常，退出程序，移走 `active.json` 后重新打开即可恢复随程序安装的界面。程序版本和 Windows 安装记录在下次运行安装器时更新。

发布说明的格式是固定的，因为仪表盘会读它：中英双语，中文在前，单独一行 `---` 分隔，英文在后；开头的引用块写明两种语言的位置。设置里的「更新内容」弹窗按界面语言只显示对应的一半，能渲染标题、段落、列表、表格、代码块和链接；别的内容按文字原样显示。这个格式由 `CHANGELOG.md` 的结构和 `release-body` 保证，手工写的内容只要进了更新日志，就自动符合。

弹窗会先给说明做摘要：一个版本的变化写在「这一版有什么」一节里，用「新增 / 改进 / 修复」三个小标题分组（英文是 Added / Improved / Fixed），弹窗就照这三组归纳，每组最多十条。没有这些小标题时，弹窗只取这一节里的条目，按字面意思粗略归类。

### 发布 macOS 和 Linux 版

发版前可选 `only=preview`，填写与 `desktop/FORK_VERSION` 一致的预期版本（例如 `v3.0.0`）。它从工作流启动时的提交构建，产物仅保存在 Actions 的 `preview-<sha>-*` 下。创建正式版本时仍需使用标签重新构建。

使用 `DuneTally.dmg` 和 `DuneTally-linux-x86_64.{AppImage,deb,rpm}`。同时保留旧版更新所需的 `TokenTrackerBar.dmg` 副本，校验表中列出两份 DMG 的相同摘要。

这两个平台需要 macOS/Xcode 和 Linux 的工具链，本机没有，所以在 GitHub 上构建：`.github/workflows/fork-build-mac-linux.yml` 从**已有的发布标签**取源码（标签处的 `desktop/FORK_VERSION` 必须和标签一致），不改任何源码。构建时把分支的版本号传进去（macOS 用 `MARKETING_VERSION`，Linux 用合并进 Tauri 的配置），并让网页面板指向本分支的发布。上游的版本号文件原样保留。

先推送 `main` 和标签，再触发。没有 `gh` 时用接口：

```bash
curl -sS -X POST \
  -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/LceAn/DuneTally/actions/workflows/fork-build-mac-linux.yml/dispatches \
  --data '{"ref":"main","inputs":{"tag":"v<版本号>","run_tests":true,"only":"all"}}'
```

`run_tests` 让两个平台的测试和构建一起跑；`only` 可以只重打一个平台（`macos` 或 `linux`），检查失败重跑时用得上，省得把成功的那一边再跑一遍。`only` 填 `tests` 时只跑两个平台的测试，什么都不构建；这时可以再给 `ref`（分支或提交），测试检出它而不是标签，`tag` 仍填 `desktop/FORK_VERSION` 在那里写的版本号。发布前想在两个平台上试一个修复，就这样跑。

GitHub 的 arm64 macOS 机器很紧张：排队约 15 分钟还没分到机器的任务会被平台直接取消，说明栏写的是 `The job was not acquired by Runner of type hosted even after multiple attempts`。这种取消不是构建出错，把同一个平台重跑一次就行。一直排不到时，把 `macos_runner` 填成 `macos-26-intel` 再触发（配 `only` 为 `macos`，只重打这一个平台）：Intel 的机器是同一个 macOS 26、同一个 Xcode 26，通用安装包的构建和检查都一样，上游自己的 `release-dmg.yml` 给的也是这两个选项。流程的定义取自 `main`（触发时 `ref` 指的地方），构建的源码取自标签，所以这个选项要在 `main` 上才有。2026-12-17 发布 v2.2.5 时，arm64 的构建任务连续六次在排队 15 分钟后被取消，换成 Intel 的机器后排到就构建成功了。

流程只产出构建产物，不发布：在 Actions 页面该次运行的 Artifacts 里，`fork-v<版本号>-macos` 和 `fork-v<版本号>-linux`，保留 14 天。两个测试任务不阻塞构建，要单独看结论。每个构建任务自己会解包核对版本、签名和内容，并从打好的包里启动内置服务；下载之后再用 `BUILD-INFO.txt` 里的摘要核对文件，然后上传到同一个 Release，按文件名排序重写 `SHA256SUMS`，更新发布说明的下载表，最后从公开地址下载回来核对一遍。

测试任务里的各项检查各自独立运行，一项失败不会跳过后面的。包平时挂在草稿 Release 上；如果 Release 因为构建被 GitHub 暂停而先发了、之后才补包，用 `fork-attach-release-packages.yml` 并把 `published` 打开，它会把包加到已经公开的那个 Release 上。

已知限制：Linux 版不检查更新，有新版本时要手动下载安装包。macOS 版自带的更新检查从 2.2.1 起连的是本分支的发布，地址在 `desktop/TokenTrackerBar/TokenTrackerBar/Services/UpdateReleaseClient.swift`，改地址时同步改 `UpdateReleaseClientTests.swift` 里的常量；2.2.0 及更早的 macOS 版连的还是上游，要手动下载一次 DMG。三个平台的仪表盘都会提示本分支的新版本：有新版本时，侧边栏出现一颗绿色的「更新」圆钮（「社区版 V1」样式里是带版本号的那一块），点开是更新内容。

---

## English

### Repository layout

```
desktop/   the desktop app: everything that runs on the user's machine
server/    the server: the cloud you can deploy yourself; see server/README.en.md
```

`desktop/` holds one npm package and the hosts for three platforms:

| Path | Contents |
| --- | --- |
| `package.json`, `src/`, `bin/` | the npm package `tokentracker-cli`: local collection, the local server, the CLI |
| `dashboard/` | the dashboard UI (React + Vite) |
| `TokenTrackerWin/`, `TokenTrackerWin.Tests/` | the Windows tray app (.NET 8) and its tests |
| `TokenTrackerBar/` | the macOS menu bar app (Swift) |
| `TokenTrackerLinux/` | the Linux tray app (Tauri) |
| `test/`, `scripts/` | tests, validators and build scripts |
| `docs/` | upstream's internal documents |
| `CLAUDE.md` | project notes written for AI coding tools; useful for people too |
| `LICENSE`, `THIRD_PARTY_NOTICES.md` | the npm package's license files. Build scripts read them from the package root; `LICENSE` is identical to the copy at the repository root, and an upstream change to it has to reach both |

`.github/workflows/` holds two kinds of workflows. `fork-build-mac-linux.yml` is the fork's own and builds the macOS and Linux installers on GitHub; see "Releasing the macOS and Linux builds" below. The other 11 are the release and operations workflows inherited from upstream: they target the original author's accounts and infrastructure, their paths still follow upstream's layout, and they cannot run in this fork, so each has been disabled in the repository's Actions settings. After every upstream sync, look at the Actions page: a workflow file upstream added is enabled by default and has to be disabled by hand. Otherwise its scheduled jobs run for nothing, and after enough of them GitHub disables Actions for the whole repository (it happened in October 2026; recovering needs the repository owner to click "Enable workflows" on the Actions page).

### Development setup

Node.js 20 or newer.

```bash
cd desktop
npm ci
npm --prefix dashboard ci
```

Building the Windows app also needs the .NET 8 SDK; macOS needs Xcode and xcodegen; Linux needs Rust and Tauri's dependencies. See the README in each directory.

### Everyday commands

Run these from `desktop/`:

```bash
npm test                                   # root test suite
node --test test/<name>.test.js            # one test file
npm run validate:copy                      # copy registry completeness
npm run validate:locale                    # locale coverage
npm run validate:ui-hardcode               # no hardcoded UI strings
npm run validate:guardrails                # architecture guardrails
npm run validate:versions                  # version files agree
node scripts/ops/changelog.cjs check        # the changelog's structure (the roadmap's is checked by test/roadmap.test.js)
npm --prefix dashboard run test            # dashboard tests
npm --prefix dashboard run build           # build the dashboard to dashboard/dist/
npm run dashboard:dev                      # dashboard dev server
node bin/tracker.js serve --no-sync        # local dashboard server
dotnet test TokenTrackerWin.Tests/TokenTrackerWin.Tests.csproj -c Release   # Windows tests
```

About the tests:

- `npm test` is upstream's full suite. A few dozen of its tests cannot pass on Windows, and they fail the same way on pristine upstream: some need a database, symbolic links or the macOS toolchain; some are sensitive to timing, to file-write speed, or to other software installed on the machine. To tell whether you broke something, compare the **list of failing tests** before and after your change, not the number. When in doubt, run the same test on a pristine checkout of upstream and compare.
- On Windows, when writes to the `%TEMP%` drive are slow (for example because security software scans every new file), tests with a time budget can time out. Point the test scratch space at a faster drive by setting the `TMP` and `TEMP` environment variables before the run.
- Two upstream rules: user-visible text lives in `dashboard/src/content/copy.csv`, never in a component; `zh` and `zh-TW` coverage must be 100%.

### Building the hosted instance's dashboard

`server/README.en.md` is the generic deployment guide. This fork's own instance (token.lcean.com) is built with the command below. All three variables matter — especially `VITE_INSFORGE_BASE_URL`: without it the dashboard falls back to the official cloud and reads somebody else's data after sign-in.

```bash
cd desktop
VITE_INSFORGE_BASE_URL=https://token-api.lcean.com \
VITE_INSFORGE_ANON_KEY=anon_79c2466a4c5e1056782103762bd223554bf33be1 \
VITE_TOKENTRACKER_SITE_URL=https://token.lcean.com \
npm --prefix dashboard run build
```

The anon key is the instance's public credential and already ships in the page source; it is not a secret. The output is `dashboard/dist/`; copy the whole directory to the web root. Rebuild after changing anything under `public/`, the meta rows in `copy.csv`, or the repository URLs in `config.ts`.

### The theme format

A theme is one piece of `tt-theme/v1` JSON. The fields and their ranges are whatever `dashboard/src/lib/theme/schema.ts` says, and the checking is there too: what is not a theme, a colour written wrong, words too close to their background to be read are refused on import, each with its reason. The five that come with the app are under `dashboard/src/content/themes/`, listed by `built-ins.js`. The "How a theme is made" on the site's `/themes` page is the same description written for visitors; change both together. A few rules hold when working here:

- **Without a theme the interface is exactly what it was before themes.** The palette classes are written `rgb(var(--tt-rgb-…) / <alpha-value>)`, and each variable's fallback is the colour the style sheet had; `tokens.test.ts` pins those fallbacks one by one. This has to stay true through any change to the palette in `tailwind.config.cjs` or to how `lib/theme/tokens.ts` grows a theme into variables.
- **`glass.controls` is written on export and not read on wear.** Whether the controls are liquid glass is the appearance's own setting (`tokentracker-appearance`), which reached the native hosts before themes did; wearing a theme does not change it. A theme given out carries the switch's value only so that the file says what it was made with. Do not have a theme move the switch.
- **Only the themes that come with the app can be unlocked by an achievement.** A theme's `unlock` — a badge and the tier of it — is read for the themes `built-ins.js` lists, by `dashboard/src/ui/theme/unlock.js`. To put one of them behind a badge, or to take it out, change its JSON. In a theme pasted in, brought from a file or made on the Theme page the field does nothing, and it should stay that way: it is a reward this fork gives with its themes, not a lock anybody can put on somebody's page.
- **Colours that mean something do not follow a theme.** Success, warning and error, each provider's colours, and the charts and the heatmap stay as they are; `tokens.test.ts` pins this too. To recolour them, go through their own settings, not the theme's variables.
- **The liquid glass kit from upstream is not modified.** `dashboard/vendor/components/liquid-glass` is distributed under terms that require it as it is. What the fork does with glass is in files of its own: `ui/components/GlassControls.jsx` (the controls), `ui/foundation/surface-glass.css` (cards and panels), `lib/theme/look.ts` (how the settings are kept and written as variables).
- **Copy is registered as everywhere else.** Every sentence of the Theme page, of importing and exporting a theme, and of `/themes` is in `copy.csv`, with `zh` and `zh-TW` — and, in this fork, `ja`, `ko`, `de` and `fr`.

### Commit conventions

- Commit messages are in English, with the prefixes `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `ci:`.
- Commits that exist only in this fork carry a `(fork)` scope, for example `feat(fork): …`, so they are easy to tell from upstream's commits.
- Keep feature changes in a form that can be submitted upstream as a PR.

### Weekly sync from upstream

Refresh the original navigation view from `desktop/` with `node scripts/sync-official-sidebar.cjs <upstream-commit>` after fetching that commit. Repeat with `--check` to verify. The brand, update endpoints, page permissions and local preferences stay in the DuneTally shell.

Assuming `upstream` is the original repository and `origin` is this fork:

```bash
git fetch upstream main
git switch main
git -c merge.renameLimit=30000 -c merge.directoryRenames=true merge --no-ff upstream/main -m "chore(fork): sync upstream vX.Y.Z"
```

The directories moved into `desktop/` and `server/` as whole units and kept their internal layout, so git follows the renames and lands upstream's changes, and its new files, in the new places by itself. `merge.directoryRenames=true` accepts those new locations outright; without it git marks every new file as a conflict for you to confirm, although nothing in the content conflicts.

After the merge, look at the repository root: additions upstream made there are not moved automatically. Move the ones that belong to the npm package into `desktop/` with `git mv`, and the ones that belong to the server into `server/`. Then verify:

```bash
cd desktop
npm run validate:copy && npm run validate:locale && npm run validate:ui-hardcode && npm run validate:versions
npm --prefix dashboard run test && npm --prefix dashboard run build
dotnet test TokenTrackerWin.Tests/TokenTrackerWin.Tests.csproj -c Release
```

When there are conflicts:

1. `README.md`, `README.en.md`, `CONTRIBUTING.md`, `FORK.md`, `ROADMAP.md`, `CHANGELOG.md`, `server/README*.md`, `desktop/README.md` and `docs/readme/` (the pictures the two READMEs show) are this fork's own documents. Keep the fork's version; upstream's README changes do not need to come across.
2. In the files below, this fork changed only paths. Keep the fork's path spelling and take upstream's other changes:
   - the 8 tests under `desktop/test/` that read `.github/workflows/`;
   - the 28 or so files under `desktop/test/` and `desktop/scripts/` that read `server/migrations/`;
   - the 3 files under `desktop/test/` that call into `server/self-host/`;
   - `manifest.cjs`, `build-functions.cjs` and `acceptance.cjs` under `server/self-host/` (in `manifest.cjs`, keep the `readMigration` and `readOwn` spelling);
   - the dozen or so files under `server/cloudflare/worker/` that import from `desktop/`;
   - the cross-folder links in `server/docs/` and `desktop/docs/`;
   - `.gitignore` and `.github/dependabot.yml`.
3. `TokenTracker.iss`, `make-wizard-images.ps1` and `wizard-community*.png` under `desktop/TokenTrackerWin/installer/` are this fork's own setup wizard (it introduces the community edition, recognises the installed version, and asks a running app to quit). Keep the fork's version; carry upstream's functional changes to the installer across by hand.

4. A fix this fork proposed upstream has been merged there in a re-authored form, so the file now has a version on each side. Upstream's is the one its maintainer settled on: take the whole file from upstream, after checking that nothing else of the fork's is in it (a diff against upstream's file tells).

5. The sidebar: the community edition's two layouts are in `desktop/dashboard/src/ui/components/CommunitySidebar.jsx` and `SidebarBrand.jsx`, files of their own (V2 is the default and V1 is the look of 2.2.2–2.2.4; one component, told apart by its `earlier` prop). This fork added only four things to the original `Sidebar.jsx`: an `import` line, two places where `<SidebarBody` became `<LayoutSidebarBody`, the `<TopBarBrand />` of the phone's top bar, and the `export { … }` line at the end. Two things more are defined in that file: the update button (`UpdatesPill`, shared by both layouts, which this fork made a round button without the version) and the versioned pill (`UpdateVersionPill`, used by V1 alone from 2.2.5 on). A sync brings upstream's changes to `Sidebar.jsx` in as usual; do not write the community layout back into that file. If upstream changed how the navigation list, the collapse control or the drawer's close button is written, the three tests in `CommunitySidebar.test.jsx` that compare wording fail: copy upstream's new wording to the matching place in `CommunitySidebar.jsx`.

6. When this fork and upstream have each done the same thing, take upstream's: the whole of its implementation replaces the fork's, and the tests and copy written for the fork's go with it; tests of two opposite rules cannot both stay. Before the merge commit, compare every file that conflicted with upstream's version (`git diff --no-index`), and confirm line by line that a line upstream has and the result lacks was left out on purpose.

The first sync after the restructure was v1.5.29 → v1.5.34 on 2026-11-28. All 98 of upstream's changes landed by themselves, its 13 new files went into `desktop/`, and the only conflict was `server/self-host/manifest.cjs`.

The second was v1.5.34 → v1.5.42 on 2026-12-05. The Cursor export diagnostics and the pi pricing by backend were taken from upstream as in rule 4; `TokenTrackerWin/Program.cs` and `TrayApplicationContext.cs` had gained different features on the two sides (the fork's `--quit`, upstream's Silent Start) and were combined by hand, keeping both.

The third was v1.5.42 → v1.5.44 on 2026-12-10. French is a catalog loaded on request like the other four (`copy-catalogs/fr.js`); what the fork added on its own has no French yet and falls back to English. The path by which `minimax-m4-pricing.test.js` reads the Worker was changed to the one under `server/`, as in rule 2.

The fourth was v1.5.44 → v1.5.56 on 2026-12-15, with 80 files in conflict. Four things had been done on each side — the filter by time (#1073), several Codex accounts (#1163), Qoder files that cannot be read (#1242) and the connection test (#1084) — and upstream's was taken in all four, as in rule 6. Upstream added its Liquid Glass controls (`liquid-glass/`) at the root of the npm package; after the merge they were moved under `desktop/dashboard/vendor/components/`. A full test run is compared with the one from before the sync by test title and not by line number (lines move); on a computer that has those tools installed, some of upstream's tests count the real data under `%APPDATA%`, so a test has to point `APPDATA` and `LOCALAPPDATA` at its temporary folder too.

The fifth was v1.5.56 → v1.5.57 on 2026-12-16, with 7 files in conflict: `README.md`, the Windows `Program.cs`, `TrayApplicationContext.cs` and `UpdateChecker.cs`, the dashboard's `App.jsx` and `ui/components/index.js`, and `AppearanceSection.test.jsx`. Upstream's What's New dialog (`WhatsNewModal`, `SidebarUpdatePill`) and the 1.5.x release notes built into the package did not come over — this fork has its own updates dialog, and the notes of every version under About → Updates — so `App.jsx` and `index.js` keep the fork's structure, and the files upstream wrote for it went with their 24 copy rows; the local API's service that reads release notes (`src/lib/whats-new.js`) and its tests stay, and the dialog's "Open dashboard after updates" switch came into the Windows app and About → Updates. The three Windows C# files had gained different things on the two sides (the fork's update settings, upstream's switch) and were combined by hand, keeping both.

The sixth was v1.5.57 → v1.5.59 on 2026-12-18, with 18 files in conflict, all of the kinds below. Upstream brought the star count and the starring into one hook (`useGithubStar`) that can star the repository from the dashboard, but the local starring service knows the original project's repository alone; `StarPill` in `Sidebar.jsx` and `HeaderGithubStar.jsx` take upstream's implementation with this fork's repository (`RELEASE_REPO`) as the default, and a click still opens this fork's repository page. Upstream's new test of the button (`HeaderGithubStar.test.jsx`) names the original project's repository, so every render in it passes `repo`; the default on this fork is tested in `HeaderGithubStar.fork.test.jsx`. The copy table of `CommunitySidebar.test.jsx` gains `shared.github.star_aria`, which the pill reads now. In `de`, `ja` and `ko` `core.json` upstream appended at the end of the file, where this fork had deleted the `whats_new.*` block, so git saw one side deleting and the other modifying: the three star strings upstream added go into each of the three, and into French too, which upstream left without them. `llms.txt` and `index.html` say 49 tools, with this fork's install sentence kept. `sqlite-reader.test.js` had tests appended at its end on both sides; both stay. The What's New files upstream touched again, and its 1.5.58 and 1.5.59 notes (`whats-new/*.json`), go out as at the fifth sync, and so do upstream's five READMEs in other languages.

The seventh was v1.5.59 → v1.5.67 on 2026-12-25, done as "take what is new, not what the fork already has": of the eight upstream versions only the additions that this fork does not already do another way came in. Taken: the annual review (Wrapped) as a yearbook page (the wrapped aggregator, awards, poster and yearbook HTML under `src/lib/wrapped*`, the dashboard's `WrappedPage`, `WrappedBanner`, `WrappedLink`, `use-wrapped-report`, `wrapped-cloud`, `wrapped-year` and the rest), the pricing for a batch of new models (curated overrides, matcher, index and the five Cloudflare edge patches), Command Code's monthly credit window (`usage-limits-provider-specs`, `commandcode-limits`, `use-limits-display-prefs`, `use-usage-limits`), upstream's fixes (the sync view selector, the `owner_synced` cooldown, storage writes while quota recovers, persisting Wrapped dismissals, the GitHub icon when starred, the glass-control popups, #1313, #1305, #1293, #1242, #1128, #1287, the Doubao keychain single-flight and cooldown, cache clearing on 401/402/403), the performance work (pricing and time-zone keys and the runtime HTML memoized; sessions stop re-parsing unchanged transcripts) and the Core Animation menu-bar icon on macOS. Not taken: upstream's What's new dialog and its 1.5.6x notes (the fork has its own); upstream's edits to the root docs (README, CONTRIBUTING, ROADMAP, CHANGELOG); upstream's Cloudflare files for running the official cloud (83 files); the private recap sharing upstream built for the official cloud (`SharedWrappedPage`, `wrapped-links`, `wrapped-snapshot` and the new functions and tables they need), which would need new functions and tables on the instance — this version uses the functions the instance already has; upstream's auto-opening `WrappedAnnouncement` (by the fork's rule the web page never opens a sheet by itself; only its four copy keys went into `copy.csv` and the six `dashboard.json` files, which `wrapped-entry.test.js` asks for); and the liquid-glass kit (`vendor/components/liquid-glass/glass-popup.tsx`) was put back as the fork had it — upstream's change to it (how a `data-glass-fill` trigger looks while shut) did not come along. The 25 app files the fork changed under macOS, Linux and Windows differ from upstream exactly as before the sync (checked with `compare-apps-delta`: 25 of 25). Upstream's 30 new root test files landed in `desktop/test/`. On this machine the full Node run fails in the Claude limits group when the session sets `ANTHROPIC_BASE_URL`: `readCustomBackend` in `claude-backend` then takes Claude for a custom backend, so `unset ANTHROPIC_BASE_URL` before running `usage-limits` and its neighbours; `local-device-token-cache` times out at 15 seconds in the parallel full run and passes on its own.

The fourth let one slip through, and only the macOS tests on GitHub reported it: `accountKey` was declared twice in `CodexLimits` — the fork had added it for #1110, upstream added it later, and the merge kept both — and two test files still held tests of the fork's that called an interface upstream's implementation had replaced. So: the sources of the macOS and Linux apps (Swift, Rust) cannot be compiled on this Windows machine, and only the tests-only build on GitHub compiles them; after every sync, push the branch and run it before anything else. Then compare every file under those two apps with upstream's file of the same name (the fork changes only its own repository addresses there), and say what each difference is.

### Roadmap and changelog

The release notes are written once, in [CHANGELOG.md](CHANGELOG.md) at the repository root; [ROADMAP.md](ROADMAP.md) says what comes next. Both ship inside the app, and its What's new page and its About page read them.

- **Before starting an item**, add a row to the "Next version" table in `ROADMAP.md` with the state In progress; when it is done, change it to Done, waiting for release. Change both halves, and use only those three states.
- **Every change a user can see that lands on `main`** gets a line under Unreleased in `CHANGELOG.md`, in the group it belongs to (Added, Improved or Fixed), one in the Chinese half and one in the English half. The dashboard's What's new page summarizes by these three groups; without the group headings it can only guess from the wording.
- **When releasing**, turn the Unreleased heading into `## [version] — date · 上游 vX.Y.Z` and add a `发布页 / Release page: <address>` line under it; drop the rows marked Done, waiting for release from `ROADMAP.md`, and set its current version to the new one.
- **Check and generate**: `node scripts/ops/changelog.cjs check` checks the structure, and `npm test` runs that check; `node scripts/ops/changelog.cjs release-body <version>` prints a version's Release body, leaving the download table's sizes for whatever uploads the files. Do not write release notes by hand.

### Releasing the Windows build

DuneTally starts at 3.0.0. The desktop reads `desktop/FORK_VERSION`. DuneTally Server reads `server/VERSION` and `server/RELEASE_DATE`. These application versions advance independently. The synchronized engine files, including `desktop/package.json`, retain the base engine version for maintenance merges.

**The numbers go in order, and none is skipped.** A release takes the number right after the last one published: the last part plus one, carried into the middle or first part where the rule above says so. A number is published as itself even when a test build, or only the hosted web page, has worn it before; it is not jumped over for that, and whoever holds the older test build installs the release. Skipping a number is the owner of the repository's decision, and is not made at release time. (Set down on 2026-12-14: until then 2.2.3 had been a test build only, and the release folded 2.2.3 and what came after into v2.2.4, so the number went from v2.2.2 straight to v2.2.4.)

The fork's first release, `1.5.29-fork.1`, was numbered after upstream. The updater still recognises it and treats every release published since as an update. New versions therefore have to stay at `2.0.0` or above; the release script checks this.

From `2.0.0` on, the number is also how the setup wizard tells the community edition from the official release: it reads the installed version's number, and anything at or above `2.0.0` is the community edition. The official release is still on `1.x`; should its number ever cross `2.0.0`, `FirstCommunityVersion` in `TokenTracker.iss` has to move with it.

Commit everything, set `FORK_VERSION`, then run from `desktop/`:

```powershell
powershell -ExecutionPolicy Bypass -File TokenTrackerWin\scripts\build-fork-release.ps1
```

The script runs the tests and validators, builds the dashboard, bundles the Node runtime and the CLI, publishes, confirms that the built app reports the right version and carries the fork's marker, and writes the zip, the installer and the checksums to `TokenTrackerWin\installer\Output\<version>\`. It only builds: it does not tag or publish. It needs the .NET 8 SDK and Inno Setup 6.

Starting with 2.2.13, npm’s generated `node_modules/.package-lock.json` ships with the CLI. To build the transition package for 2.2.11 and 2.2.12, extract `TokenTracker.runtime.json` from the verified 2.2.12 portable zip and pass `-PreviousRuntimeManifest <path>` to the build script. The installer targets the old manifest and writes the new one. The build stops if any other runtime file was added, removed or changed. Subsequent releases use the default command.

Push `main` and `v<version>`. Generate notes with `node scripts/ops/changelog.cjs release-body <version>`. Upload the five Windows artifacts and `SHA256SUMS` together and verify the remote digests before publishing. Retain all five Windows checksum entries when adding other platforms.

Publish `DuneTally-Setup.exe` and `DuneTally-win-x64.zip` for manual downloads. Preserve the identical `TokenTracker-Setup.exe` alias for installed 2.x clients. The updater verifies both of the following packages against `SHA256SUMS` and the installed files.

- `TokenTracker-Dashboard-<host>.zip` refreshes the dashboard, pet and quota views when the native sources, CLI and runtimes match. The updater extracts a fresh directory under `EmbeddedServer/tokentracker/dashboard/hot/` and atomically switches `dashboard/active.json`. To restore the bundled UI, quit, move that pointer aside and reopen. The native binary and Windows installation record keep their original version until the next installer runs.
- `TokenTracker-Update-<runtime>.exe` replaces the native app, CLI and dashboard on restart when the installed runtimes match. The first upgrade to an updater with these manifests, a mirror, a channel switch or an incompatible runtime uses the full installer. Skipping versions needs no intermediate packages.

The release notes have a fixed shape, because the dashboard reads them: Chinese first, a line holding only `---`, then English, with a quotation at the top saying which language is where. The What's new dialog in Settings shows each reader the half in their interface language, and renders headings, paragraphs, lists, tables, code blocks and links; anything else shows as the text it is. The structure of `CHANGELOG.md` and `release-body` guarantee that shape: whatever is written into the changelog already fits.

The dialog summarizes the notes first: a version's changes go in one section, grouped under 新增 / 改进 / 修复 (Added / Improved / Fixed), and the dialog follows those three groups, ten items each at most. Without those headings it takes that section's bullets and sorts them roughly by their wording.

### Releasing the macOS and Linux builds

To test packaging before creating a tag, use `only=preview` with the expected version (e.g. `v3.0.0`). The workflow builds the dispatch commit and stores `preview-<sha>-*` artifacts in Actions. Release artifacts still require a new build from a tag.

Use `DuneTally.dmg` and `DuneTally-linux-x86_64.{AppImage,deb,rpm}`. Keep the identical `TokenTrackerBar.dmg` alias for earlier updates and list both disk images in the checksums.

These two platforms need toolchains this machine does not have (macOS with Xcode, and Linux), so they are built on GitHub: `.github/workflows/fork-build-mac-linux.yml` checks out **an existing release tag** (`desktop/FORK_VERSION` at the tag must match it) and changes no source. The build passes the fork's version in (through `MARKETING_VERSION` on macOS and the merged Tauri config on Linux) and points the dashboard at the fork's releases. Upstream's version files stay as they are.

Push `main` and the tag first, then trigger it. Without `gh`, use the API:

```bash
curl -sS -X POST \
  -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/LceAn/DuneTally/actions/workflows/fork-build-mac-linux.yml/dispatches \
  --data '{"ref":"main","inputs":{"tag":"v<version>","run_tests":true,"only":"all"}}'
```

`run_tests` runs the test suites on both platforms alongside the builds. `only` rebuilds a single platform (`macos` or `linux`), which is what a re-run after a failed check wants, so the side that succeeded is not built again. With `only` set to `tests` nothing is built and only the test suites run; `ref` then names a branch or commit for them to check out instead of the tag, while `tag` stays the version that `desktop/FORK_VERSION` names there. That is how a fix is tried on both platforms before it has a tag.

GitHub's arm64 macOS machines are scarce: a job that gets no machine in about a quarter of an hour is cancelled by the platform, with the annotation `The job was not acquired by Runner of type hosted even after multiple attempts`. That is no fault of the build — run the same platform again. When it keeps happening, set `macos_runner` to `macos-26-intel` and trigger once more (with `only` set to `macos`, to rebuild that platform alone): the Intel machine is the same macOS 26 with the same Xcode 26, builds and checks the universal package the same way, and upstream's own `release-dmg.yml` offers the same two choices. The workflow's definition is read from `main` (wherever the trigger's `ref` points) and the source from the tag, so the input has to be on `main`. On 2026-12-17, releasing v2.2.5, the arm64 build job was cancelled that way six times in a row; on the Intel machine it got a runner at once and built.

The workflow only produces build artifacts; it does not publish. They are under Artifacts on the run's Actions page, as `fork-v<version>-macos` and `fork-v<version>-linux`, kept for 14 days. The two test jobs never block a build, so read their conclusions separately. Each build job unpacks what it made to check the version, the signature and the contents, and starts the bundled server from the finished package. After downloading, check the files against the digests in `BUILD-INFO.txt`, upload them to the same Release, rewrite `SHA256SUMS` in sorted order, update the download table in the release notes, and finally download everything back from the public URLs to compare.

Inside a test job the checks run whatever the ones before them did, so one failure does not skip the rest. The packages normally go onto the draft release; when a release went out before its packages existed because GitHub had paused the builds, `fork-attach-release-packages.yml` with `published` set adds them to the release that is public already.

Known limit: the Linux app does not check for updates, so a new version is downloaded by hand. From 2.2.1 on the macOS app's own update check follows this fork's releases; the addresses are in `desktop/TokenTrackerBar/TokenTrackerBar/Services/UpdateReleaseClient.swift`, and when they change so do the constants in `UpdateReleaseClientTests.swift`. The 2.2.0 and earlier macOS apps still follow upstream and need one DMG downloaded by hand. The dashboard on all three platforms does show this fork's new releases, though: when there is one, a round green update button appears in the sidebar (the mark with the version on it, in the Community V1 layout) and opens the notes.
