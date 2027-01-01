# Install Token Tracker Server

The Server release contains the public site, private dashboard, backend functions, database installer, community upgrade and sign-in tools. It has its own version. Updating the website does not require a desktop update. [简体中文](PACKAGE.md)

## Verify the release

Use a clean directory for one archive and its matching checksum. Confirm the expected digest through a trusted release channel. On Linux, run the following commands.

```sh
sha256sum -c TokenTracker-Server-*.tar.gz.sha256
tar -xzf TokenTracker-Server-*.tar.gz
cd TokenTracker-Server-*/
sha256sum -c SHA256SUMS
cat server.json
```

Check the release version, source revision, companion desktop version, schema and function list. The archive contains public placeholders. Bring your own platform, database, TLS certificates and credentials.

## Prepare the platform

Follow step 1 of `platform.en.md` and the [InsForge installation guide](https://github.com/InsForge/InsForge#self-hosted-docker-compose). Use a separate instance with InsForge auth tables and API roles. Point API_BASE_URL and VITE_API_BASE_URL at your public HTTPS API origin. Limit the database, admin interface and container ports to trusted networks. Use a maintained Node.js release, preferably 24 LTS. The scripts require at least 20.11.

Configure PGHOST, PGPORT, PGUSER, PGDATABASE and a private .pgpass file. Confirm the target with `psql -X -c '\conninfo'`. Save the old website, functions, proxy configuration and authentication settings. Keep the administrator key and the public anonymous key in separate files outside the site. Test database restoration in isolation.

```sh
set -eu
umask 077
SITE=https://dashboard.example.com
API=https://api.example.com
PRIVATE="$HOME/.config/tokentracker"
chmod 700 "$PRIVATE"
chmod 600 "$PRIVATE/admin-key" "$PRIVATE/public-anon-key"
BACKUP=$(mktemp -d "$PRIVATE/backup.XXXXXXXX")
pg_dump -Fc -f "$BACKUP/instance.dump"
pg_restore --list "$BACKUP/instance.dump" > "$BACKUP/contents.txt"
curl -fsS "$API/api/health"
```

For administration on the host, replace `--api "$API"` with `--api http://127.0.0.1:7130`. Supply `--public-api "$API"` to sign-in commands when using the loopback address.

## Install a new instance

Run the installer with a privileged database account. This enables self-hosted mode. The functions environment file contains just the dashboard URL used for device authorization. After deployment, skip the community upgrade and continue to sign-in.

```sh
psql -X -v ON_ERROR_STOP=1 -f install.sql
printf 'TOKENTRACKER_DASHBOARD_URL=%s\n' "$SITE" > "$BACKUP/functions.env"
node deploy-functions.cjs --api "$API" --key-file "$PRIVATE/admin-key" \
  --env-file "$BACKUP/functions.env" functions
```

## Upgrade an existing theme service

For an installation with step 22, 23 or 25, apply the incremental update. It checks recorded steps, adds missing community tables and deploys only the theme function. Step `26-self-host-menubar` updates the list query for menu bar filtering. Existing designs, identifiers, stars and reports are preserved. Investigate checksum differences before proceeding. Test other baselines against a database copy first.

```sh
psql -X -c "SELECT step FROM public.tokentracker_self_host_installations ORDER BY installed_at DESC LIMIT 6"
psql -X -v ON_ERROR_STOP=1 -f themes/upgrade.sql
node deploy-functions.cjs --api "$API" --key-file "$PRIVATE/admin-key" themes
```

## Set up authentication

Preview return destinations offline. After reviewing existing destinations and clients, apply the settings, then verify. The tool raises the minimum for new passwords only when needed. Review SMTP, verification and password recovery with a test account.

```sh
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" --minimum 15 --plan
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" --minimum 15 \
  --key-file "$PRIVATE/admin-key"
node configure-signin.cjs --api "$API" --dashboard-url "$SITE" --minimum 15 \
  --key-file "$PRIVATE/admin-key" --check
```

To enable third-party providers, register a Web application at [GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app), [Google](https://developers.google.com/identity/protocols/oauth2/web-server) or [Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app). Use the exact public callback printed by the offline plan. Run `node configure-signin.cjs --init "$PRIVATE/signin.env"` once, then fill in one or more pairs. Repeat the sign-in commands above with `--providers-file "$PRIVATE/signin.env"`. The check inspects the start of each flow. Complete a real sign-in, cancellation and sign-out with a dedicated account after registration.

## Prepare and publish the site

```sh
export VITE_TOKENTRACKER_SITE_URL="$SITE"
export VITE_INSFORGE_BASE_URL="$API"
export VITE_INSFORGE_ANON_KEY="$(cat "$PRIVATE/public-anon-key")"
node configure-web.cjs ./web-ready
node security-headers.cjs ./web-ready ./site-headers.conf
unset VITE_INSFORGE_ANON_KEY
curl -fsS "$API/functions/tokentracker-themes"
```

Only the contents of web-ready belong under the document root. Give the web process read access to public files only. Review operator identity, privacy and terms for your own installation. Keep the headers file outside the web root. Regenerate it for each build. A third argument pointing to the previous website directory adds temporary support for the earlier bootstrap scripts.

```nginx
root /srv/tokentracker/current;
index index.html;
include /etc/nginx/snippets/tokentracker-headers.conf;
location /assets/ { try_files $uri =404; expires 30d; }
location /docs/ { try_files $uri =404; }
location / { try_files $uri $uri.html $uri/ /index.html; expires -1; }
```

Validate the HTTPS server block with `nginx -t` before activation. Check deep links in a fresh browser. The home page, features, community, themes, leaderboard, installation and about pages should be public. Personal usage requires a session. Try exporting a timer or a pixel companion and importing it again. Confirm account isolation and device sync with dedicated test accounts. Verify the headers on direct page loads.

Visit `/themes?part=menubar` as a guest, export and import a menu bar, and test the shortcuts. Pin a widget alongside it. A shared design link should show a preview before any changes are applied.

## Restore or release

To roll back, restore the previous site and corresponding security headers together. Redeploy saved function code if necessary. Keep additive database changes and designs when rolling the site back. Restore a database only after isolating writes and reconciling new data.

To build from a clean checkout, install both lockfiles with `npm --prefix desktop ci` and `npm --prefix desktop/dashboard ci`. Increment `server/VERSION` using a UTC date and sequence. Run `node server/self-host/package.cjs ../dist-server`. Publish the Server archive, optional standalone sign-in package and their SHA-256 files independently or alongside the desktop release.
