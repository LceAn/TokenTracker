# 开通 GitHub、Google 和 Microsoft 登录

站点维护者可以先接入一家。网页读取当前实例的公开配置，已开通的方式才会出现在登录页。已有的邮箱登录继续可用。此工具管理 InsForge 实例中的登录配置，应用登记由站点所有者在各平台完成。

## 1. 安装工具

完整 Server 包已包含 `configure-signin.cjs`。在解压目录执行 `node configure-signin.cjs --help` 即可。旧脚本可继续使用兼容命令 `tt-signin`。下文的 `dunetally-signin` 可以直接替换为 `node configure-signin.cjs`。

只管理登录时，可单独下载同版的 `DuneTally-Signin-*.tgz` 和 `.sha256` 到空目录。在受信任的机器上使用维护中的 Node.js 版本和 npm。工具最低支持 Node.js 20.11，推荐 24 LTS。以下命令在 Linux 或 macOS 上运行，安装不需要从 npm 拉取依赖。

```sh
sha256sum -c DuneTally-Signin-*.tgz.sha256
npm install --global --prefix "$HOME/.local" --offline \
  --ignore-scripts --no-audit --no-fund ./DuneTally-Signin-*.tgz
export PATH="$HOME/.local/bin:$PATH"
dunetally-signin --help
```

macOS 没有 `sha256sum` 时使用 `shasum -a 256 -c`。Windows 可直接用完整包内的 Node 命令，并限制配置文件的 NTFS 访问权限。若从源码构建小包，在仓库根目录执行 `node server/self-host/package-signin.cjs ../dist-signin`。

## 2. 先生成回调清单

`--plan` 只在本机验证参数并打印计划，既不访问服务器也不读取管理密钥。把示例域名换成实际访问的两个 HTTPS 域名。`API` 是后端地址，`SITE` 是用户访问的网页地址。登录回调属于 API 域名。

```sh
API=https://api.example.com
SITE=https://dashboard.example.com
dunetally-signin --api "$API" --dashboard-url "$SITE" --minimum 15 --plan
```

以下为社区站点登记用的完整地址。自部署时用上一步输出的值，保留协议、路径和大小写，末尾不加斜线。

| 提供商 | 应用设置 | 社区站点回调 |
| --- | --- | --- |
| GitHub | OAuth App 的 Authorization callback URL | `https://token-api.lcean.com/api/auth/oauth/github/callback` |
| Google | Web application 的 Authorized redirect URIs | `https://token-api.lcean.com/api/auth/oauth/google/callback` |
| Microsoft | Microsoft Entra 中 Web 平台的 Redirect URI | `https://token-api.lcean.com/api/auth/oauth/microsoft/callback` |

- 在 [GitHub OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app) 创建 OAuth App，Homepage URL 使用网页域名。不同环境各建应用。
- 按 [Google Web Server 指南](https://developers.google.com/identity/protocols/oauth2/web-server) 配置品牌、受众和测试用户。选择 Web application，填写回调，按实际用途申请最少的身份信息。
- 按 [Microsoft Entra 应用注册指南](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) 选择所需的账号类型。登记 Web 回调，记录 Application (client) ID 和客户端机密的 **Value**，另记有效期。Secret ID 不用于登录。

## 3. 放好凭据

准备两个私有文件。`admin-key` 只放本实例的管理密钥值，`signin.env` 只放 OAuth 应用的一对或多对凭据。管理员可以直接在服务器上编辑。路径在网站根目录、Git 工作区和备份公开目录之外。不要把密钥放进命令行、聊天、网页环境变量或截图。

```sh
umask 077
PRIVATE="$HOME/.config/tokentracker"
mkdir -p "$PRIVATE"
chmod 700 "$PRIVATE"
dunetally-signin --init "$PRIVATE/signin.env"
chmod 600 "$PRIVATE/admin-key" "$PRIVATE/signin.env"
```

`--init` 会拒绝覆盖现有文件。若要沿用已有的凭据文件，跳过生成步骤。编辑文件时每项单独占一行，在等号右侧填入值，保留未登记的空行。仅配置 GitHub 就只填写中间两项。

```text
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
```

同一项重复或一对只填了一项，工具会在更新前停止。服务端会保存生效的应用配置。不要把整个 InsForge 的环境文件当作函数配置上传。

## 4. 预检、接入和读回

```sh
signin() {
  dunetally-signin --api "$API" --dashboard-url "$SITE" \
    --key-file "$PRIVATE/admin-key" --providers-file "$PRIVATE/signin.env" \
    --minimum 15 "$@"
}
signin --plan
signin
signin --check
```

- 在主机本地访问管理 API 时，把函数中的 `--api "$API"` 换成 `--api http://127.0.0.1:7130 --public-api "$API"`。`API_BASE_URL` 必须与公开 API 域名一致。管理请求不跟随重定向。
- `--check` 只发起读取与授权入口检查，检查指定提供商是否在网页公开列表中，核对网页与桌面端的回调。若还没有提供商，检查成功只代表现有设置一致。
- 正式接入会新增或更新填写完整的应用，保留未填的应用。它补齐网页根地址、`/login`、`/reset-password` 和 `tokentracker://auth/callback`，保留已有的明确地址。遇到通配符先停止，站点维护者需逐条确认已有地址仍受控。`--minimum 15` 只提高新密码下限，不重置现有口令。
- 多项写入依次执行。中途失败时先读回，再只补齐缺失的设置。工具不打印管理密钥、应用密钥、授权链接或响应正文。

## 5. 验证真实登录

在隐私窗口打开 `/login`，检查只出现已登记的按钮。用专门的测试账号完成同意、回站、退出、再登录，检查取消授权能回到登录页。再从 `/themes` 的发布操作登录，确认原稿仍在并且需要再次确认才会公开。最后使用支持该登录方式的桌面端完成系统浏览器回跳。

检查工具只核对授权起点和回调，不会代替真实用户授权，也不会验证应用密钥能否成功换取登录态。已有邮箱账号请先用原方式确认身份，不要假定同名或同邮箱的外部账号必然合并。排障时保留提供商名称、时间和状态码即可。

## 6. 轮换与停用

回调差异优先核对域名、反向代理和 `API_BASE_URL`。若平台限制测试用户，按受众设置授权。新密钥生效并完成实际登录验证后，再撤销旧密钥。清空一对配置不会自动停用已经开通的提供商。需要停用时在 InsForge 的身份验证配置中禁用对应应用，再在提供商控制台撤销凭据。保留可用的管理员和邮箱登录路径。

卸载本地工具不影响服务端配置。使用 `npm uninstall --global --prefix "$HOME/.local" dunetally-signin` 卸载。应用密钥由站点所有者单独保管和销毁。登录防护依据可参考 [OAuth 2.0 安全实践 RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)。
