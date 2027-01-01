# 安全与运维

这份清单围绕社区实例的三类数据展开。公开页面和主题可以匿名查看，个人用量与收藏按账号隔离，发布工具和数据库凭据只由维护者使用。按每个实例的实际域名、登录方式和反向代理逐项验收。

## 对外开放哪些入口

| 操作 | 访问条件 | 检查方式 |
| --- | --- | --- |
| 首页、产品、关于、社区、主题、公开榜单、指南 | 访客可读 | 新建无痕窗口直接打开，刷新深层路由 |
| 创作、导入和下载设计 | 访客本地操作 | 关闭网络后已加载页面仍能编辑，不需要同步账号 |
| 仪表盘、账号数据、我的作品、收藏列表 | 当前用户身份 | 退出后再访问，确认停在登录页或要求登录 |
| 发布、撤下、收藏和举报 | API 校验登录令牌及操作权限 | 在隔离实例用两个测试账号验证归属和退出 |
| 管理 API、数据库、部署凭据 | 受信任的管理环境 | 在主机复核端口绑定、代理访问策略和文件权限 |

公开信息包括作品署名、说明、来源和收藏总数。公开接口不返回作者账号 ID、收藏者名单或举报详情。自愿加入排行榜的公开资料独立于个人仪表盘。

## 账号和回调

