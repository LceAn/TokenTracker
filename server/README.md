# 服务端：部署社区版自己的云端

**简体中文** · [English](README.en.md)

有独立的 Server 发布包时，可直接按[安装与增量升级说明](PACKAGE.md)部署预构建网页和函数。下文也保留了从源码构建的步骤。

这份指南讲怎样部署一套 TokenTracker 社区版的云端：账号、设备配对、用量同步，以及在浏览器里看的网页仪表盘。**本分支的在线版 [token.lcean.com](https://token.lcean.com) 就是用这份指南的方法部署的。**

社区版的服务端和原项目的官方云没有关系：它不接支付、没有订阅、不连官方账号，也不往官方服务发数据。部署出来的是**你自己的**实例，账号和数据都归你。

文中的每一步都在 2026-11-29 用 InsForge v2.3.3 在一套全新的容器环境里从头走过一遍，除了单独注明的地方。那是在 Windows 的 Docker Desktop 里做的，不是一台真正的 Linux 服务器；nginx 的两段配置用临时证书检查过语法和实际转发。

## 装好之后是什么样

| 部分 | 放在哪里 | 管什么 |
| --- | --- | --- |
| InsForge 平台 | `api.example.com` | 开源的后端即服务：PostgreSQL、登录、数据接口、函数运行时 |
| TokenTracker 的应用部分 | 装在 InsForge 里 | 数据表、权限，和 24 个后端函数 |
| 网页仪表盘（可选） | `dashboard.example.com` | 一组静态文件，在浏览器里登录和查看用量 |

网站的「主题」页随此版本增加社区分享。升级时运行增量安装到第 23 步，再部署函数和网页。详见[主题包格式和接口](../docs/theme-packs.md)。

- 客户端（桌面程序、命令行、网页）只和 `api.example.com` 说话，走 HTTPS。其余端口不对外开放，7130 的处理见第 1 步。
- 账号体系是独立的：和官方账号、官方的公开排行榜都没有关系，数据不会流向官方。实例自己有一个排行榜，见「排行榜和公开主页」一节。
- 自部署的实例是免费的：安装器的最后一步把实例设成“自托管”，不限制设备数，也不产生付费订单。

只需要桌面程序或命令行同步的话，可以不部署网页仪表盘。

## 需要准备什么

- **一台服务器。** Linux，装好 Docker Engine 和 Compose v2；两个域名；HTTPS 反向代理（nginx、Caddy、Nginx Proxy Manager、Cloudflare 都可以）。
- **一台构建机。** 装 Node.js 20 或更高版本，可以就是你自己电脑。
- **大约半小时。** 其中大半是拉镜像。

下面的命令里，`api.example.com` 换成你的接口域名，`dashboard.example.com` 换成网页域名。

## 第 1 步：安装 InsForge 平台

在服务器上，按 InsForge 官方的方法安装，并锁定到上游验证过的 v2.3.3：

```bash
mkdir -p ~/insforge && cd ~/insforge
curl -fsSL https://raw.githubusercontent.com/InsForge/InsForge/v2.3.3/deploy/setup.sh \
  | INSFORGE_REF=v2.3.3 INSFORGE_NO_GIT=1 sh -s .
```

脚本只下载文件并生成 `.env`，不会启动任何东西。`.env` 里有 79 项设置，需要动的只有这几处：

1. **对外地址。** 把 `API_BASE_URL` 和 `VITE_API_BASE_URL` 改成 `https://api.example.com`。
2. **锁定平台版本。** 这个版本的 `deploy/docker-compose/docker-compose.yml` 里，平台镜像写的是 `insforge-oss:latest`，不会跟着仓库版本走。把它改成 `ghcr.io/insforge/insforge-oss:v2.3.3`。
3. **管理员。** `ROOT_ADMIN_USERNAME`、`ROOT_ADMIN_PASSWORD` 是管理界面（`https://api.example.com/dashboard`）的登录账号，默认值要改掉。

其余密钥脚本已经随机生成，留在服务器上就行。`.env` 里 OAuth 的六项（`GITHUB_CLIENT_ID` 这些）先留空：实例启动之后再改它们是不生效的，第三方登录怎么登记见后面的「用 GitHub、Google 或微软账号登录」。

启动并确认：

```bash
docker compose up -d
curl https://api.example.com/api/health
```

返回里应该有 `"status":"ok"` 和 `"version":"2.3.3"`。拉镜像时如果遇到 `EOF` 之类的失败，是镜像仓库连接不稳，重跑 `docker compose up -d` 即可，已经拉下的部分不会重来。

**把 7130 端口收回到本机。** 这套 compose 把应用端口 `7130` 发布在所有网卡上，等于让别人可以绕过 HTTPS、不经你的域名直接访问登录接口。数据库、PostgREST 和函数运行时只监听本机，没有这个问题。在防火墙上挡掉 7130，或者把 compose 里的 `"${APP_PORT:-7130}:7130"` 改成 `"127.0.0.1:${APP_PORT:-7130}:7130"`，只让反向代理访问它。

之后会用到 `.env` 里的两个值：

- `ACCESS_ANON_KEY`：公开的 anon key（`anon_` 开头）。网页和客户端都要用，可以公开。
- `ACCESS_API_KEY`：管理员 key（`ik_` 开头）。只放在服务器上，用于管理接口，不要放进网页或客户端。

## 第 2 步：安装 TokenTracker 的应用部分

在构建机上克隆本仓库并生成安装文件。后面几步要用到 `desktop/` 里那个 npm 包的依赖，所以先装上：

```bash
git clone https://github.com/LceAn/TokenTracker.git
cd TokenTracker/desktop && npm ci && cd ..
node server/self-host/install.cjs --sql "$(pwd)/tokentracker-install.sql"
```

这个命令只生成一个约 310 KB 的 SQL 文件，不连接任何数据库。把它传到服务器上，然后通过 InsForge 自带的数据库容器执行：

```bash
cd ~/insforge
docker compose exec -T postgres psql -U postgres -d insforge -v ON_ERROR_STOP=1 \
  --file - < /path/to/tokentracker-install.sql
```

文件自带事务和安装锁：任何一步出错，整个事务回滚，不会留下装了一半的状态。正常结束时最后一行是 `COMMIT`。它一共执行 25 步，每一步都记在安装记录里（其中七步按日期命名，不按序号）；最后九步是本分支自己加的：`15-cloud-order-columns`（计费函数要读的列）、`16-official-account-links`（关联官方云账号的表，见第 5 步）、`17-self-host-leaderboard`（排行榜）、`18-self-host-device-badges`（设备徽章在账号各设备间共享所用的表，见「设备上计算的徽章」）、`19-self-host-device-merge`（合并重复的设备记录所用的表，见「合并重复的设备记录」）、`20-self-host-usage-badges`（按上传用量算出的十二枚成就所用的表和函数，见「按用量算出的成就」）、`21-self-host-badge-profile`（用户设为称号的徽章、个人主页上优先展示的几枚，以及「名次要榜够大才算徽章」的规则，见「把徽章设为称号，以及放进 README 的徽章」和「名次要榜够大才算徽章」）、`22-self-host-model-groups`（模型分组）和 `23-self-host-themes`（社区主题）。

确认一下安装记录，应该有 23 行：

```bash
docker compose exec -T postgres psql -U postgres -d insforge \
  -c "select step, installed_at from public.tokentracker_self_host_installations order by step"
```

两个注意点：

- **不要执行 `migrations/` 里的历史迁移。** 那些是给官方已有数据库做的增量改动，里面还有针对特定用户的运营处理。
- **始终用干净的克隆生成安装文件。** 安装器按文件的原始字节计算每一步的校验和；检出时如果换行符被改成了 CRLF，校验和就和别人不一样，换一台机器重新运行会报 `Installed step has changed`。

如果你已经用 InsForge 的 CLI 连上了实例，也可以走平台的迁移接口（`install.cjs --migration`），做法见[上游文档](docs/self-hosting-backend.md)。这种方式我们没有走过。

## 第 3 步：构建并部署后端函数

回到构建机的仓库根目录：

```bash
node server/self-host/build-functions.cjs "$(pwd)/tokentracker-functions"
```

得到 24 个打包好的函数和一份清单 `functions.json`。

函数运行时需要知道一个地址：设备配对时给用户打开的验证链接指向哪里。写进一个小文件 `tokentracker.env`：

```dotenv
TOKENTRACKER_DASHBOARD_URL=https://dashboard.example.com
```

必须用 HTTPS。不部署网页仪表盘、只用桌面程序的话，也填一个你控制的 HTTPS 地址。

然后用部署脚本一次性传上去。它先设置密钥，再逐个上传函数，每个都回读一遍，确认实例上的代码和文件一致。

管理员 key 不走命令行：先在服务器上把它单独存成文件，再传到构建机。

```bash
# 在服务器上
grep '^ACCESS_API_KEY=' ~/insforge/.env | cut -d= -f2- > admin-key && chmod 600 admin-key

# 在构建机的仓库根目录
node server/self-host/deploy-functions.cjs \
  --api https://api.example.com --key-file ./admin-key --env-file ./tokentracker.env \
  "$(pwd)/tokentracker-functions"
```

看到 `24 functions deployed` 就完成了。以后更新版本时重跑同一条命令即可：已存在的函数会被更新，新的会被创建，更新立即生效。InsForge 默认每 5 分钟只允许 15 次函数写入（创建、更新、删除都算），24 个会超出一格（多出 9 个）：脚本传到第 16 个时会被挡住，按实例给出的等待时间停一会儿（最多 5 分钟），窗口一过自动接着传，不需要盯着。刚部署完就重跑也会这样被限流。实例如果调高了这个限制，就不受影响。

关于密钥，只需要上面那一个。InsForge 自己已经给函数提供了 `INSFORGE_BASE_URL`、`ANON_KEY`、`API_KEY` 和签名公钥，部署脚本遇到这些平台自带的会自动跳过。

## 第 4 步：部署网页仪表盘（可选）

在构建机的仓库根目录，用你的接口地址、公开的 anon key 和网页域名构建：

```bash
npm --prefix desktop/dashboard ci
cd desktop
VITE_INSFORGE_BASE_URL=https://api.example.com \
VITE_INSFORGE_ANON_KEY=anon_your-public-anon-key \
VITE_TOKENTRACKER_SITE_URL=https://dashboard.example.com \
npm --prefix dashboard run build
```

`VITE_TOKENTRACKER_SITE_URL` 决定网页里的绝对地址：canonical、Open Graph、`sitemap.xml`、`robots.txt`、分享链接和水印都用它。不填会退回到本分支的在线实例地址，所以自部署时**一定要填你自己的网页域名**，否则搜索引擎会把你的页面当成别人的副本。它必须是完整的 `https://` 地址，只取 origin 部分。

产物在 `desktop/dashboard/dist/`，大约 270 个文件、10 MB。构建会检查 anon key：填成管理员 key、service-role key 或用户凭证会直接报错退出，而且不会把你填的值打印出来。

把整个目录传到网页服务器的根目录，然后做两件事：

1. **未知路径回退到 `index.html`。** 这个网页有自己的路由，直接打开 `/dashboard`、`/device` 时服务器上并没有对应的文件。
2. **必须用 HTTPS。** 登录成功时 InsForge 会下发一个带 `Secure` 标记的刷新令牌 Cookie，浏览器只在 HTTPS 下保存它；用 HTTP 访问的话，一刷新页面就会掉登录。

nginx 的写法如下，按 nginx 直接运行在服务器上、证书用 Let's Encrypt 的情况：

```nginx
server {
    listen 443 ssl;
    server_name dashboard.example.com;
    ssl_certificate     /etc/letsencrypt/live/dashboard.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/dashboard.example.com/privkey.pem;
    root /var/www/tokentracker;
    index index.html;

    # 程序自己的路由：找不到的路径给首页；缺失的资源照常返回 404。
    location /assets/ { try_files $uri =404; }
    location / { try_files $uri $uri/ /index.html; }
}

server {
    listen 443 ssl;
    server_name api.example.com;
    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:7130;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

如果 nginx 也跑在容器里，把 `127.0.0.1:7130` 换成 InsForge 容器在网络里的地址 `http://insforge:7130`。

InsForge 默认允许任何来源跨域访问并携带登录凭证，所以网页和接口用两个域名不需要额外的跨域配置。

## 第 5 步：连接客户端

**本分支的桌面程序。** 打开「设置 → 云服务 → 服务器」，从下拉列表选择：「官方云」、「本分支在线版」，或「自部署」——后者填入服务器地址 `https://api.example.com` 和 anon key。点「测试连接」，通过后保存。保存会退出当前登录，程序会先说明这一点，并提供在新服务器上直接创建账号（昵称和邮箱已填好），或者登录已有的账号。想换回来，改选官方云即可。

**命令行或官方版本的程序。** 用环境变量 `TOKENTRACKER_INSFORGE_BASE_URL` 和 `TOKENTRACKER_INSFORGE_ANON_KEY`。

管理员 key、service-role key 和签名密钥永远不要放进网页或客户端。

**绑定官方云账号（可选）。** 只要连的不是官方云——不管是自己部署的实例，还是本分支的在线版——程序的账号页上就有「官方云账号」卡片。用户在那里输入官方云的邮箱和密码后，桌面程序自带的本地服务把密码发给官方的登录接口 `https://api.tokentracker.cc`，换来一个短期访问令牌，再交给实例上的 `tokentracker-official-link` 函数。这个函数向官方接口核实令牌，然后把官方的用户 ID 记在本地账号旁边，存在 `tokentracker_official_account_links` 表里（安装器的第 16 步）。密码不会到达你的实例，官方账号的其他信息也不会。解绑就是删掉这一行。每个账号十分钟内最多尝试五次，次数记在数据库里，所以重启也不会重置。目前只有「关联」这一步：卡片上的「同步到官方云」标着尚未推出，点了也不会做什么。

## 第 6 步：检查是否部署成功

在服务器的真实 HTTPS 地址上逐条确认：

1. **平台在线。** `curl https://api.example.com/api/health` 返回 `"status":"ok"`。
2. **函数都在。** 在有 `admin-key` 文件的那台机器上运行，数出来应该是 24 个 `"active"`：
   ```bash
   curl -s -H "Authorization: Bearer $(cat admin-key)" https://api.example.com/api/functions | grep -o '"active"' | wc -l
   ```
3. **配对链接指向你自己的网页。**
   ```bash
   curl -s -X POST https://api.example.com/functions/tokentracker-device-flow-authorize \
     -H "Content-Type: application/json" -H "apikey: anon_your-public-anon-key" \
     -d '{"client_info":{"name":"check","platform":"test"}}'
   ```
   返回的 `verification_uri` 应该是你的网页域名。
4. **网页能注册、登录，刷新后还在登录状态。**
5. **桌面程序的「测试连接」显示可连接。**
6. **两个账号互相看不到对方的数据。**
7. **账单接口有回应。** 带着已登录用户的令牌请求 `GET /functions/tokentracker-billing`，返回 200 和 `"hosting_mode":"self_hosted"`；不带令牌返回 401 `sign_in_required`。
8. **排行榜能打开。** 不带令牌也能读：
   ```bash
   curl -s -H "apikey: anon_your-public-anon-key" \
     "https://api.example.com/functions/tokentracker-leaderboard?period=week"
   ```
   返回 200 和一个 JSON，里面有 `entries`。还没有人同步过用量时它是空列表 `[]`，不是错误。
9. **成就能读。** 带着已登录用户的令牌请求 `GET /functions/tokentracker-leaderboard-profile?user_id=<用户 ID>&view=badges`，返回 200 和一个 `badges` 列表；换了令牌里的用户 ID 再请求，返回 403。
10. **徽章图片在。** 不指名要谁的，它会拒绝——回的也是一张图片，这就是它装好了的凭证（没装的实例在这里返回 404）：
    ```bash
    curl -s -o /dev/null -w "%{http_code}\n" https://api.example.com/functions/tokentracker-badge-svg
    ```
    打印 `400`。带上 `?user_id=<用户 ID>`（一个同步过用量的账号）时打印 `200`，返回的就是徽章本身。

## 排行榜和公开主页

实例有一个自己的排行榜，和官方的公开排行榜没有关系：榜上的用量是实例里的账号自己同步上来的，每次打开时从数据库里现算，没有快照，也没有缓存。网页的排行榜页面列出本周、本月和全部时间里用量最多的账号；点一个人会打开这个人的公开主页，上面有名次、用量、最近一年的活跃情况和常用的模型。按上传用量算出的 12 个成就，实例从 2.2.6 起自己算：榜单上每个人都带着最好的三枚和总数，公开主页显示已获得的成就，见「按用量算出的成就」。点赞和 Pro 标记是官方云的功能，自部署的实例上没有。设备上各自计算的徽章则有（2.2.4 及以前是 3 个，2.2.5 起是 4 个），并且在账号的各台设备之间共享，见下一节。2.2.6 起，用户可以把一枚自己得到的徽章设为称号，跟在名字旁边，再挑几枚放在个人主页的最上面；个人主页上还有一个能放进 README 的徽章，见「把徽章设为称号，以及放进 README 的徽章」和它后面的一节。

- **默认上榜。** 账号只要同步过用量就会出现在榜上，不需要另外开启。名字取自己填的显示名称，没有就取账号的昵称，再没有就取邮箱 `@` 前面的部分。
- **怎么下榜。** 在「设置 → 账号 → 公开主页」的卡片里关掉「在排行榜上显示我」，网页和桌面程序里都可以。关掉后，下一次打开榜单就不在了，名次由后面的人补上；公开主页只有本人登录后能看，别人打开是 404。重新打开开关就恢复上榜。
- **匿名上榜。** 想留在榜上但不露名：把同一张卡片里「显示名称」旁边的开关关掉，这就是匿名。名次和用量照常显示，名字显示为匿名，不带头像和 GitHub 链接。
- **主页地址。** 每个账号的主页是 `https://dashboard.example.com/u/<用户 ID>`，卡片上的「打开主页」和「复制链接」给出的就是这个地址。
- **工具榜，以及按工具分列。** 榜单上方列出这段时间里用得最多的工具、各有多少账号在用、用了多少 Token，点一个工具就按它的用量给账号排名。用量列跟着实例里实际在用的工具走，不是写死的十种：默认是工具榜前十名，读者可以在「列」里自选，拖动排序照旧，顺序记在读者自己的浏览器里。本周、本月和全部时间各算各的。公开主页的「按 Provider 分布」同样逐个列出工具。这要两个排行榜函数和网页都是 2.2.5 这一版的，不用重新执行安装文件，数据库也没有变化；没升级的实例上榜单照常，只是写着「当前服务器暂不支持工具分榜」，见「日常维护」。
- **规模。** 榜单每次请求都实时汇总用量表，没有缓存。数据库给这次汇总设了 8 秒的上限，超时的那一次请求会返回 500，下次打开会重新计算。安装器的第 17 步会在用量表上建一个按时间的索引，用量表很大时，这一步会短暂挡住写入。

这一节在 2026-12-08 用 InsForge v2.3.3（PostgreSQL 15.18）在本地容器环境里按上面的步骤走过两遍：一次从已发布的 2.1.2 安装包升级（原有账号自动上榜），一次清空数据卷从零安装。两次部署 18 个函数都在第 16 个触及限流，脚本等待 300 秒后继续完成；新函数第一次被调用时 Deno 会下载依赖，首次响应可能耗时二三十秒，之后恢复到两百毫秒左右。

## 设备上计算的徽章

「项目游侠」「专情项目」「夜猫子」这三个成就是（2.2.5 起还有第四枚「专情模型」，见下面「日常维护」）在每台设备上用本机的用量算出来的，这些用量不会离开设备。登录了同时具备下面两部分的实例后，桌面程序会把本机的这些结果报上去，再读回账号下所有设备里最好的那个，所以每台设备上看到的徽章是一样的。

- **安装器加的东西。** 第 18 步 `18-self-host-device-badges` 建了唯一需要的一张表 `tokentracker_user_device_badges`：每个账号、每个徽章一行，记录等级、数值，以及每个等级最早达成的时间。别的都不记——没有项目，没有设备，没有用量——而且一行只会往前走，不会退回去。客户端角色都不能直接读这张表。
- **回应程序的是哪个函数。** 第 19 个函数 `tokentracker-device-badges` 只为已登录的用户读取和合并。设备只在「云同步」开关（设置 → 云服务 → 工具与同步）打开时才上报，和别的用量数据一样；开关关着时只读取。上报从程序打开的那一刻起就有，之后每次用量同步上来再报一次，不用打开「成就」页；徽章没变就不发。网页版没有本机用量可报，登录后只读取，显示的就是各台设备报上来的那一份。函数不在时（404），成就页会写明这台服务器还不能保存账号的徽章，并给一个「重试」。
- **已经装好的实例**重新生成并执行一次安装文件就能补上这一步，做法见下面的「日常维护 → 升级」，然后再部署函数、重新构建网页。在这之前，实例对这个函数返回 404，仪表盘照旧把这些徽章只留在各自的设备上。

## 按用量算出的成就

「Token 巨擘」「高光之日」「妙笔生花」「马拉松」「连胜火焰」「周末战士」「势头」「模型通」「尝鲜先锋」「多面手」「领奖台」「老兵」这十二枚成就在官方云上由服务端按上传的用量算出来。自部署的实例从 2.2.6 起也算：用的是实例自己保存的用量，规则和阈值与官方云的是同一份——安装文件在生成时从上游的那一个文件（`desktop/scripts/ops/user-badges.sql`）里原样取，本分支不另存一份，所以不会和官方云的不一样。和官方云一样，等级只升不降，一枚成就在得到之后不会因为用量减少（例如作废了一台设备）而失去；天数按 UTC 算。

- **安装器加的东西。** 第 20 步 `20-self-host-usage-badges` 建三张表：`tokentracker_badge_catalog`（十二枚成就各自的四个阈值）、`tokentracker_user_badges`（每个账号、每枚成就一行：等级、数值、每个等级最早达成的时间和编号）和 `tokentracker_badge_state`（只有一行：上一次计算的时间和当时的用量）。函数有四个：`self_host_usage_deduped`（按榜单的数法读出用量行；排行榜自己的函数从这一步起也读它）、`self_host_badges_refresh`（计算）和上游的两个读取函数 `user_badges_compact`、`user_badges_full`。客户端角色都不能直接读这几张表，也不能调用这几个函数。
- **什么时候算。** 没有定时任务。有人打开排行榜、公开主页或成就页时，两个排行榜函数先让数据库算一遍——用量和上一次计算时不一样才算；没有变化的话，上一次计算过了十分钟才算一次。所以刚同步上去的用量，下一次打开就体现在成就里；作废设备、下榜这类不改动用量表的变化，最多十分钟后跟上。安装这一步时先按实例已有的用量算一遍。
- **在哪里看到。** 排行榜的每一行带着这个人最好的三枚（`badges`）和已获得的总数（`badge_count`），按工具分的榜上也有；公开主页显示已获得的成就；本人登录后看自己的主页和成就页时，还能看到每一枚的进度。
- **数字和榜单一致。** 「Token 巨擘」的数值就是这个人在「全部时间」榜上的用量，两边数的是同一批行。「领奖台」取他此时在总榜上的名次，最好的一次一直保留；下了榜的账号名次不再变，已经得到的照旧。
- **小实例上的样子。** 阈值是官方云的，照几百人的榜标的。实例里人少时人人都在前一百名以内，「领奖台」本来至少是铜、前三名是钻石；从第 21 步起，这样的榜上不再发这枚徽章，名次什么也不换（见「名次要榜够大才算徽章」）。「势头」要有一周用到一千万 Token，「尝鲜先锋」要一个模型有五个以上的账号用过，小实例上这两枚多半一直锁着（没有数值的成就没有行，页面显示为未获得）。
- **规模。** 计算要把用量表整个读一遍，数据库给这一次计算设了 60 秒的上限。超时，或者网关先断开了，那一次不算，成就保持上一次的结果，下一次打开再算；用量表很大的实例上，第一次计算会慢一些。
- **已经装好的实例**重新生成并执行一次安装文件就能补上这一步，然后再部署函数、重新构建网页，见下面的「日常维护 → 升级」。函数先于安装步骤部署上去也不会报错，只是显示没有徽章。

## 把徽章设为称号，以及放进 README 的徽章

徽章原先只能看。从 2.2.6 起，拿到一枚徽章的用户可以在成就页对它做两件事：设为称号，以及放在个人主页的最前面。

- **安装器加的东西。** 第 21 步 `21-self-host-badge-profile` 给 `tokentracker_user_settings` 加两列：`badge_title`（设为称号的那枚徽章）和 `showcase`（个人主页上优先展示的徽章，最多六枚，按选定的顺序）。配套两个数据库函数：`self_host_badge_profile` 读用户戴了什么，`self_host_badge_profile_save` 保存。能不能保存由数据库说了算：称号和展示位必须是这个用户已得到的徽章，最多六枚、每枚只能出现一次，点到的不是这些就拒绝，什么都不写。榜单读取用户的 `self_host_leaderboard_users` 从这一步起带着称号。客户端角色都不能直接读这两列，也不能调用这两个函数。
- **长什么样。** 登录后，成就页上一枚已获得的徽章点开，下面有两个开关：「设为称号」和「在个人主页优先展示」。称号跟在排行榜每一行和个人主页的名字旁边；手机上它替掉三枚小徽章。展示的几枚按选定的顺序排在个人主页成就栏的最前面。
- **谁能看到。** 名字显示在哪里，称号就跟到哪里，所以匿名上榜的用户照样戴着称号；下了榜的用户，除了自己的成就页，哪里都不显示称号。
- **部署函数改了什么。** `tokentracker-public-visibility` 换掉：它为已登录的用户本人保存这两样，和一直保存的几个开关放在一起。两个排行榜函数也换掉：榜单的每一项带着称号（`badge_title`），个人主页带着称号和展示的几枚（`showcase`）。重新构建的网页带上这两个开关，并显示称号。
- **已经装好的实例**重新生成并执行一次安装文件就能补上这一步，然后再部署函数、重新构建网页，见「日常维护 → 升级」。在这之前，实例的回应里没有这两样，也不保存，页面只在实例说明了自己保存这两样的地方才给出开关。

## 名次要榜够大才算徽章

「领奖台」这枚徽章看的是名次：按官方云的阈值，进前一百名是铜——那是照几百人的榜定的。只有几个人的榜上，人人都在前一百名以内，这枚徽章对谁都说不了什么。从第 21 步起，这样的榜上不再发它。

- **规则。** 榜上有名次的人少于这枚徽章最低一档的阈值时，不发等级，也不保留。这个数就是成就目录里那一个，在决定徽章的地方读出来，没有第二份。榜上的人多过它之后，再按各人此时的名次发；发过一次的榜以后一直发——榜够大时得到的徽章，不因为后来有人离开而收走。
- **安装器加的东西。** 第 20 步的刷新函数原样保留，换了个名字（`self_host_badges_refresh_ungated`）；各处调用的那个名字（`self_host_badges_refresh`）现在是包在它外面的一层：先跑原来的，再看它给了什么，榜太小时把这枚徽章从所有人那里拿走。另有一个读取函数 `self_host_badge_gate()`，说出现在扣着哪枚、榜上要有多少人。客户端角色不能调用这三个里的任何一个。这一步执行时会先把成就算一遍，所以实例原来在小榜上得到的这枚徽章，到这一步就没了。
- **长什么样。** 成就页上这枚徽章是锁着的，名字旁边有一个小标记，写着榜上需要多少人；点开详情，原来写「离下一级还差多少」的地方换成这句话。自己的徽章视图和自己的主页带着 `withheld`（一个列表，没有扣着的徽章时是空的）。
- **已经装好的实例**重新生成并执行一次安装文件就能补上这一步，见「日常维护 → 升级」。在这之前，「领奖台」照原来的方式发。

## 放进 README 的徽章，和嵌在网页上的卡片

同一次部署还带来两个函数，都是公开的，因为 `<img>` 不带密钥：`tokentracker-badge-svg` 是 shields.io 风格、只带一个数字的小徽章，`tokentracker-embed-svg` 是 README 或网页上嵌的那张宽的个人卡片。官方云上它们读的是定时任务刷新的快照；在你的实例上，它们读的是榜单——每次被请求时按用量表现算，显示的就是这个人在榜上那一行的数字。

```text
https://api.example.com/functions/tokentracker-badge-svg?user_id=<用户 ID>&metric=tokens&period=total
https://api.example.com/functions/tokentracker-badge-svg?user_id=<用户 ID>&metric=rank&period=week&label=My+rank
https://api.example.com/functions/tokentracker-embed-svg?user_id=<用户 ID>&theme=dark&period=total
```

- **徽章显示什么。** `metric` 可以是 `tokens`、`cost` 或 `rank`，`period` 可以是 `week`、`month` 或 `total`，默认是 tokens 和全部时间。`label` 和 `color` 设左边和右边的文字与颜色，`style=flat-square` 是直角，`compact=0` 把数字写全。名次徽章的名字就是榜单上显示的那个名字，匿名上榜的是「Anonymous」。卡片接受 `theme`（`light` 或 `dark`）和 `period`。
- **谁拿得到。** 和榜单一致：关掉上榜的账号拿到一张写着「private」的图；这段时间没有用量的账号、或者根本不是账号的 ID，拿到「not found」；没法处理的请求拿到一张写着哪里不对的图，状态码也对得上。图片上永远不会出现榜单不显示的数字；这两个函数不读令牌，谁去要同一个人的徽章，拿到的都一样。
- **在个人主页上。** 以一个在榜上的主页的主人身份登录，页面上的「复制 README 徽章」给出卡片的 Markdown，链接到个人主页。它只在实例有这个函数时才出现：页面会先为自己的徽章问一次，没做过这次部署的实例在那里返回 404，页面就不会给出一个只会显示破图的东西。
- **卡片上写着你的站点。** 上游的卡片在名字下面写着「tokentracker.cc」；在你的实例上写的是 `TOKENTRACKER_DASHBOARD_URL` 里的地址（主机名和路径），没有设置时保留上游的那一个字。
- **规模。** 每次请求都按这段时间把榜单现算一遍，和打开榜单一样，受同一个 8 秒上限约束；超时的那次请求拿到写着「lookup failed」的图。回答可以让浏览器或 CDN 保留六十秒（响应头里就是这么写的），所以一个 README 被很多人打开时，不是每个人打开都现算一遍。

## 合并重复的设备记录

同一台电脑改过名、换过身份，或者它的历史是从别的服务器（例如官方云）导入过来的，账号下就会有两条设备记录，总计里同一段用量算两遍。在网页仪表盘「用量」页的设备卡片里，把鼠标放到旧的那一行上，点合并图标，选要保留的那条：面板先列出合并的结果（这条记录的全部历史用量里，多少是另一条已经有的，多少会补进去），点「合并」才执行。

- **规则。** 按天比较，全部来源和模型合在一起算。两条记录同一天都有用量时，取较大的那个，不相加；旧记录在某一天比保留的那条多出来的部分，按那一天它自己各条记录的比例摊开后补入；只有旧记录才有的日子，原样搬过去。所以把哪一条并入哪一条，最后的总计都一样。只有按天的总量、没有逐小时明细的导入记录，交给设备自己上报的逐小时历史去覆盖，正是它最合适的用法。
- **这是给同一台设备用的。** 两台不同的电脑合并以后，同一天只会留下较多的那一个，不要合并。
- **之后。** 旧记录作废（不删除），它的上传令牌转给保留的那条：还拿着旧令牌的客户端会继续上传到保留下来的记录里，不会再登记出第三条。旧记录的名字如果是账号自己改过的，而保留的那条没有改过名字，保留的那条会沿用这个名字。
- **不能撤销，但留有记录。** 每次合并在 `tokentracker_device_merges` 里留一行：两条记录、各项数量，以及没有再计一遍的那些行（`dropped`，原样保存），管理员可以据此把一次合并改回去。客户端角色不能读这张表。

## 日常维护

- **备份。** 把数据库导出、`.env` 和文件存储放在一起备份，和服务器分开保存，并且实际演练一次恢复。镜像里 PostgreSQL 自带的工具版本可能和数据库版本不一致，导出和恢复要用同一个版本的 `pg_dump` 和 `pg_restore`。
- **升级。** 先备份，并记下当时的仓库提交和 InsForge 版本。然后重新生成并执行安装文件（内容没变的步骤会自动跳过，已安装的步骤如果被改过会报错，而不是悄悄覆盖），再重新构建、部署函数，最后重新构建网页。
- **把 2.1.0 之前装的实例升上来。** 这样的实例是 16 步、14 个函数，上面升级的三个部分都要做：安装文件补上 `15-cloud-order-columns`（计费函数要读的列）和 `16-official-account-links` 两步；部署函数会多出第 15 个，`tokentracker-official-link`，账号卡片靠它；重新构建的网页带上使用它的账号页面。三样没做齐之前，在实例上绑定官方云账号会报错，其他功能不受影响。本分支自己的在线版也要先完成这次升级，卡片才能用。
- **把 2.1.2 及之前装的实例升上来。** 安装文件多出第 17 步：排行榜用的表、视图和两个数据库函数，以及在用量表上建的一个按时间的索引（用量表很大时这一步会短暂挡住写入）。函数多出三个：`tokentracker-public-visibility`、`tokentracker-leaderboard`、`tokentracker-leaderboard-profile`。重新构建的网页带上排行榜页面和「公开主页」卡片。已有的账号不用做任何事，升级后就在榜上；不想上榜的账号自己关掉即可，见「排行榜和公开主页」。
- **把已有第 17 步的实例升上来。** 安装文件多出第 18 步 `18-self-host-device-badges`：设备徽章借以在账号各设备间共享的表，以及合并它们的函数。部署函数会多出第 19 个，`tokentracker-device-badges`。重新构建的网页带上使用它的成就页面。三样没做齐之前，这三个徽章仍只留在各自的设备上，其他功能不受影响；见「设备上计算的徽章」。
- **把已有第 18 步的实例升上来。** 安装文件多出第 19 步 `19-self-host-device-merge`：记录每次合并的表，以及把一条设备记录并入另一条的数据库函数。部署函数会多出第 20 个，`tokentracker-device-merge`。重新构建的网页带上设备卡片里的合并操作。三样没做齐之前，卡片上没有合并的图标，其他功能不受影响；见「合并重复的设备记录」。
- **把已有第 19 步的实例升到 2.2.5。** 安装文件和数据库都没有变化。重新部署函数会换掉两个排行榜函数：`tokentracker-leaderboard` 和 `tokentracker-leaderboard-profile`，它们的回应改成上游 v1.5.56 的形状：榜单的回应带一份工具清单（`tools`，每个工具有人数和 Token），每个人的条目带按工具的用量（`tool_tokens`，带上 `tools=1` 时才有），带 `agent=<工具>` 时是按这个工具的用量排的榜。2.2.4 的网页要读的 `sources` 和 `by_source` 还在，所以只换函数不换网页时，旧网页照旧显示它那一版按工具分列的榜。重新构建的网页据此画出工具榜，以及按时刻筛选、分析表、本机额度账号、两张新海报、更新标志和第四枚徽章。两样先后无所谓。见「排行榜和公开主页」。
- **把已有第 19 步的实例升到 2.2.6（已经升到 2.2.5 的也一样）。** 安装文件多出两步。第 20 步 `20-self-host-usage-badges`：十二枚成就所用的三张表和四个函数。第 21 步 `21-self-host-badge-profile`：用户设为称号的徽章、个人主页上优先展示的几枚，以及「名次要榜够大才算徽章」的规则。重新部署函数会换掉三个——再换一次两个排行榜函数 `tokentracker-leaderboard` 和 `tokentracker-leaderboard-profile`，以及 `tokentracker-public-visibility`——并新增两个，`tokentracker-badge-svg` 和 `tokentracker-embed-svg`：实例从 20 个函数变成 22 个。另外三个带用量汇总的函数（`tokentracker-account-summary`、`tokentracker-account-daily`、`tokentracker-account-model-breakdown`）也和 2.2.5 的包不一样：随上游 v1.5.59，FreePi 的推理 Token 不再重复计费。重新构建的网页带上「功能对比」里的新说法、称号和展示的开关、README 徽章、成就墙的分享图，以及靠成就解锁的三款主题。三样没做齐之前，这一块和 2.2.5 一样（锁着），其他功能不受影响；先执行安装文件，再部署函数；见「按用量算出的成就」「把徽章设为称号，以及放进 README 的徽章」和「放进 README 的徽章，和嵌在网页上的卡片」。
- **第四枚徽章「专情模型」（2.2.5）。** 安装文件和数据库都没有变化：那张表每个徽章一行，徽章叫什么名字都放得下。重新部署函数会换掉 `tokentracker-device-badges`，只有它列着一份报告里可以有哪些徽章。实例还没有换之前，桌面程序在那里只报另外三枚，这一枚只显示每台设备自己算出来的。
- **价格表（2.2.5）。** 重新部署函数还会换掉三个在实例上算账号金额的函数：`tokentracker-account-summary`、`tokentracker-account-daily` 和 `tokentracker-account-model-breakdown`，它们带的价格表多了这一版新增的模型（MiniMax-M4-Highspeed、GPT-6.3 Astra 和它的 Healthcare 版、GPT-6.1 Terra Healthcare、GPT-6 Luna Healthcare、Antigravity 的几个变体）。实例还没有换之前，账号口径（各台设备合计）的金额里，这些模型按旧价格表算；本机口径的金额由桌面程序自己算，不受影响。
- **换密钥。** 改了 `.env` 里的密钥后，在管理界面或用部署脚本的 `--env-file` 更新函数用到的值。数据库密码在首次初始化之后改 `.env` 是不生效的。
- **容量。** 用量上传每次多大取决于使用情况。反向代理对请求体都有上限（nginx 默认 1 MB），上传报 413 的时候把它调大。

## 有人忘记密码，而实例没有配置邮件服务

每台服务器的账号是分开的，密码也是。实例没有配置邮件服务时，应用里的「忘记密码」走不通：服务器回答 `No email provider is configured.`。从 2.1.2 起，登录窗口遇到这种回答会直接说明这一点，并请用户来找实例的管理员。登录时看到「邮箱或密码不对」，账号本身通常没有问题，只是输入的密码和注册时存下的不一致。

两种做法任选其一：

- **让用户自己重置。** 给 InsForge 配置邮件服务（SMTP 或 Resend），「忘记密码」就能用，以后也不用管理员插手。
- **由管理员设一个新密码。** InsForge v2.3.5 没有给管理员设置用户密码的接口，要直接写数据库。在实例的服务器上执行，容器名换成自己的（`docker ps` 里带 `insforge` 和 `postgres` 的那两个）：

  ```bash
  EMAIL='user@example.com'
  # 新密码只从键盘读入：不进命令历史，也不写进文件。
  read -rs -p "New password: " NEW_PASSWORD; echo
  # 在 InsForge 的容器里生成哈希：和用户注册时用的是同一个库、同样的强度（bcrypt，10 轮）。
  HASH=$(printf %s "$NEW_PASSWORD" | docker exec -i tokentracker-insforge-1 node -e '
    const bcrypt = require("bcryptjs");
    let password = "";
    process.stdin.on("data", (chunk) => { password += chunk; });
    process.stdin.on("end", () => process.stdout.write(bcrypt.hashSync(password, 10)));
  ')
  # 先把这一行备份下来。文件里是旧的密码哈希，只给管理员读。
  docker exec tokentracker-postgres-1 psql -U postgres -d insforge -At -F ' | ' \
    -c "select id, email, password from auth.users where lower(email) = lower('$EMAIL')" > auth-user-before.txt
  chmod 600 auth-user-before.txt
  docker exec tokentracker-postgres-1 psql -U postgres -d insforge -v ON_ERROR_STOP=1 \
    -c "update auth.users set password = '$HASH', updated_at = now() where lower(email) = lower('$EMAIL')"
  unset NEW_PASSWORD HASH
  ```

  2026-12-06 在本分支的在线版（InsForge v2.3.5）上用一个测试账号核对过这套命令：设成新密码后，新密码能登录、旧密码被拒；用同样的 `update` 写回原密码的哈希后，原密码恢复有效。账号下的用量记录不受影响。要撤销，把备份文件里第三栏的旧哈希写回 `password` 即可。

## 用 GitHub、Google 或微软账号登录

实例默认只用邮箱和密码。InsForge 平台自己还能用 GitHub、Google 和微软的账号来注册和登录，网页和本分支的桌面程序在实例列出哪种方式时就会显示对应的按钮——这部分两边都是现成的，不用部署任何东西，也不用重新构建网页。要做的只有一件：在每个平台登记一个应用，再把它登记到实例上。

**先在各平台登记应用。** 回调地址三种方式都填实例自己的接口域名。它由第 1 步里改过的 `API_BASE_URL` 拼出来，不是网页的域名：

| 方式 | 在哪里登记 | 回调地址 |
| --- | --- | --- |
| GitHub | 头像 → Settings → Developer settings → OAuth Apps → New OAuth App | `https://api.example.com/api/auth/oauth/github/callback` |
| Google | Google Cloud 控制台 → APIs & Services → Credentials → Create credentials → OAuth client ID，类型选 Web application | `https://api.example.com/api/auth/oauth/google/callback` |
| 微软 | Microsoft Entra 管理中心 → App registrations → New registration → Authentication → Add a platform → Web | `https://api.example.com/api/auth/oauth/microsoft/callback` |

微软那一步的「支持的账户类型」要选同时包含个人 Microsoft 账户的那一项，个人账户才登得进来：InsForge 发给微软的登录请求用的是 `login.microsoftonline.com/common`。登记后记下每个应用的 client id 和 client secret。

**再登记到实例上。** InsForge 把这些设置存在数据库里。它的 `.env` 里有 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`MICROSOFT_CLIENT_ID`、`MICROSOFT_CLIENT_SECRET` 六项，但只在启动时读一次，而且只在该方式还没有配置时才写进数据库：实例跑起来之后再填，改文件、重启都不生效。所以用管理接口来登记，随时可用，不用重启。

把 client id 和 secret 写进一个小文件 `signin.env`，只写登记了的那些方式，并且只让自己能读：

```dotenv
GITHUB_CLIENT_ID=…
GITHUB_CLIENT_SECRET=…
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
MICROSOFT_CLIENT_ID=…
MICROSOFT_CLIENT_SECRET=…
```

在有 `admin-key` 文件的机器上、仓库根目录里运行（`admin-key` 的做法见第 3 步）：

```bash
chmod 600 signin.env
node server/self-host/configure-signin.cjs --api https://api.example.com --key-file ./admin-key \
  --providers-file ./signin.env --dashboard-url https://dashboard.example.com
```

脚本做三件事，打印出来的只有方式的名字和结果，不打印任何密钥：

- **登记。** 实例上还没有的方式添加，已有的更新——换了 secret 也这样再登记一次。文件里没写的方式不动，已经登记在实例上的也不会被删。
- **收紧登录后回到哪里。** 把网页的 `https://dashboard.example.com` 和桌面程序的 `tokentracker://auth/callback` 放进实例的允许清单。清单原来是空的话，就从“任何地址都可以”变成只有这两个。空着不是小事：地址不受限时，别人可以发起一个登录、让它结束后落在自己的页面上，被引来完成登录的人，账号就落进别人手里。所以登记第三方登录时，把 `--dashboard-url` 一并传上。
- **检查。** 对每种方式、每个回到地址，请实例起一个登录，到给出跳转地址为止，不会真的连到 GitHub、Google 或微软。实例发给平台的回调地址也会打印出来：它和你登记的不一样时，说明 `API_BASE_URL` 和你访问实例用的地址不一致，照打印出来的那个去平台改。

不带 `--providers-file` 和 `--dashboard-url` 时脚本只检查，不改任何东西。只想看实例现在提供哪些方式的话，不需要管理员 key：

```bash
curl -s https://api.example.com/api/auth/public-config
```

`oAuthProviders` 列出的就是登录页上会出现的按钮，例如 `["github","google","microsoft"]`。要改或去掉某种方式，也可以在 InsForge 的管理界面里做（`https://api.example.com/dashboard`，用第 1 步里的管理员账号登录，左侧的 Authentication）。

**账号怎么对应。** 用 GitHub、Google 或微软账号登录时，实例按邮箱找已有的账号：已有账号的邮箱和平台返回的一致，就并到那个账号上，用量都在原来那里，不多出一个新账号；没有才新建。所以已经在实例上有账号的人，用同一个邮箱的第三方账号登录，进的就是自己的账号。

**要知道的一点。** 并账号时，实例不检查已有账号的邮箱是不是本人验证过的。实例开放注册、又不要求验证邮箱时（InsForge 的默认设置就是这样），别人可以先用一个不属于他的邮箱注册，等邮箱的主人第一次用第三方账号登录，进的就是这个别人设了密码的账号，之后同步上来的用量他也看得到。已经在实例上有账号的人不受影响，受影响的是此后才第一次登录的人。不开放注册的实例没有这个问题；开放的实例上，这是 InsForge 平台目前的行为（v2.3.5 和它此后的源码都是如此），本分支改不了。

这一节是照 InsForge v2.3.5 的源码写的：脚本走的路由、状态码和回答的形状都来自源码，脚本自带一个照同样路由写的假实例来测。2026-12-13 在本分支的在线版上确认过，实例对三种方式、两个回到地址的回答和源码一致（那时还没有登记任何应用，所以回答都是“尚未配置”）。带真实应用的完整登录还没有在任何实例上从头走过一遍。

## 换成你自己的品牌和链接

部署出来的网页默认是社区版的样子：链接指向本分支的仓库和发布，页脚写明这是社区版、全部免费。如果你要把它变成完全属于你的实例，改这几处就够了：

| 想改的东西 | 位置 |
| --- | --- |
| 仓库、下载、Issue 链接 | `desktop/dashboard/src/lib/config.ts` 里的 `REPO_URL`、`ISSUES_URL`，以及 `RELEASES_URL` 派生出的下载地址 |
| 站点名称、SEO 描述 | `desktop/dashboard/src/content/copy.csv` 的 `landing.meta.*`、`share.meta.*`；各语言在 `src/content/i18n/<locale>/marketing.json` |
| 价格、条款、隐私 | `desktop/dashboard/public/pricing.html`、`terms.html`、`privacy.html` |
| 站点地图、robots、llms.txt、feed | `desktop/dashboard/public/` 下的同名文件，里面的 `__TOKENTRACKER_SITE_ORIGIN__` 由构建替换成 `VITE_TOKENTRACKER_SITE_URL` |

**关于统计。** 网页构建默认不接第三方行为分析：没有设置 `VITE_POSTHOG_KEY` 时不发送任何事件，也不加载分析脚本。想接自己的分析就构建时传这个变量；桌面程序内置的匿名统计由 `TOKENTRACKER_NO_TELEMETRY=1` 控制，两者互不影响。

## 已知问题

这些是自托管目前真实存在的问题，本分支只在文档里说明；第一条升级到 2.1.0 的安装文件就解决了，其余几条还没有在代码里修。

- **2.1.0 之前装的实例上，账单接口返回 503。** 用 16 步的安装文件装的实例上，`/functions/tokentracker-billing` 读取账号时一律返回 503 `billing_operation_failed`：它列出用户的订单时要用到 `tokentracker_cloud_orders` 的四列，而旧的安装文件没有建这四列，所以网页显示不出免费成员的身份。2.1.0 的安装文件补上了它们（`15-cloud-order-columns`）。2026-12-01 在本机的 InsForge v2.3.3 上核对过两种情形：用 2.1.0 的服务端安装包从零安装；以及从 v2.0.0 标签的 16 步建库结果，用 2.1.0 的安装文件和函数升级。升级前这个接口返回 503，升级后返回 200 和 `"hosting_mode":"self_hosted"`；不带令牌返回 401 `sign_in_required`。
- **网页空状态里的安装提示还指向官方 npm 包。** 账号还没有数据时，网页会提示运行 `npx --yes tokentracker-cli init`，那是上游发布的包，默认连官方云。社区版目前以桌面安装包为主要分发方式，这条提示还没改；照它做的话，装下来的是官方 CLI。
- **从官方云迁移数据时，迁移量可能算高。** 同一个 `(hour_start, source, model)` 只保留 `total_tokens` 最大的一条，而客户端的 `queue.jsonl` 是不断累加的快照。迁移时每个键取最大值再上传，不要把队列逐行求和。

下面几条来自早先的一次自部署记录，当时基于更早的代码，我们在当前代码上没有复现，改数据库或函数时可以参考：

- 新建或修改 RPC 后调用报 404：PostgREST 有结构缓存，执行 `NOTIFY pgrst, 'reload schema';`。
- 改了函数的返回类型但不生效：`CREATE OR REPLACE FUNCTION` 不能改返回类型，要先 `DROP FUNCTION`。
- 在 linux/arm64 上 `npm ci` 失败：一个原生依赖没有 arm64 的预编译包。在 x64 机器或 macOS 上构建函数，再把产物传到服务器。

## 这个目录里有什么

| 路径 | 内容 |
| --- | --- |
| `self-host/` | 安装器（`install.cjs`）、函数构建（`build-functions.cjs`）、函数部署（`deploy-functions.cjs`）、登记 GitHub / Google / 微软登录（`configure-signin.cjs`）、安装清单（`manifest.cjs`）、建库脚本（`baseline.sql`、`aggregation.sql` 等），五个函数里本分支自己写的那段（`functions/`），以及给开发者用的验收工具（`acceptance.cjs`） |
| `migrations/` | 官方数据库的迁移历史（PostgreSQL），共 59 个。**不要在新数据库上执行**，安装器会从这里挑出需要的部分 |
| `cloudflare/` | 官方托管云的新后端（Cloudflare Worker）的源码。它和上游的账号、支付、公开排行榜以及官方域名绑在一起，**不支持自托管** |
| `docs/` | 上游写的自托管文档原文 |

还有一部分服务端代码不在本目录：**后端函数的源码**在 [`desktop/dashboard/edge-patches/`](../desktop/dashboard/edge-patches/)。它们和仪表盘共用类型定义，所以上游放在 `dashboard/` 下；本分支为了每周同步上游时不产生大量冲突，没有移动它们。`build-functions.cjs` 会从那里读取自托管需要的 24 个。排行榜的两个函数和两张图片的函数只取其中处理请求之前的部分，处理请求的代码是本分支自己写的，在 `self-host/functions/`。

## 官方云和自部署实例各走哪里

客户端按所选的地址决定去向。选**官方地址**时，读取和上传走 `https://api.tokentracker.cc`（上游从 v1.5.31 起换成了 Cloudflare）；选**自部署实例的地址**时，读取和上传都走实例自己的地址和 anon key，不经过官方。

绑定官方云账号会多出一种请求，而且只在用户主动操作时发生：桌面程序的本地服务向 `https://api.tokentracker.cc` 登录一次，实例上的 `tokentracker-official-link` 函数再调用官方接口核实拿到的令牌。用量数据两个方向都不走。

从官方云导入历史用量（仅桌面程序，2.2.4 起）同样只在用户主动操作时发生，方向和绑定相反。桌面程序自带的本地服务先替用户向官方接口登录一次；随后面板用换来的令牌，从用户自己的电脑直接读取官方云上这个账号的设备清单和按天的用量，再经过每个设备上传都要走的 `tokentracker-device-token-issue` 和 `tokentracker-ingest` 传给实例。实例收到的只有用量：每带过来一台设备，就多一条平台为 `import` 的设备记录，名字由用户界面语言里「官方云」的说法和原设备的名字组成。官方的邮箱、密码和令牌都不会到达实例，实例也不需要为此升级。

从文件导入历史用量（2.2.4 起）不碰官方云，是给官方云不开放历史时（没有订阅或试用，或者订阅结束超过 30 天）用的另一条路，网页上也能用。用户选一个桌面程序用「导出本机用量」保存的文件——官方程序的或本程序的，两边写的是同一种文件——网页或桌面程序在这台设备上读它，再经过同样那两个函数 `tokentracker-device-token-issue` 和 `tokentracker-ingest` 交给实例。实例收到的只有用量：文件来自的那台电脑有一条平台为 `import` 的记录，名字由原机器名和「文件导入」组成；同一台电脑日后再导出的文件落在同一条记录里，同一个小时只保留较多的那个数，不会翻倍。在桌面程序里，如果文件就是这台电脑自己的导出，程序会先问自带的本地服务这台电脑自己的历史有哪些天（`/api/local-usage` 和本地的 `tokentracker-usage-daily`），只带过来本机上已经没有的日子——工具清理旧文件之后，官方程序攒下的那部分；本地服务答不上来，或者这是在网页上，就整份带过来，窗口里会说明：这台电脑也在往这里上传的话，到「用量」页把两条记录合并。实例同样不需要升级。

2026-12-13 在本分支的在线版上，用测试账号把一个 3 行的文件走这条路上传过：记录建了出来，同一个文件再传一次落在同一条记录里，读回来的用量没有变多。窗口本身在隔离的浏览器里，对着照实例和本地服务的回答写的替身走了一遍：另一台电脑的文件、本机文件只补缺的日子、没有要带过来的日子、本机历史读不到、损坏的文件，中英文都有，也在网页地址下走了一遍（那里不问本地服务）。

在自部署实例上，用户已登录且「云同步」开关打开时，桌面程序的仪表盘还会把本机计算的四个徽章通过 `tokentracker-device-badges` 报给实例（2.2.5 起有第四枚「专情模型」；实例还没有换上 2.2.5 的这个函数时，只报前三个）：只报结果（等级、数值和每个等级的达成时间），不含用量、项目或设备。开关关着时只读取。

## 相关文档

- [docs/self-hosting.zh-CN.md](docs/self-hosting.zh-CN.md)、[docs/self-hosting.md](docs/self-hosting.md)：上游的自托管总览
- [docs/self-hosting-backend.md](docs/self-hosting-backend.md)：后端安装细节与验证证据
- [docs/self-hosting-status.md](docs/self-hosting-status.md)：实现状态与剩余门槛
- [InsForge 自部署说明](https://github.com/InsForge/InsForge#self-hosted-docker-compose)
