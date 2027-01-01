# Token Tracker Server 安装与升级

Server 可以独立更新。它提供社区网站、登录与同步接口、主题市场、数据库脚本和运维工具。桌面应用、InsForge 平台和数据库分别维护。更新网页和社区功能时，现有桌面用户无需重装。

**第一次部署**按第 1、2、3、5、6、7 节操作。**已有步骤 22、23 或 25**，按第 1、2、4、5、6、7 节升级。只开通第三方登录可直接阅读[登录指南](SIGNIN.md)。[English](PACKAGE.en.md)

## 1. 核对版本与校验文件

在空目录中放置同一版本的 `TokenTracker-Server-*.tar.gz` 和 `.tar.gz.sha256`。先通过可信的发布渠道核对摘要。以下示例针对 Linux，单个目录只放一个版本。

```sh
sha256sum -c TokenTracker-Server-*.tar.gz.sha256
tar -xzf TokenTracker-Server-*.tar.gz
cd TokenTracker-Server-*/
sha256sum -c SHA256SUMS
cat server.json
```

检查 `version`、`revision`、`webVersion`、`schema` 和函数列表。`version` 为服务端版本，`webVersion` 为本次构建配套的桌面代码版本。校验文件用于核对内容，来源仍需自己确认。完整包不含生产密钥、数据库、平台镜像、桌面安装器或开发依赖。

## 2. 准备实例和备份