- 先执行登录工具的 `--plan`，核对域名，再应用并用 `--check` 读回。只登记自有的 HTTPS 回调和明确的桌面协议地址。清理旧域名、测试回调和通配符。第三方密钥按到期日轮换。参考 [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)。
- 采用单因素密码登录时，建议将新密码下限设为 15，并允许粘贴和使用密码管理器。提高下限不会刷新历史密码。管理员优先使用单独的受保护入口。参考 [NIST 身份验证指南](https://pages.nist.gov/800-63-4/sp800-63b.html) 和 [OWASP 身份验证清单](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)。
- 对公网开放注册前应配置 SMTP，验证注册邮件和重置链接送达，然后再启用强制邮箱验证。已在使用的实例应先评估老账号验证和找回流程。邮件不可用时，明确告知用户并通过私密渠道核验。仅凭公开署名或邮件地址不足以重置账号。
- 在身份服务或受信任的网关分别限制登录尝试、注册、邮件发送和主题写入。代理应只信任受控边缘传来的客户端地址。不要让单个共享出口的正常设备同步被一刀切地限制。观察 401、403、429 和 5xx 的变化。
- 退出、取消授权和拒绝授权均应回到本站。客户端只保存受支持的站内目标。账号绑定、邮箱验证和会话撤销依赖实际身份服务，接入后用测试账号逐一确认。

## 网络、网页和外部请求

- 公开入口使用 HTTPS，服务端口通过回环或专用网络交给反向代理。分别复核 IPv4、IPv6、防火墙和容器映射。控制面、数据库、PostgREST 和函数运行时保留在受信任的网络。修改代理前先验证登录、同步和公开读取各自的必要路径。
- 每次配置网页后生成配套的 `site-headers.conf`。策略限制脚本来源和可执行的内联脚本哈希，关闭对象嵌入，限制跨站框架并减少外发的来源信息。样式仍允许内联变量。图片允许 HTTPS，支持用户自选背景和头像。脚本变更需重算哈希。详细说明见 [OWASP CSP 指南](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)。
- 确认 TLS 配置、缓存和反向代理没有丢弃响应头，特别是自行设置 `add_header` 的子路径。参见 [Nginx 响应头继承规则](https://nginx.org/en/docs/http/ngx_http_headers_module.html)。检查 HTML、静态资源和错误响应，保持现有 HSTS 策略。不要让共享缓存保存带身份的接口响应。
- 外部状态服务和网络检测服务会看见请求方的网络地址。IP 检测需手动启动，WebRTC 检测单独选择。自部署时根据实际需要复核外部域名列表，调整前先在预发布站点做浏览器回归。

```sh
curl -fsSI "$SITE/"
curl -fsSI "$SITE/themes"
curl -fsSI "$SITE/docs/signin.html"
curl -fsS "$API/api/auth/public-config"
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" \
  --key-file "$PRIVATE/admin-key" --minimum 15 --check
```

## 处理共享作品

发布接口检查请求大小和类型，再由共享解析器重建有效字段。作品只包含声明式的设计参数。公开包禁止外链图片、内嵌图片和锁定主题。像素图使用固定大小的数字网格。发布时要求登录并在页面二次确认。

数据库对主题和社区记录启用行级安全。普通客户端无权直接读写这些表和调用管理 RPC。写操作以已验证身份为准，只有作者可以撤下作品。每个账号最多保留 30 件作品。发布、举报、收藏操作各自从首次计数开始按一小时窗口计量，额度分别为 8、12 和 180 次。取消收藏也计入次数。撤下作品不重置发布额度。该机制仍需配合注册、代理和网络层限流。

管理员在受保护的数据库会话中查看待复核的汇总，按作品编号打开公开页。不要公开举报者信息。举报数只帮助安排审核顺序，隐藏决定由维护者作出。

```sql
SELECT theme_id, reason, count(*) AS reports, min(reported_at) AS first_report
FROM public.tokentracker_theme_reports
WHERE reviewed_at IS NULL
GROUP BY theme_id, reason
ORDER BY first_report;
```

已核实问题时，在 psql 中选择编号，先检查作品与处理依据，再用事务隐藏。示例用 `ROLLBACK` 演练。确认只影响目标后，按本实例的审核流程将末行换成 `COMMIT`。误判可把同一作品的 `hidden_at` 更新为 `NULL` 后复核。若不需隐藏，跳过第一个 UPDATE，仅标记已核实的举报。

```sql
\prompt 'Theme ID: ' id
BEGIN;
SELECT id, pack->>'name' AS title, hidden_at
FROM public.tokentracker_themes WHERE id = :'id'::integer FOR UPDATE;
UPDATE public.tokentracker_themes SET hidden_at = now()
WHERE id = :'id'::integer AND hidden_at IS NULL RETURNING id;
UPDATE public.tokentracker_theme_reports SET reviewed_at = now()
WHERE theme_id = :'id'::integer AND reviewed_at IS NULL;
ROLLBACK;
```

## 部署凭据、日志和备份

- 站点根目录仅发布配置后的网页文件。安装包、`.env`、管理员密钥、服务角色凭据、数据库备份和代理配置放在站点外。Linux 使用私有目录、`umask 077` 和 `chmod 600`。运行工具前核对文件来源与所属账号。
- 只把公开的 anon key 交给浏览器。工具默认拒绝携带管理凭据跟随重定向，不回显错误正文。不要开启 shell 跟踪。代理和应用日志排除 Authorization、Cookie、回调查询串、验证码及请求体，按需限制访问和保留时间。
- 发布前保存旧网页、函数、身份设置和数据库备份。保留上一版哈希静态资源，先在隔离副本验证安装、重复升级及恢复。故障时优先回切对应组件，保护升级后的新增作品和用户数据。备份读取目录清单仅能确认格式，定期做完整恢复演练。
- 确认依赖的维护状态，记录实际平台版本和镜像摘要。分开测试平台更新与应用更新。每次变更后重新验证公开页面、账号隔离、设备配对和写入权限。

## 出现异常时

先保留受影响时间、版本、必要的脱敏日志和只读备份。按影响范围暂停相关写入或收紧入口。轮换暴露的凭据、撤销受影响会话，按照已知可信的代码、配置及备份恢复。在隔离环境核实后逐步恢复服务。敏感报告使用维护者确认的私密渠道，公开讨论只留已脱敏的现象。

以上为应用和部署层的防护与验收步骤。实际风险仍取决于主机补丁、平台、网络策略、账号管理和运维响应。发布验收不等同于完整基础设施审计。
