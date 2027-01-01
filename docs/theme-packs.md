# 做一套自己的主题

在「主题市场」里选择界面、小组件、菜单栏或桌宠，点一张模板就能开始。预览下方的勾选项决定了下载和分享的内容。点「套用模板」只会替换当前模块，其他部分保留。你可以把喜欢的菜单栏放进自己的主题，也可以只做一只猫。

## 设计一个菜单栏

1. 选「菜单栏」，点「窗边橘猫」。在「第一项」和「第二项」里选择本地日期与时间。只想留一项时，把另一项设为不显示。
2. 试试上下排列、小圆角和磨砂玻璃。横向放两项时还能选分隔符。要给图标单独配色，点强调色旁的色值。
3. 按希望出现的顺序选择 1 到 4 个站内入口。取消一项再选，它就排到最后。只勾选菜单栏时，预览会同时展示展开的快捷入口。
4. 点「固定到网页」，再点浮窗里的菜单栏，打开任意入口。按 Esc 可以收起菜单。打算发给朋友时，选择「链接分享」或「下载主题包」。

下面这个菜单栏可以单独保存为 `cat-menu.json`，然后在「主题市场」点「打开主题文件」。

```json
{
  "schema": "tt-pack/v1",
  "name": "下班前看一眼",
  "menubar": {
    "items": ["date", "clock"],
    "icon": "cat",
    "layout": "inline",
    "skin": "ink",
    "shape": "pill",
    "divider": "dot",
    "accent": "#007069",
    "shortcuts": ["themes", "community", "dashboard"]
  }
}
```

## 做一个专注计时器

1. 在市场选择「小组件」，找到「落日余烬」并点编辑。模板只会带上选中的小组件。
2. 在小组件面板选择专注计时，设为 35 分钟，选圆环显示，再填一个短标题。预览会立即变化。
3. 点击固定到网页，在页面下方开始、暂停或重置计时。也可以切到另一侧、折叠或移除。
4. 下载主题包。换个浏览器打开工坊，导入同一份文件就能继续调整。

下面是一个可以直接保存为 `focus.json` 的小组件。它只会影响小组件。

```json
{
  "schema": "tt-pack/v1",
  "name": "一段安静时间",
  "widget": {
    "kind": "focus",
    "minutes": 35,
    "caption": "读代码",
    "accent": "#08775C",
    "face": "ring",
    "bar": "round",
    "layout": "wide",
    "skin": "glass"
  }
}
```

## 把计时器换成周历或时钟

在「小组件」中选「丁香明信片」，你会得到一张方形周历。换成「本地时间」可以打开秒钟显示。横向布局更适合放在窄边栏，方形布局可以突出日期或时间。

```json
{
  "schema": "tt-pack/v1",
  "name": "本周",
  "widget": {
    "kind": "calendar",
    "layout": "square",
    "skin": "outline",
    "accent": "#6049C2",
    "bar": "round"
  }
}
```

## 画一只像素桌宠

选「桌宠」筛选，编辑「蓝色轨道」。画布有 12 行和 12 列，四支画笔和一块橡皮。用鼠标拖动或轻触单格，键盘可以用方向键移动，空格上色。选择画笔后改颜色，所有用到该画笔的格子都会更新。画错可以撤销。再选静止、漂浮或跳动，试试不同尺寸。

需要搭配计时器时，勾选小组件，再切到对应面板。取消勾选的部分会留在编辑器里，不会进入导出的文件。

```json
{
  "schema": "tt-pack/v1",
  "name": "小夜灯",
  "pet": {
    "size": "medium",
    "character": "byte",
    "botColor": "auto",
    "sprite": {
      "motion": "float",
      "colors": ["#253F49", "#FFCC65", "#FFF4C7", "#77C5B2"],
      "rows": [
        "000001100000",
        "000012210000",
        "000122221000",
        "001233332100",
        "012333333210",
        "012313313210",
        "001233332100",
        "000122221000",
        "000144441000",
        "000144441000",
        "000011110000",
        "000000000000"
      ]
    }
  }
}
```

`0` 是透明，`1` 至 `4` 对应调色板。每行恰好 12 位，至少保留一个有颜色的格子。`character` 让只支持内置桌宠的客户端可以显示兼容形象。

## 调整界面

左侧预览可以切换浅色和深色。先确定文字大小、字体、卡片边缘和层次，再调圆角、透明度与背景。使用精调分别检查浅色与深色文字的可读性。遇到对比度提示，按提示进入有问题的模式，把正文颜色与页面、卡片底色拉开再导出。

```json
{
  "schema": "tt-pack/v1",
  "name": "纸上笔记",
  "description": "大字、细边框和柔和的背景",
  "dashboard": {
    "font": "serif",
    "scale": 105,
    "cards": "flat",
    "edge": "outline",
    "theme": null,
    "look": { "shape": { "radius": 1.15 }, "backdrop": { "kind": "aurora" } }
  }
}
```

## 分享、改作和取回

| 想做什么 | 操作 | 谁能看到 |
| --- | --- | --- |
| 备份，或带到另一台电脑 | 下载主题包，在另一台设备打开文件 | 拿到文件的人 |
| 发给朋友试用 | 选择「链接分享」再复制链接 | 拿到链接的人。链接携带整份所选设计和署名信息，不会列入市场 |
| 让社区找到作品 | 登录后选择「公开分享」，核对署名、说明、来源和所选模块，再确认发布 | 所有访客，可按作者、名称、简介和类型搜索 |
| 只借用一个模块 | 筛选分类后点「改作」或下载。点作品标题可看整套设计 | 自己编辑的副本，另行分享后他人可见 |