- 准备一个独立的 InsForge 实例，安装步骤见压缩包里的 `platform.md` 第 1 步和 [InsForge 部署指南](https://github.com/InsForge/InsForge#self-hosted-docker-compose)。平台版本升级请先在副本验证。数据库需要 InsForge 的认证表、函数和角色。
- 准备两个 HTTPS 域名，一个用于网页，一个用于 API。将 InsForge 的 `API_BASE_URL` 和 `VITE_API_BASE_URL` 都设为 API 域名。限制后台、数据库和容器端口的访问。反向代理保留请求协议及主机名。
- 使用受维护的 Node.js，推荐 24 LTS，运行工具至少需要 20.11。另需 tar、sha256sum、curl、psql、pg_dump 和 pg_restore。清单内的网页和函数已编译，部署时无需 npm 或 Rust。
- 数据库连接由 `PGHOST`、`PGPORT`、`PGUSER`、`PGDATABASE` 和权限为 600 的 `.pgpass` 提供。先用 `psql -X -c '\conninfo'` 核对目标。管理密钥只放在 `admin-key`，其中只有实例的 ACCESS_API_KEY 值。公开 anon key 单独放在 `public-anon-key`。两者用途不同。
- 保存当前网页、反向代理配置、函数代码和身份验证配置。保护备份并在隔离环境验证恢复，详见 [PostgreSQL 备份指南](https://www.postgresql.org/docs/current/backup-dump.html)。

```sh
set -eu
umask 077
SITE=https://dashboard.example.com
API=https://api.example.com
PRIVATE="$HOME/.config/tokentracker"
mkdir -p "$PRIVATE"
chmod 700 "$PRIVATE"
chmod 600 "$PRIVATE/admin-key" "$PRIVATE/public-anon-key"
BACKUP=$(mktemp -d "$PRIVATE/backup.XXXXXXXX")
pg_dump -Fc -f "$BACKUP/instance.dump"
pg_restore --list "$BACKUP/instance.dump" > "$BACKUP/contents.txt"
curl -fsS "$API/api/health"
```

若反向代理限制了管理 API，在实例主机上把后续管理命令的 `--api "$API"` 改为 `--api http://127.0.0.1:7130`。登录命令还要加 `--public-api "$API"`。公开网页和第三方登录回调始终使用公开的 HTTPS 域名。

## 3. 全新实例安装

确认目标数据库属于这个独立实例。安装脚本用事务登记步骤、创建表、设置权限和自托管模式。已有未登记的同名表会触发停止。函数环境文件仅含设备配对所需的网页地址。在新文件上操作。

```sh
psql -X -v ON_ERROR_STOP=1 -f install.sql
printf 'TOKENTRACKER_DASHBOARD_URL=%s\n' "$SITE" > "$BACKUP/functions.env"
node deploy-functions.cjs --api "$API" --key-file "$PRIVATE/admin-key" \
  --env-file "$BACKUP/functions.env" functions
```

部署工具先验证清单，再逐个部署并读回，遇到平台写入限额会等待重试。以 `server.json` 的清单为准。成功后继续第 5 节。

## 4. 现有实例增量升级

先确认已登记的步骤。已启用作品发布或收藏的实例也走此流程。

```sh
psql -X -c "SELECT step, installed_at FROM public.tokentracker_self_host_installations ORDER BY installed_at DESC LIMIT 6"
psql -X -v ON_ERROR_STOP=1 -f themes/upgrade.sql
node deploy-functions.cjs --api "$API" --key-file "$PRIVATE/admin-key" themes
```

增量校验 `22-self-host-model-groups`，按需应用 `23-self-host-themes`、`25-self-host-community` 和 `26-self-host-menubar`。已有第 25 步的实例仅更新作品列表函数以支持菜单栏筛选，保留原有作品编号、收藏与举报记录。编号按完整步骤名识别。独立的 Gemini 和 HY4 计价步骤仅随完整安装应用。增量只更新主题函数，可以重复执行。校验不一致时停止，用原始版本和备份核对差异，保留历史摘要。其他旧版本先在副本验证完整的 `install.sql` 和函数更新。

## 5. 设置登录并生成网页

先检查登录返回地址与密码策略。会保留已有明确地址，已有通配符须先人工核对。第一条仅打印计划。确认站点地址和所有仍在用的应用入口之后，再执行第二条。没有填写提供商凭据时，只配置返回地址与密码长度。

```sh
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" --minimum 15 --plan
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" --minimum 15 \
  --key-file "$PRIVATE/admin-key"
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" --minimum 15 \
  --key-file "$PRIVATE/admin-key" --check
```

SMTP 与邮箱验证单独配置，先用受控账号验证邮件到达和密码找回。第三方登录由站点所有者登记，详见[接入步骤](SIGNIN.md)。

```sh
export VITE_TOKENTRACKER_SITE_URL="$SITE"
export VITE_INSFORGE_BASE_URL="$API"
export VITE_INSFORGE_ANON_KEY="$(cat "$PRIVATE/public-anon-key")"
node configure-web.cjs ./web-ready
node security-headers.cjs ./web-ready ./site-headers.conf
unset VITE_INSFORGE_ANON_KEY
curl -fsS "$API/functions/tokentracker-themes"
```

工具只创建新目录。接口应返回含 `items` 和 `more` 的对象。更换域名或公开密钥时从原始 `web-template` 重新生成。地址和公开密钥都会交给浏览器使用，管理密钥、服务角色密钥和 OAuth 机密严禁放入 VITE 变量。

## 6. 上线与验收

只将 `web-ready` 中的文件发布为站点根目录。私有工作目录使用了严格的 umask，请在发布目录单独设置网页文件的读权限。保留上一版本目录、站点证书验证文件和短期内仍会被打开的旧哈希资源。安全头文件单独放到 Nginx 可读、站点外的目录。

```nginx
# 在已有 HTTPS server 块中按实际路径配置
root /srv/tokentracker/current;
index index.html;
include /etc/nginx/snippets/tokentracker-headers.conf;
location /assets/ { try_files $uri =404; expires 30d; }
location /docs/ { try_files $uri =404; }
location / { try_files $uri $uri.html $uri/ /index.html; expires -1; }
```

每次构建重新生成安全头。切换期间可用 `node security-headers.cjs ./web-ready ./transition.conf /path/to/previous-web` 同时兼容旧脚本。先 `nginx -t`，再切换目录和加载配置。将站点的运营者、联系方式、隐私与条款换成自己的信息。对照[安全与运维](SECURITY.md)复核代理和权限。

1. 用未登录的浏览器打开首页、产品、主题、社区、排行榜、关于及自部署页。直接刷新深层地址，核对标题、导航和站点图标。首次访问个人仪表盘应进入登录页。
2. 打开 `/themes?part=menubar`，单独导出菜单栏，导入后检查快捷入口。再固定一个小组件，核对两者都在。匿名打开分享链接应先显示预览。使用授权的测试账号发布和撤下测试作品。作品格式见[主题包指南](../docs/theme-packs.md)。
3. 从桌面端设置选择自部署实例，填写 API 地址和公开 anon key。使用测试账号登录、配对一台设备，确认网页只展示该账号的数据。在测试实例核对登出与找回密码。
4. 检查浏览器控制台、HTTPS 响应头和服务器错误日志。HTML 应及时更新，缺失的 JS 文件应返回 404。安装包、数据库、配置和备份均留在站点目录之外。

## 7. 回滚与发布

网页出错时成对切回上一版本目录和安全头配置，通过 `nginx -t` 后重载。函数出错时使用保存的旧清单与代码重新部署对应函数。社区数据库升级使用原接口签名，保留新增字段和作品。需要恢复数据库时先停止写入，在副本恢复并核对新数据后再切换。若调过登录配置，单独核对并恢复经过确认的设置。

从干净的源码目录生成安装包，安装锁定的依赖后运行以下命令。`server/VERSION` 使用 UTC 年月日与当日序号。每次变更递增版本，勿覆盖已经发布的同名文件。

```sh
npm --prefix desktop ci
npm --prefix desktop/dashboard ci
node server/self-host/package.cjs ../dist-server
```

一次构建生成 Server 归档、可单装的登录工具和各自的 SHA-256 文件。四个文件可以单独发布，也可以作为同一次桌面发布的附件。网页、函数和数据库按各自的更新范围部署。
