# TokenTracker 主题包

进入「设置 → 外观 → 主题 → 制作主题包」，勾选要一起保存的部分。界面的玻璃、圆角和背景来自打开工坊时的设置。修改后先看预览，点击「应用所选」才会更改本机。旧版颜色文件仍可单独导入、导出。

打开网站的 `/themes`，从「精选搭配」挑一套主题，或者打开已有的文件。点「精调配色」可以分别编辑浅色和深色模式。点色块选色，或输入十六进制色值。正文和背景、卡片的对比度过低时，工坊会保留草稿并提示调整。有合适的文字色时，点「自动调整文字色」可以直接试用。

勾选预览下方想保留的部分。点「应用所选」会更改当前浏览器的外观。点「下载主题包」可以免登录保存勾选的内容，在支持主题包的客户端打开。使用 2.2.10 桌面版时，勾选「界面」并点击「仅下载配色」，在「设置 → 外观 → 主题」中导入配色文件。

登录后点「公开分享」并确认，作品会出现在这个实例的社区列表。登录跳转期间，当前标签页最多保留 15 分钟的可分享草稿，登录不会自动发布。点击「刷新」可以查看其他人的新作品。作者可撤回作品，之前下载的副本会保留。署名由作者填写，仅供展示。

## tt-pack/v1

```json
{
  "schema": "tt-pack/v1",
  "name": "雨后",
  "author": "",
  "dashboard": {
    "font": "serif",
    "scale": 105,
    "cards": "raised",
    "theme": null,
    "look": { "shape": { "radius": 1.2 }, "backdrop": { "kind": "aurora" } }
  },
  "widget": { "accent": "#0d9488", "bar": "slim", "showReset": false },
  "pet": { "character": "sprout", "size": "medium", "botColor": "auto" }
}
```

至少保留一个模块。删除某个模块就能在导入时保留该部分的原设置。名称必填，最多 40 个 UTF-16 代码单元，署名可省略，最多 60 个。界面与服务端共用 [parsePack](../desktop/dashboard/src/lib/theme/pack.ts)，先完整校验，再提取已知字段。未知属性不会写入本机或社区。包中没有可执行代码、窗口位置、设备、账户或桌宠显隐状态。

| 模块 | 字段和取值 | 实际应用 |
| --- | --- | --- |
| dashboard | font 为 system、serif 或 mono，scale 为 90 到 120 的整数百分比，cards 为 default、flat 或 raised | 网页和客户端的字体、相对字号和卡片阴影 |
| dashboard.theme | 完整的 [tt-theme/v1](../desktop/dashboard/src/content/themes/sea-salt.json)，或 null 搭配 look | 使用旧主题的浅色、深色、玻璃、圆角和背景，或默认配色加独立外观 |
| widget | accent 为 auto 或六位十六进制色，bar 为 round、square 或 slim，showReset 默认 true | Windows 桌面额度条和 macOS 限额小组件。macOS 模型条、摘要和热力图也会使用相应样式。告警颜色保留，Windows 展开后仍可看重置时间 |
| pet | character 为 clawd、bot、sprout、byte 或 ember，size 为 small、medium 或 large，botColor 为 auto、bleu、turquoise、vert、ambre、rose 或 violet | Windows、macOS 和 Linux 的现有桌宠，身体配色只用于 Bot。自装精灵素材不随包分发 |

建议从下载的包开始修改。添加模块时，在 parsePack 注册字段、取值和投影规则，再补充编辑器、预览、对应平台的应用逻辑和跨端测试。已发布字段的语义发生不兼容变化时升级 schema。

## 自托管

按[服务端指南](../server/README.md)运行增量安装、重新打包并部署函数、更新网页。迁移 `23-self-host-themes` 新增作品表和仅供服务端调用的 RPC，保留历史迁移的校验和。客户端通过当前实例的 `/functions/tokentracker-themes` 访问。

| 请求 | 行为 |
| --- | --- |
| GET，可带 before 正整数 | 按新到旧每页 12 条。返回 items 与 more。将末条 id 作为下一页的 before。传登录令牌可识别 mine |
| POST `{"action":"publish","pack":{…}}` | 登录后发布，成功返回 201 和作品 id。每个账号最多保留 30 份，达到上限返回 429 |
| POST `{"action":"remove","id":1}` | 仅作者能撤回。不存在或不属于当前账号返回 404 |

共享包最多 16 KiB。公开作品不接收背景图片、外链背景或带徽章解锁条件的主题。导入本地主题时仍按原有徽章规则检查。服务端不公开账号 ID。旧实例缺少接口时仍可使用内置搭配和本地文件。

在 desktop 目录执行 `node --test test/self-host-themes.test.js` 可在一次性数据库中验证访问权限、发布、翻页、配额和撤回。