打开分享链接时只显示预览。要接着编辑，请点「改作」，工坊会带入原作名称和署名。请确认拥有分享权，保留原作者要求的署名。设计过大或链接被聊天软件截断时，改用文件传递。

登录后可以收藏、举报和管理自己的作品。跳转登录时，同一标签页可恢复 15 分钟内的可分享草稿。登录本身不会发布。作者从「我的作品」撤下后，市场中的作品页会下线。已下载的副本和独立生成的分享链接仍然有效。

## 网页和桌面端的区别

在网页固定小组件、菜单栏和桌宠，仅在这个浏览器保存。单独添加菜单栏会保留已有小组件。点浮窗里的设置按钮能逐个移除，关闭浮窗会清空固定项。时间和周历取自本机，专注计时在当前页面运行，刷新或整页跳转后计时会重置。用量、费用和额度采用示例数据。

DuneTally 3.0.0 可在「设置 → 外观」导入组合包。Windows 会应用支持的桌面小组件和托盘选项。2.2.13 用户可使用「导出配色」生成的 `tt-theme/v1` 文件，在设置的外观页导入。网页固定的工具留在网页内。其他客户端按版本支持的字段导入主题包。徽章解锁适用于客户端内置主题。

## 开发者参考

所有作品共用 `tt-pack/v1`。根对象含 `schema`、`name` 和至少一个模块，另可填写 `author`、`description`、`credit`。标题最多 40，署名 60，说明 140，来源 100。客户端、发布接口和下载使用同一套字段校验。作品只表达数据，脚本、任意 HTML、文件路径和系统命令均无执行入口。

| 模块 | 必填字段 | 可选字段 |
| --- | --- | --- |
| `dashboard` | `font` 选 system、serif、mono。`scale` 为 90 到 120 的整数。`cards` 选 default、flat、raised。`theme` 放配色文件对象或使用 null 并填写 look | `edge` 选 plain、outline、stripe |
| `widget` | `accent` 为 auto 或六位十六进制颜色。`bar` 选 round、square、slim | `kind` 选 quota、clock、focus、calendar。`layout` 选 wide、square。`skin` 选 plain、glass、ink、outline。时钟可设 `seconds` 为 true。`face` 选 bar、segments、ring。`caption` 最长 24。`minutes` 为 5 到 90 的整数。`showReset` 为布尔值 |
| `menubar` | `items` 放两个显示项 | `icon` 选 static、cat、bot、pet、none。`layout` 选 inline、stack。`shape` 选 pill、tile。`divider` 选 rule、dot、space。`skin`、`accent` 同小组件。可自定 `shortcuts` |
| `pet` | `character` 选 clawd、bot、sprout、byte、ember。`size` 选 small、medium、large。`botColor` 选 auto、bleu、turquoise、vert、ambre、rose、violet | `sprite` 提供四个六位颜色、12 行像素和 `motion`。动作选 still、float、hop |

菜单栏的 `items` 支持 `clock`、`date`、`todayTokens`、`todayCost`、`last7dTokens`、`totalTokens`、`totalCost`、`claude5h`、`claude7d`、`codex5h`、`codex7d` 和 `none`。显示项不可重复。两项都是 `none` 时必须保留图标。

`shortcuts` 按显示顺序放 1 到 4 个不同的标识，可选 `dashboard`、`themes`、`community`、`leaderboard`、`service-status`、`self-host`。每项跳转到当前实例对应的页面。

旧格式 `tt-theme/v1` 会作为单独的界面导入。最方便的方式是用工坊导出完整配色作为起点。公开作品限制为 16 KiB，使用紧凑的 UTF-8 JSON 提交。请把带外部图片、内嵌图片或徽章解锁要求的设计保留在本地。

## 社区接口

在当前实例的 API 域名下使用 `/functions/tokentracker-themes`。公开读取可匿名进行。个人筛选与写入使用当前用户的登录令牌，参数中无需提供账号 ID。

- `GET` 返回 `items` 和 `more`，每页最多 12 件，按编号倒序。下一页传 `before` 为上一页最后一项的 id。
- `GET ?q=...` 按名称、署名和说明搜索，最多 64 个字符。`part` 可选 dashboard、widget、menubar、pet。`scope` 可选 mine、starred，需要登录。
- `GET ?id=123` 获取单件公开作品，保留相同的列表响应结构。作品字段含 `id`、`pack`、`publishedAt`、`stars`、`starred`、`mine`。
- `POST` 使用 `application/json`，发布传 `action` 为 publish 和 `pack`。成功返回 201 和作品 id。remove、star、unstar、report 操作需提供 `id`，举报另填 `reason` 为 spam、rights 或 other。
- 请求无效返回 400，登录失效为 401，作品已撤下或不可见为 404，请求格式错误为 415，超过限额为 429。遇到 503 暂存本地文件，待服务恢复后继续。

部署与升级步骤见[Server 安装指南](../server/PACKAGE.md)。社区管理见[安全与运维](../server/SECURITY.md)。
