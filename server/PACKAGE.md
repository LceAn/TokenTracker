# TokenTracker Server

这是社区版的独立服务端包。它包含已编译的网页、数据库安装脚本、后端函数，以及从第 22 步升级主题分享的增量。运行时需要 Node.js 20.11+、PostgreSQL 客户端和已经配置好的 InsForge。平台镜像和桌面应用单独发布。

## 选择安装方式

先在解压后的目录执行 `sha256sum -c SHA256SUMS`。按 `platform.md` 第 1 步配置平台和域名。管理员密钥文件、环境文件和数据库连接凭据都应放在站点目录之外。设置 `PGHOST`、`PGDATABASE`、`PGUSER` 和 `.pgpass`，连接到目标 InsForge 数据库。用 `pg_dump -Fc` 备份数据库，保留原网页目录和函数版本。

**已安装至第 22 步的实例**只需执行以下增量。脚本校验第 22 步的校验值，可重复执行。函数清单只包含主题接口。

```sh
psql -X -v ON_ERROR_STOP=1 -f themes/upgrade.sql
node deploy-functions.cjs --api https://api.example.com --key-file /private/admin-key themes
```

**全新实例**按以下方式执行完整安装。先在 `/private/tokentracker.env` 中设置 `TOKENTRACKER_DASHBOARD_URL=https://dashboard.example.com`，并按实际域名替换示例。完整安装会将实例设为自托管模式。

```sh
psql -X -v ON_ERROR_STOP=1 -f install.sql
node deploy-functions.cjs --api https://api.example.com --key-file /private/admin-key \
  --env-file /private/tokentracker.env functions
```

## 配置网页

```sh
export VITE_TOKENTRACKER_SITE_URL=https://dashboard.example.com
export VITE_INSFORGE_BASE_URL=https://api.example.com
export VITE_INSFORGE_ANON_KEY="$(cat /private/public-anon-key)"
node configure-web.cjs ./web-ready
curl -fsS https://api.example.com/functions/tokentracker-themes
```

只使用实例的公开 anon key。命令将站点和接口域名写入一份新网页，拒绝覆盖已有目录。确认接口返回含 `items` 和 `more` 的对象后，仅将 `web-ready` 内容发布到网站根目录。按 `platform.md` 第 4 步设置路由和缓存。浏览器打开 `/themes`，选择一套主题，下载后核对 `schema` 为 `tt-pack/v1`。详见 `theme-packs.md`。

回滚网页时切回上一个目录，保留添加的主题表和兼容接口，防止丢失新作品。如需恢复其它组件，请先暂停写入并核对备份与新增数据。

## 给发布者

在干净源码中安装 `desktop` 和 `desktop/dashboard` 的锁定依赖后执行 `node server/self-host/package.cjs ../dist-server`。服务端使用 `server/VERSION` 中的 UTC 日期和当日序号。独立发布或与桌面安装包一起上传生成的 `.tar.gz` 和 `.sha256`。同一个版本号应始终指向同一份归档。网页显示的兼容版本和服务端构建版本分别见 `server.json`。
