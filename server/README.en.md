# Server: deploy the community edition's cloud

The [standalone Server package](PACKAGE.md) includes prebuilt web assets, functions and an incremental themes upgrade. The steps below also support source builds.

[简体中文](README.md) · **English**

This guide is about running a cloud for the TokenTracker community edition: accounts, device pairing, usage sync, and the web dashboard you use in a browser. **This fork's hosted instance, [token.lcean.com](https://token.lcean.com), is deployed the way described here.**

The community edition's server has nothing to do with the original project's official cloud: no payments, no subscriptions, no official accounts, and no data sent to the official service. What you deploy is **your own** instance, and its accounts and data are yours.

Every step was walked through from scratch with InsForge v2.3.3 on 2026-11-29, except where a step says otherwise. That was done in Docker Desktop on Windows, not on a real Linux server; the two nginx configurations were checked for syntax and for what they forward, using throwaway certificates.

## What you end up with

| Part | Where | What it is responsible for |
| --- | --- | --- |
| InsForge platform | `api.example.com` | An open-source backend as a service: PostgreSQL, sign-in, the data API, the function runtime |
| TokenTracker's application part | installed into InsForge | Tables, permissions and 24 backend functions |
| Web dashboard (optional) | `dashboard.example.com` | A set of static files for signing in and viewing usage in a browser |

The Themes page supports community sharing. Run the installer through step 23, deploy the functions and update the web build. See the [pack format and API](../docs/theme-packs.md) (Chinese).

- Clients (the desktop app, the command line, the web page) talk only to `api.example.com`, over HTTPS. No other port is exposed; see step 1 for port 7130.
- Accounts are separate: nothing is shared with the official accounts or the official public leaderboard, and no data goes to the official backend. The instance has a leaderboard of its own; see "The leaderboard and profile pages".
- A self-hosted instance is free: the installer's last step sets the instance to "self-hosted", with no device limit and no paid orders.

If you only want to sync from the desktop app or the command line, you can skip the web dashboard.

## What you need

- **A server.** Linux with Docker Engine and Compose v2; two domain names; an HTTPS reverse proxy (nginx, Caddy, Nginx Proxy Manager and Cloudflare all work).
- **A build machine.** Node.js 20 or newer. Your own computer will do.
- **About half an hour.** Most of it is pulling images.

In the commands below, replace `api.example.com` with your API domain and `dashboard.example.com` with your dashboard domain.

## Step 1: install the InsForge platform

On the server, install the way InsForge's own instructions say, pinned to v2.3.3, the version upstream verified:

```bash
mkdir -p ~/insforge && cd ~/insforge
curl -fsSL https://raw.githubusercontent.com/InsForge/InsForge/v2.3.3/deploy/setup.sh \
  | INSFORGE_REF=v2.3.3 INSFORGE_NO_GIT=1 sh -s .
```

The script only downloads files and writes a `.env`; it starts nothing. That file has 79 settings, and these are the ones to touch:

1. **Public address.** Set `API_BASE_URL` and `VITE_API_BASE_URL` to `https://api.example.com`.
2. **Pin the platform version.** In this release's `deploy/docker-compose/docker-compose.yml` the platform image is `insforge-oss:latest`, which does not follow the repository version. Change it to `ghcr.io/insforge/insforge-oss:v2.3.3`.
3. **Administrator.** `ROOT_ADMIN_USERNAME` and `ROOT_ADMIN_PASSWORD` are the login for the management UI (`https://api.example.com/dashboard`). Change the defaults.

The other secrets were generated randomly by the script; leave them on the server. Leave the six OAuth entries in `.env` (`GITHUB_CLIENT_ID` and the others) empty for now: once the instance has started, changing them has no effect, and how sign-in with those accounts is registered is in "Signing in with a GitHub, Google or Microsoft account" below.

Start it and check:

```bash
docker compose up -d
curl https://api.example.com/api/health
```

The answer should contain `"status":"ok"` and `"version":"2.3.3"`. If pulling an image fails with an `EOF` or similar, the registry connection is flaky: run `docker compose up -d` again; what has already been pulled is kept.

**Keep port 7130 on the machine itself.** This compose file publishes the application port `7130` on every network interface, which lets anyone bypass HTTPS and reach the sign-in API without going through your domain. The database, PostgREST and the function runtime listen on the machine only, so they do not have this problem. Block 7130 in the firewall, or change `"${APP_PORT:-7130}:7130"` in the compose file to `"127.0.0.1:${APP_PORT:-7130}:7130"`, so that only the reverse proxy can reach it.

Two values from `.env` are used later:

- `ACCESS_ANON_KEY`: the public anon key (it starts with `anon_`). The web dashboard and the clients use it; it can be public.
- `ACCESS_API_KEY`: the admin key (it starts with `ik_`). It stays on the server, for the management API. Never put it in the web dashboard or a client.

## Step 2: install TokenTracker's application part

On the build machine, clone this repository and generate the install file. The steps below need the dependencies of the npm package in `desktop/`, so install them first:

```bash
git clone https://github.com/LceAn/TokenTracker.git
cd TokenTracker/desktop && npm ci && cd ..
node server/self-host/install.cjs --sql "$(pwd)/tokentracker-install.sql"
```

This only writes an SQL file of about 310 KB; it connects to no database. Copy the file to the server and run it through the database container that InsForge brings:

```bash
cd ~/insforge
docker compose exec -T postgres psql -U postgres -d insforge -v ON_ERROR_STOP=1 \
  --file - < /path/to/tokentracker-install.sql
```

The file carries its own transaction and installation lock: if any step fails, the whole transaction rolls back and nothing is left half-installed. When all goes well, the last line is `COMMIT`. It runs 25 steps, each recorded in the installation ledger (seven of them are named by date rather than by number); the last nine are this fork's own: `15-cloud-order-columns`, which the billing function reads; `16-official-account-links`, the table for linked official cloud accounts (see step 5); `17-self-host-leaderboard`, the leaderboard; `18-self-host-device-badges`, the table behind the badges a device shares across an account (see "The badges a device computes"); `19-self-host-device-merge`, the table behind the merging of a device record that is registered twice (see "Merging a device record that is registered twice"); `20-self-host-usage-badges`, the tables and functions behind the twelve achievements worked out from uploaded usage (see "The achievements worked out from usage"); `21-self-host-badge-profile`, the badge a user wears as a title, the ones shown first on their profile page, and the rule that a place is a badge only on a board large enough (see "A badge worn as a title, and a badge for a README" and "A place is a badge on a board large enough"), `22-self-host-model-groups` for model groups and `23-self-host-themes` for community themes.

Check the installation ledger, which should have 23 rows:

```bash
docker compose exec -T postgres psql -U postgres -d insforge \
  -c "select step, installed_at from public.tokentracker_self_host_installations order by step"
```

Two things to keep in mind:

- **Do not run the historical migrations in `migrations/`.** They are incremental changes to the official, existing database, and some of them contain operational clean-ups for particular users.
- **Always generate the install file from a clean clone.** The installer hashes each step from the bytes it reads. If line endings were changed to CRLF on checkout, the hashes differ from everyone else's, and running the installer again on another machine fails with `Installed step has changed`.

If your InsForge instance is already linked through the InsForge CLI, you can also go through the platform's migration API (`install.cjs --migration`); see the [upstream document](docs/self-hosting-backend.md). We have not walked that route.

## Step 3: build and deploy the backend functions

Back in the root of the repository on the build machine:

```bash
node server/self-host/build-functions.cjs "$(pwd)/tokentracker-functions"
```

This gives you 24 bundled functions and a manifest, `functions.json`.

The function runtime needs to know one address: where the verification link that device pairing opens should lead. Put it in a small file, `tokentracker.env`:

```dotenv
TOKENTRACKER_DASHBOARD_URL=https://dashboard.example.com
```

It has to be HTTPS. If you skip the web dashboard and only use the desktop app, still use an HTTPS address you control.

Then upload everything with the deploy script. It sets the secrets first, then uploads the functions one by one, reading each back to confirm that the code on the instance matches the file.

The admin key does not go on a command line: on the server, save it to a file of its own, then copy that file to the build machine.

```bash
# on the server
grep '^ACCESS_API_KEY=' ~/insforge/.env | cut -d= -f2- > admin-key && chmod 600 admin-key

# in the root of the repository, on the build machine
node server/self-host/deploy-functions.cjs \
  --api https://api.example.com --key-file ./admin-key --env-file ./tokentracker.env \
  "$(pwd)/tokentracker-functions"
```

When it prints `24 functions deployed`, it is done. To move to a new version later, run the same command again: functions that exist are updated, new ones are created, and an update takes effect at once. InsForge allows 15 function writes per five minutes by default (creating, updating and deleting all count), so 24 overrun one window by nine: the script is stopped at the sixteenth, waits as long as the instance says (five minutes at most) and carries on by itself when the window is over. Running it again right after a deploy is rate limited in the same way. An instance whose operator has raised the limit is not affected.

That is the only secret you need to add. InsForge already gives the functions `INSFORGE_BASE_URL`, `ANON_KEY`, `API_KEY` and its signing public key; the deploy script leaves these platform-managed ones alone.

## Step 4: deploy the web dashboard (optional)

In the root of the repository on the build machine, build with your API address, the public anon key and your dashboard origin:

```bash
npm --prefix desktop/dashboard ci
cd desktop
VITE_INSFORGE_BASE_URL=https://api.example.com \
VITE_INSFORGE_ANON_KEY=anon_your-public-anon-key \
VITE_TOKENTRACKER_SITE_URL=https://dashboard.example.com \
npm --prefix dashboard run build
```

`VITE_TOKENTRACKER_SITE_URL` decides every absolute URL the page emits: canonical, Open Graph, `sitemap.xml`, `robots.txt`, share links and the watermark on share cards. Without it the build falls back to this fork's hosted instance, so a self-hosted deployment must set its own origin — otherwise search engines treat your pages as a copy of somebody else's. It must be a full `https://` URL; only the origin is used.

The output is in `desktop/dashboard/dist/`: about 270 files, 10 MB. The build checks the anon key. An admin key, a service-role key or a user credential makes it fail right away, and it does not print the value you typed in.

Copy the whole directory to the root of your web server, then take care of two things:

1. **Unknown paths fall back to `index.html`.** The app has its own router, and there is no file for `/dashboard` or `/device` on the server.
2. **It has to be HTTPS.** On sign-in, InsForge sets a refresh-token cookie marked `Secure`, which browsers only keep over HTTPS. Over HTTP, you are signed out as soon as the page reloads.

Here is the nginx configuration, for nginx running on the server itself with Let's Encrypt certificates:

```nginx
server {
    listen 443 ssl;
    server_name dashboard.example.com;
    ssl_certificate     /etc/letsencrypt/live/dashboard.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/dashboard.example.com/privkey.pem;
    root /var/www/tokentracker;
    index index.html;

    # The app has its own router: unknown paths get the page; a missing asset is a 404 as usual.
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

If nginx runs in a container too, replace `127.0.0.1:7130` with the InsForge container's address on the network, `http://insforge:7130`.

InsForge allows cross-origin requests from any origin with credentials by default, so using two domains for the web page and the API needs no extra CORS configuration.

## Step 5: connect clients

**This fork's desktop app.** Under Settings → Cloud → Server, pick from the server list: **Official cloud**, **This fork's hosted instance**, or **Self-hosted**, where you fill in the server address `https://api.example.com` and the anon key. Click **Test connection**, then save. Saving signs you out, and the app says so first; it offers to create an account on the new server with your name and email filled in, or to sign in to one you already have. To go back, pick the official cloud again.

**The command line, or the official release of the app.** Use the environment variables `TOKENTRACKER_INSFORGE_BASE_URL` and `TOKENTRACKER_INSFORGE_ANON_KEY`.

Never put the admin key, a service-role key or a signing secret into the web dashboard or a client.

**Linking an official cloud account (optional).** On any server other than the official cloud — yours, or this fork's hosted instance — the app's Account page has an **Official cloud account** card. A user who enters official-cloud credentials there has them sent to the official sign-in API, `https://api.tokentracker.cc`, by the desktop app's local server, which hands the short-lived access token it gets back to your instance's `tokentracker-official-link` function. That function verifies the token with the official API and stores the official user ID beside the local account, in `tokentracker_official_account_links` (installer step 16). The password never reaches your instance, and nothing else about the official account does either. Unlinking deletes the row. The function allows five attempts per account in ten minutes, counted in the database so it holds across requests. For now the link is all there is: the "sync to the official cloud" entry on that card is marked as not available yet and does nothing.

## Step 6: check that it works

Confirm each of these on the real HTTPS address:

1. **The platform is up.** `curl https://api.example.com/api/health` answers `"status":"ok"`.
2. **All functions are there.** Run this on the machine that has the `admin-key` file; it should print 24:
   ```bash
   curl -s -H "Authorization: Bearer $(cat admin-key)" https://api.example.com/api/functions | grep -o '"active"' | wc -l
   ```
3. **The pairing link points at your own web page.**
   ```bash
   curl -s -X POST https://api.example.com/functions/tokentracker-device-flow-authorize \
     -H "Content-Type: application/json" -H "apikey: anon_your-public-anon-key" \
     -d '{"client_info":{"name":"check","platform":"test"}}'
   ```
   The `verification_uri` in the answer should be your dashboard domain.
4. **On the web page, you can sign up and sign in, and you are still signed in after a reload.**
5. **The desktop app's Test connection says the server is reachable.**
6. **Two accounts cannot see each other's data.**
7. **The billing endpoint answers.** Sent with a signed-in user's token, `GET /functions/tokentracker-billing` answers 200 with `"hosting_mode":"self_hosted"`; without a token it answers 401 `sign_in_required`.
8. **The leaderboard opens.** It can be read without a token:
   ```bash
   curl -s -H "apikey: anon_your-public-anon-key" \
     "https://api.example.com/functions/tokentracker-leaderboard?period=week"
   ```
   It answers 200 with a JSON body that has `entries`. Until somebody has synced usage, that is the empty list `[]`, which is not an error.
9. **The achievements can be read.** With a signed-in user's token, request `GET /functions/tokentracker-leaderboard-profile?user_id=<user id>&view=badges`; it answers 200 with a `badges` list, and 403 once the user id is changed to another account's.
10. **The badge image is there.** Asked for nobody, it refuses — with an image, and that is the proof it is installed (an instance without it answers 404 here):
    ```bash
    curl -s -o /dev/null -w "%{http_code}\n" https://api.example.com/functions/tokentracker-badge-svg
    ```
    It prints `400`. With `?user_id=<user id>` of an account that has synced usage it prints `200` and the badge itself.

## The leaderboard and profile pages

The instance has a leaderboard of its own, unrelated to the official public leaderboard: the usage on it is what the instance's own accounts synced, and it is computed from the database each time it is opened, with no snapshot and no cache. The dashboard's leaderboard page lists the accounts with the most usage this week, this month and ever; clicking a person opens their profile page, with their place, their usage, their activity over the last year and the models they use most. The twelve achievements worked out from uploaded usage are worked out by the instance itself from 2.2.6 on: each person on the board carries their best three and how many they have, and a profile page shows the ones earned; see "The achievements worked out from usage". Likes and the Pro mark belong to the official cloud and are not there on a self-hosted instance. The badges each device computes for itself are there (three up to 2.2.4, four from 2.2.5 on), and are shared across an account's devices; see the next section. From 2.2.6 a user can wear one of their badges as a title beside their name, and pick a few to show first on their profile page; and a profile page has a badge to put in a README; see "A badge worn as a title, and a badge for a README" and the section after it.

- **On the board by default.** An account is on the board as soon as it has synced usage; there is nothing to turn on. Its name is the display name it set, else the account's nickname, else the part of the address before the `@`.
- **How to leave it.** In "Settings → Account → Public profile", turn off "Show me on the leaderboard" on the card; it works on the web page and in the desktop app. From the next time the board is opened, the account is gone and the others move up. The profile page then opens for its own user alone; anybody else gets a 404. Turning the switch back on puts the account back on the board.
- **On the board without a name.** To stay on the board but not be named, turn off the switch next to "Display name" on the same card; that is the anonymous mode. The place and the usage are shown as before, the name is shown as "Anonymous", and there is no picture and no GitHub link.
- **The address of a profile page.** It is `https://dashboard.example.com/u/<user id>`. "Open page" and "Copy link" on the card give that address.
- **Tool rankings, and a column for each tool.** Above the board the instance lists the tools used most in the period, with how many accounts used each and how many tokens; click a tool and the board ranks accounts by their usage of it. The usage columns follow the tools the instance actually uses, not a fixed ten: the top ten tools are the columns by default, the reader can choose others under "Columns", dragging is as before, and the order is kept in the reader's own browser. This week, this month and ever are each worked out on their own. The "By provider" list on a profile page names each tool in the same way. It takes both leaderboard functions and the web page on 2.2.5's build; the install file need not be run again, and nothing in the database changes. On an instance not upgraded the board is as it was and says only "Tool rankings are unavailable on this server."; see "Day-to-day maintenance".
- **Size.** The board sums the usage table as it is asked for, with no cache. The database gives that sum an eight-second limit; the one request that runs past it answers 500, and the next time the page is opened it is computed again. Step 17 of the installer builds an index by time on the usage table; on a very large table, that step holds writes for a moment.

This part was walked through twice on 2026-12-08 in a local Docker container running InsForge v2.3.3 (PostgreSQL 15.18), following the steps above: once upgrading an instance installed from the published 2.1.2 bundle (existing accounts appeared on the board automatically), and once from an empty volume. In both runs, deploying all 18 functions hit the write limit on the sixteenth and the script waited 300 seconds before finishing the rest. The first request to a newly deployed function downloads its dependencies in Deno and can take twenty to thirty seconds; subsequent requests settle around two hundred milliseconds.

## The badges a device computes

Three achievements — Project Hopper, Project Devotion and Night Owl — (with a fourth, Model Devotion, from 2.2.5 on; see "Day-to-day maintenance" below) are computed on each device, from usage that never leaves it. Signed in to an instance that has both parts below, the desktop app reports its results and reads back the best any of the account's devices reported, so the badges are the same on all of them.

- **What the installer adds.** Step 18, `18-self-host-device-badges`, creates the one table this needs, `tokentracker_user_device_badges`: a row per account and badge, holding the tier, the metric and the hour each tier was first reached. Nothing else — no project, no device, no usage — and a row only ever moves forward. No client role can reach the table directly.
- **What answers the app.** The nineteenth function, `tokentracker-device-badges`, reads and merges for the signed-in user alone. A device reports only with the Cloud sync switch on (Settings → Cloud → Tools & sync), as with any usage metric; with it off, the device only reads. It reports from the moment the app is open and again after every upload of usage, whether or not the achievements page is opened; unchanged badges are not sent again. The web dashboard has no usage of its own to report and only reads once signed in, showing what the devices reported. Where the function is missing (404), the achievements page says that this server does not keep badges for an account yet, with a way to ask again.
- **An instance that is already installed** takes the step by generating and running the install file again, as under "Upgrades" below, then deploying the functions and rebuilding the web dashboard. Until then, the instance answers 404 for the function and the dashboard keeps the badges on each device alone, as before.

## The achievements worked out from usage

Twelve achievements — Token Titan, Big Day, Wordsmith, Marathoner, On Fire, Weekend Warrior, Momentum, Model Polyglot, Trendsetter, Multitool, Podium and Veteran — are worked out on the official cloud by its servers, from the usage uploaded to it. From 2.2.6 on a self-hosted instance works them out too: from the usage it holds itself, by the official cloud's own rules and thresholds — the install file takes them, as they are, from upstream's one file (`desktop/scripts/ops/user-badges.sql`) when it is built, and this fork keeps no copy of its own, so they cannot differ. As on the official cloud, a tier only moves up: once an achievement is earned it is not lost when usage shrinks (a device retired, say); and the days are UTC days.

- **What the installer adds.** Step 20, `20-self-host-usage-badges`, creates three tables: `tokentracker_badge_catalog` (the four thresholds of each of the twelve), `tokentracker_user_badges` (a row per account and badge: the tier, the value, and the hour and the number each tier was first reached at) and `tokentracker_badge_state` (one row: when they were last worked out, and what the usage was then). And four functions: `self_host_usage_deduped` (the usage rows, counted as the board counts them; from this step on the board's own function reads them from here too), `self_host_badges_refresh` (the computation) and upstream's two reads, `user_badges_compact` and `user_badges_full`. No client role can read the tables or call the functions directly.
- **When they are worked out.** There is no scheduled job. When somebody opens the board, a profile page or the achievements page, the two leaderboard functions first have the database work the badges out — only if the usage differs from what it was the last time; when it does not, at most once in the ten minutes since the last time. So usage just synced shows in the badges by the next opening; a change that touches no usage row — a device retired, a user leaving the board — catches up within ten minutes. The step works them out once, over the usage the instance already holds, as it installs.
- **Where they show.** Each entry of the board carries the person's best three (`badges`) and how many they have earned (`badge_count`), on a board of one tool too; a profile page shows the achievements earned; signed in as the owner, the same page and the achievements page also show the progress of each one.
- **The numbers are the board's.** Token Titan's value is what the same account's row holds on the "All time" board; both are counted from the same rows. Podium takes the place the account has on that board at the time, and the best place is kept for good; an account that has left the board keeps its place as it was and what it earned with it.
- **What it looks like on a small instance.** The thresholds are the official cloud's, set for a board of hundreds. With few accounts on an instance everybody is within the first hundred, so Podium would be bronze at least and the first three would hold diamonds; from step 21 on it is withheld on such a board instead, and nothing is given for a place (see "A place is a badge on a board large enough"). Momentum takes a week of ten million tokens and Trendsetter a model that five accounts have used, so on a small instance those two mostly stay locked (an achievement with no value yet has no row, and the page shows it as not earned).
- **Size.** The computation reads the whole usage table, and the database gives it a limit of sixty seconds. If it runs past that, or the gateway drops the request first, that computation does not count: the badges stay as they were and are worked out at the next opening. On an instance with a very large usage table the first computation is the slow one.
- **An instance that is already installed** takes the step by generating and running the install file again, then deploying the functions and rebuilding the web page; see "Upgrades" under "Day-to-day maintenance" below. Functions deployed ahead of the step do not fail; they show no badges.

## A badge worn as a title, and a badge for a README

A badge could only be looked at. From 2.2.6 a user who holds one can do two things with it on the achievements page: wear it as a title, and show it first on their profile page.

- **What the installer adds.** Step 21, `21-self-host-badge-profile`, adds two columns to `tokentracker_user_settings`: `badge_title` (the badge worn as a title) and `showcase` (the badges to show first on the profile page, at most six, in the order chosen). Two database functions go with them: `self_host_badge_profile` reads what a user wears, and `self_host_badge_profile_save` saves it. The saving is the database's decision: a title and a showcase entry must be a badge the user holds, six at most and each once, and a request that names anything else is refused with nothing written. The board's read of a user, `self_host_leaderboard_users`, carries the title from this step on. No client role can reach the columns or call the functions directly.
- **What it looks like.** Signed in, an earned badge on the achievements page opens with two switches under it: "Wear as title" and "Show first on profile". The title stands beside the name on every row of the board and on the profile page; on a phone it stands in for the three small coins. The showcase leads the row of badges on the profile page, in the order chosen.
- **Who may see it.** A title is shown wherever the name is shown, so a user who goes without a name on the board still wears it; one who left the board wears it nowhere but their own achievements page.
- **What the deploy changes.** `tokentracker-public-visibility` is replaced: it saves the two beside the switches it always saved, for the signed-in user alone. The two leaderboard functions are replaced too: the list carries the title on each entry (`badge_title`), and a profile page the title and the showcase (`showcase`). The rebuilt web page carries the switches and shows the title.
- **An instance that is already installed** takes the step by generating and running the install file again, then deploying the functions and rebuilding the web page; see "Upgrades". Until then the instance answers without the two and saves none of them, and the page offers the switches only where the instance has said that it keeps them.

## A place is a badge on a board large enough

The badge of places — Podium — is won by a rank: a place within the first hundred is bronze, by the official cloud's thresholds, which were set for a board of hundreds. On a board of a few, every place is within it, and the badge said nothing about anybody. From step 21 on it is withheld on such a board.

- **The rule.** While fewer users than the badge's lowest threshold names hold a place on the board, no tier of it is given and none is kept. The number is the catalog's own, read where the badge is decided; nothing is written a second time. A board that grows past it gives the badge again, by the places its users hold then; and a board that has given it once goes on giving it, for what was earned on a board large enough is not taken away when others leave.
- **What the installer adds.** Step 20's refresh is kept as it was, under another name (`self_host_badges_refresh_ungated`); the name the functions call is a wrapper around it (`self_host_badges_refresh`) that looks at what it gave and takes the badge of places from everybody where the board is too small. A read, `self_host_badge_gate()`, says what is withheld and how many the board has to hold. No client role can call any of the three. The step works the badges out once as it runs, so what an instance held from a board too small is gone by then.
- **What it looks like.** The badge is locked on the achievements page, with a small mark beside its name that says what the board needs; its detail says so in place of the way to the next tier. The owner's badge view and their own profile page carry `withheld`, a list that is empty where nothing is withheld.
- **An instance that is already installed** takes the step by generating and running the install file again; see "Upgrades". Until then the badge of places is given as it was.

## A badge in a README, and a card on a page

Two more functions come with the same deploy, and both are public, because an `<img>` sends no key: `tokentracker-badge-svg`, a shields.io-style badge with one figure, and `tokentracker-embed-svg`, the wide profile card a README or a web page embeds. On the official cloud they read a snapshot that a job refreshes. On your instance they read the board, computed from the usage rows each time they are asked, and show what the user's row there shows.

```text
https://api.example.com/functions/tokentracker-badge-svg?user_id=<user id>&metric=tokens&period=total
https://api.example.com/functions/tokentracker-badge-svg?user_id=<user id>&metric=rank&period=week&label=My+rank
https://api.example.com/functions/tokentracker-embed-svg?user_id=<user id>&theme=dark&period=total
```

- **What a badge shows.** `metric` is `tokens`, `cost` or `rank`, and `period` is `week`, `month` or `total`; the defaults are tokens and everything ever. `label` and `color` set the left-hand word and the right-hand colour, `style=flat-square` gives square corners, and `compact=0` writes the number in full. A badge for a place is named after the user as the board shows them — "Anonymous" for one that goes without a name. The card takes `theme` (`light` or `dark`) and `period`.
- **Who gets one.** As on the board. An account that turned the board off gets an image that says "private"; one with no usage in the period, or no account, gets "not found"; an ask that cannot be used gets an image that says what is wrong, with the status that goes with it. An image is never a figure the board does not show, and the two read no token: whoever asks for a user's badge gets the same one.
- **On a profile page.** Signed in as the owner of a profile that is on the board, "Copy README badge" gives the Markdown for the card, linking to the profile page. It is offered only where the instance has the function: the page asks for its own badge first, and an instance that has not had this deploy answers 404 there, so nothing is offered that would be a broken image.
- **The card names your site.** Upstream's card says "tokentracker.cc" under its name. On your instance it says the address in `TOKENTRACKER_DASHBOARD_URL`, host and path; where that is not set, upstream's word stays.
- **Size.** Each ask computes the board for the period, as opening it does, under the same eight-second limit; an ask that runs past it gets the image that says "lookup failed". An answer may be kept for sixty seconds by a browser or a CDN, which is what its headers say, so a badge in a README that many people open is not computed for each of them.

## Merging a device record that is registered twice

A machine that was renamed or re-identified, or whose history was imported from another server (the official cloud, say), is listed twice under the account, and the account total counts the same usage twice. In the web dashboard's device card on the Usage page, hover the old row, click the merge icon and choose the record to keep: the panel first lists what the merge would do, of all the usage on this record, how much the other one already has and how much will be carried over, and only the Merge button carries it out.

- **The rule.** Usage is weighed a day at a time, all sources and models together. On a day both records have usage, the larger counts, never the sum. Where the old record has more than the record kept on such a day, the difference is added, spread over that day's rows in their own proportions. A day only the old record has is moved as it is. So the totals come out the same whichever record is merged into which. An import that holds day totals and no hourly detail gives way, whole, to the hourly history the device itself reports, which is what it is for.
- **It is for one device.** Two different machines merged would keep only the larger of a day they both worked. Do not merge those.
- **Afterwards.** The old record is retired, not deleted, and its upload tokens move to the record kept: a client still holding one goes on uploading into the record that remains instead of signing in as a third. A name the account chose for the old record is taken by the record kept, unless that one carries a chosen name already.
- **It cannot be undone, and it is on record.** Each merge leaves a row in `tokentracker_device_merges`: the two records, the counts, and the rows that were not counted again (`dropped`, kept whole), from which an administrator can put a merge back. No client role can read the table.

## Day-to-day maintenance

- **Backups.** Keep a database dump, `.env` and the file storage together in one backup, stored away from the server, and actually rehearse a restore. The PostgreSQL tools inside the image may not match the database version; use a `pg_dump` and `pg_restore` of the same version for both.
- **Upgrades.** Back up first and note the repository commit and the InsForge version you are on. Then generate and run the install file again (steps whose content is unchanged are skipped; a step that was changed after it was installed stops with an error instead of being overwritten), rebuild and redeploy the functions, and rebuild the web page last.
- **Upgrading an instance from before 2.1.0.** It has 16 steps and 14 functions. All three parts of the upgrade above are needed: the installer adds steps `15-cloud-order-columns`, which the billing function reads, and `16-official-account-links`; the deploy brings the fifteenth function, `tokentracker-official-link`, which serves the account card; and the rebuilt dashboard carries the Account page that uses it. Until an instance has had all three, linking an official cloud account there fails with an error and nothing else is affected. This fork's own hosted instance has to take this upgrade before the card works on it.
- **Upgrading an instance from 2.1.2 or earlier.** The install file gains step 17: the tables, the view and the two database functions the leaderboard uses, and an index by time on the usage table (on a very large table, that step holds writes for a moment). Three functions are added: `tokentracker-public-visibility`, `tokentracker-leaderboard` and `tokentracker-leaderboard-profile`. The rebuilt dashboard carries the leaderboard page and the "Public profile" card. Accounts that already exist need nothing done: after the upgrade they are on the board, and whoever does not want to be turns it off; see "The leaderboard and profile pages".
- **Upgrading an instance that has step 17.** The install file gains step 18, `18-self-host-device-badges`: the table the device-computed badges are shared through, and the function that merges them. The deploy brings the nineteenth function, `tokentracker-device-badges`. The rebuilt dashboard carries the achievements page that uses it. Until all three are there, those three badges stay on each device alone, and nothing else is affected; see "The badges a device computes".
- **Upgrading an instance that has step 18.** The install file gains step 19, `19-self-host-device-merge`: the table that records each merge, and the database function that folds one device record into another. The deploy brings the twentieth function, `tokentracker-device-merge`. The rebuilt dashboard carries the merge action in the device card. Until all three are there, the card shows no merge icon and nothing else is affected; see "Merging a device record that is registered twice".
- **Upgrading an instance that has step 19 to 2.2.5.** The install file and the database are unchanged. The deploy replaces two functions, `tokentracker-leaderboard` and `tokentracker-leaderboard-profile`, whose answers take the shape of upstream v1.5.56: the board's answer carries a list of tools (`tools`, each with its users and its tokens) and each entry carries its usage by tool (`tool_tokens`, only with `tools=1`), and with `agent=<tool>` the board is ranked by that tool. The `sources` and `by_source` that the 2.2.4 web page reads are still there, so with the functions alone replaced that page shows its own column-for-each-tool board as before. The rebuilt web page draws tool rankings from them, and carries the filter by time, the Analysis table, accounts on this device, the two new posters, the update mark and the fourth badge. The two can go in either order. See "The leaderboard and profile pages".
- **Upgrading an instance that has step 19 to 2.2.6 (one already on 2.2.5 too).** The install file gains two steps. Step 20, `20-self-host-usage-badges`: the three tables and the four functions behind the twelve achievements. Step 21, `21-self-host-badge-profile`: the badge a user wears as a title, the ones shown first on their profile page, and the rule that a place is a badge only on a board large enough. The deploy replaces three functions — the two leaderboard functions again, `tokentracker-leaderboard` and `tokentracker-leaderboard-profile`, and `tokentracker-public-visibility` — and adds two, `tokentracker-badge-svg` and `tokentracker-embed-svg`: an instance has twenty-two functions where it had twenty. Three more functions that sum up usage (`tokentracker-account-summary`, `tokentracker-account-daily` and `tokentracker-account-model-breakdown`) differ from the 2.2.5 bundle as well: with upstream v1.5.59, FreePi's reasoning tokens are not charged twice. The rebuilt web page carries what the comparison says now, the switches for the title and the showcase, the README badge, the share image of the achievements wall, and the three themes that a badge opens. Until all three are there, this part is as in 2.2.5 (locked) and nothing else is affected; run the install file first and deploy the functions after it. See "The achievements worked out from usage", "A badge worn as a title, and a badge for a README" and "A badge in a README, and a card on a page".
- **The fourth badge, Model Devotion (2.2.5).** The install file and the database are unchanged: the table has a row per badge and takes a badge of any name. The deploy replaces `tokentracker-device-badges`, the one place that lists the badges a report may carry. Until an instance has it, the desktop app reports the other three there, and this one shows what each device computed by itself.
- **The price table (2.2.5).** Deploying the functions again also replaces the three that work out what an account's usage comes to on the instance — `tokentracker-account-summary`, `tokentracker-account-daily` and `tokentracker-account-model-breakdown` — whose price table gains the models new in this version (MiniMax-M4-Highspeed, GPT-6.3 Astra and its Healthcare edition, GPT-6.1 Terra Healthcare, GPT-6 Luna Healthcare and several Antigravity variants). Until an instance has them, the account-wide cost of these models is worked out with the old table; what one device's own usage comes to is worked out in the desktop app and does not change.
- **Changing secrets.** After changing a secret in `.env`, update the value the functions use, in the management UI or with the deploy script's `--env-file`. Changing the database password in `.env` after the first start has no effect.
- **Capacity.** How large an upload gets depends on usage. Reverse proxies cap the request body (nginx at 1 MB by default); raise it if uploads start failing with 413.

## Someone forgot a password and the instance has no mail service

Accounts are kept per server, and so are passwords. Without a mail service, "Forgot password" in the app cannot work: the server answers `No email provider is configured.` From 2.1.2 on, the sign-in window says so when it gets that answer and sends the person to the instance's administrator. "Wrong email or password" at sign-in usually means the account is fine and the password typed is not the one it was opened with.

Either of these settles it:

- **Let people reset it themselves.** Give InsForge a mail service (SMTP or Resend); "Forgot password" then works, and nobody has to step in again.
- **Have the administrator set a new password.** InsForge v2.3.5 has no administrator API for a user's password, so it is written to the database directly. Run this on the instance's server, with your own container names (the ones with `insforge` and `postgres` in `docker ps`):

  ```bash
  EMAIL='user@example.com'
  # The new password is read from the keyboard only: not in the command history, not in a file.
  read -rs -p "New password: " NEW_PASSWORD; echo
  # The hash is made inside the InsForge container, by the same library and at the same
  # strength as when the account was opened (bcrypt, cost 10).
  HASH=$(printf %s "$NEW_PASSWORD" | docker exec -i tokentracker-insforge-1 node -e '
    const bcrypt = require("bcryptjs");
    let password = "";
    process.stdin.on("data", (chunk) => { password += chunk; });
    process.stdin.on("end", () => process.stdout.write(bcrypt.hashSync(password, 10)));
  ')
  # Back the row up first. The file holds the old password hash; keep it for the administrator only.
  docker exec tokentracker-postgres-1 psql -U postgres -d insforge -At -F ' | ' \
    -c "select id, email, password from auth.users where lower(email) = lower('$EMAIL')" > auth-user-before.txt
  chmod 600 auth-user-before.txt
  docker exec tokentracker-postgres-1 psql -U postgres -d insforge -v ON_ERROR_STOP=1 \
    -c "update auth.users set password = '$HASH', updated_at = now() where lower(email) = lower('$EMAIL')"
  unset NEW_PASSWORD HASH
  ```

  Checked on 2026-12-06 on this fork's hosted instance (InsForge v2.3.5) with a test account: after setting a new password it signed in and the old one was refused; after writing the original password's hash back with the same `update`, the original worked again. The usage records under the account were not affected. To undo, write the old hash from the third column of the backup file back into `password`.

## Signing in with a GitHub, Google or Microsoft account

By default an instance takes an email and a password only. The InsForge platform itself can also register and sign in with a GitHub, Google or Microsoft account, and the web page and this fork's desktop app show a button for each way the instance lists — that part is there on both, with nothing to deploy and no web build to make. One thing is left: register an application with each provider, then register it with the instance.

**Register an application with each provider first.** The callback address is the instance's own API domain for all three. It is made from `API_BASE_URL`, changed in step 1, and is not the web page's domain:

| Way | Where to register | Callback address |
| --- | --- | --- |
| GitHub | Avatar → Settings → Developer settings → OAuth Apps → New OAuth App | `https://api.example.com/api/auth/oauth/github/callback` |
| Google | Google Cloud console → APIs & Services → Credentials → Create credentials → OAuth client ID, type Web application | `https://api.example.com/api/auth/oauth/google/callback` |
| Microsoft | Microsoft Entra admin center → App registrations → New registration → Authentication → Add a platform → Web | `https://api.example.com/api/auth/oauth/microsoft/callback` |

For Microsoft, "Supported account types" has to be the one that includes personal Microsoft accounts for those to be able to sign in: the sign-in request InsForge sends Microsoft goes to `login.microsoftonline.com/common`. Note down each application's client id and client secret.

**Then register it with the instance.** InsForge keeps these settings in its database. Its `.env` has six entries for them, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`, but reads them once, when it starts, and only writes them to the database while the way is not configured yet: filled in after the instance is up, changing the file and restarting does nothing. So they are registered through the management API, which works at any time and needs no restart.

Put the client ids and secrets into a small file, `signin.env`, with only the ways you registered, readable by you alone:

```dotenv
GITHUB_CLIENT_ID=…
GITHUB_CLIENT_SECRET=…
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
MICROSOFT_CLIENT_ID=…
MICROSOFT_CLIENT_SECRET=…
```

Run this in the root of the repository, on the machine that has the `admin-key` file (see step 3 for it):

```bash
chmod 600 signin.env
node server/self-host/configure-signin.cjs --api https://api.example.com --key-file ./admin-key \
  --providers-file ./signin.env --dashboard-url https://dashboard.example.com
```

The script does three things, and prints the names of the ways and what came of them, never a key:

- **Registers.** A way the instance does not have yet is added; one it has is updated — a changed secret is registered again the same way. A way the file does not name is left alone, and so is one already on the instance: nothing is removed.
- **Tightens where a sign-in may return to.** It puts the web page's `https://dashboard.example.com` and the desktop app's `tokentracker://auth/callback` on the instance's list of allowed addresses. If the list was empty, it goes from "any address" to these two. Leaving it empty is not a small matter: with the address unrestricted, someone can start a sign-in and have it end on a page of their own, and whoever they bring there to complete it ends up with the account in someone else's hands. So pass `--dashboard-url` along when registering these ways.
- **Checks.** For each way and each return address it asks the instance to start a sign-in, up to the address it sends people to — nothing goes to GitHub, Google or Microsoft. The callback address the instance sends the provider is printed too: when it differs from the one you registered, `API_BASE_URL` is not the address you reach the instance by; change the provider's registration to the one printed.

Without `--providers-file` and `--dashboard-url` the script only checks and changes nothing. To see which ways the instance offers now, no administrator key is needed:

```bash
curl -s https://api.example.com/api/auth/public-config
```

`oAuthProviders` lists the buttons the sign-in page shows, `["github","google","microsoft"]` for example. To change or remove a way you can also use InsForge's management UI (`https://api.example.com/dashboard`, signed in with the administrator from step 1; Authentication in the sidebar).

**How accounts match up.** On a sign-in with one of these accounts the instance looks for an account by email: when an existing account's email is the one the provider returned, the way is linked to that account and the usage stays where it was, with no second account made; only when there is none is an account created. So anyone who already has an account on the instance and signs in with a GitHub, Google or Microsoft account of the same email lands in their own.

**One thing to know.** When it links, the instance does not check whether the existing account's email was ever verified by its owner. On an instance open to sign-up that does not ask for a verified email — the default in InsForge — someone can register with an address that is not theirs, and when the owner of that address first signs in with one of these accounts, they land in the account the other person set the password of, and what is synced to it from then on is there for that person to read. People who already have an account on the instance are not affected; those who sign in for the first time after that are. An instance that is not open to sign-up does not have this problem; on one that is, it is how the InsForge platform behaves at present (v2.3.5 and its source since), and this fork cannot change it.

This section was written from the source of InsForge v2.3.5: the routes the script calls, the status codes and the shapes of the answers all come from it, and the script has its own tests against a stand-in instance with the same routes. On 2026-12-13 this fork's hosted instance was confirmed to answer the same way as the source for the three ways and the two return addresses (no application was registered at the time, so every answer was "not configured"). A complete sign-in with a real application has not yet been gone through from the start on any instance.

## Making the instance yours

The deployed dashboard already presents itself as the community edition: links point at this fork's repository and releases, and the footer says it is a free community fork. To make it entirely your own, these are the only places to change:

| What you want to change | Where |
| --- | --- |
| Repository, download and issue links | `REPO_URL` and `ISSUES_URL` in `desktop/dashboard/src/lib/config.ts`, plus the downloads derived from `RELEASES_URL` |
| Site name and SEO copy | `landing.meta.*` and `share.meta.*` in `desktop/dashboard/src/content/copy.csv`; per language in `src/content/i18n/<locale>/marketing.json` |
| Pricing, terms, privacy | `desktop/dashboard/public/pricing.html`, `terms.html`, `privacy.html` |
| Sitemap, robots, llms.txt, feed | The same names under `desktop/dashboard/public/`; their `__TOKENTRACKER_SITE_ORIGIN__` is replaced at build time with `VITE_TOKENTRACKER_SITE_URL` |

**About analytics.** A web build ships no third-party product analytics by default: with no `VITE_POSTHOG_KEY` it sends no events and loads no analytics script. Pass your own key at build time to use your own project. The desktop app's built-in anonymous analytics is controlled separately by `TOKENTRACKER_NO_TELEMETRY=1`.

## Known problems

These are real problems with self-hosting today. This fork documents them; the first is settled by upgrading to the 2.1.0 installer, the others are not fixed in code yet.

- **The billing endpoint on an instance from before 2.1.0.** With the 16-step installer, `/functions/tokentracker-billing` answered every account read with 503 `billing_operation_failed`: it lists a user's orders with four columns of `tokentracker_cloud_orders` that the installer did not create, so the dashboard could not show the free membership. The 2.1.0 installer adds them (`15-cloud-order-columns`). Checked on 2026-12-01 on a local InsForge v2.3.3: installed from scratch from the 2.1.0 server bundle, and upgraded from the v2.0.0 tag's 16-step schema with the 2.1.0 install file and functions. The endpoint answered 503 before the upgrade and 200 after it, with `"hosting_mode":"self_hosted"`; without a token it answers 401 `sign_in_required`.
- **The empty-state install hint still names the official npm package.** With no data yet, the dashboard tells people to run `npx --yes tokentracker-cli init`. That package is published upstream and connects to the official cloud by default. This fork distributes desktop installers; the hint has not been changed, and following it installs the official CLI.
- **Migrating data from the official cloud can overcount.** For each `(hour_start, source, model)` only the row with the highest `total_tokens` is kept, while the client's `queue.jsonl` is a running snapshot. Take the maximum per key when migrating; do not sum the queue line by line.

The next few come from an earlier self-hosting record, on older code. We did not reproduce them on the current code; they may help when changing the database or the functions:

- A new or changed RPC answers 404: PostgREST caches the schema. Run `NOTIFY pgrst, 'reload schema';`.
- A changed return type does not take effect: `CREATE OR REPLACE FUNCTION` cannot change the return type; `DROP FUNCTION` first.
- `npm ci` fails on linux/arm64: a native dependency has no prebuilt arm64 package. Build the functions on an x64 machine or on macOS and copy the output to the server.

## What is in this directory

| Path | Contents |
| --- | --- |
| `self-host/` | The installer (`install.cjs`), the function build (`build-functions.cjs`), the function deploy (`deploy-functions.cjs`), registering GitHub / Google / Microsoft sign-in (`configure-signin.cjs`), the install manifest (`manifest.cjs`), the schema scripts (`baseline.sql`, `aggregation.sql` and the rest), the fork's own part of five functions (`functions/`), and an acceptance harness for developers (`acceptance.cjs`) |
| `migrations/` | The migration history of the official database (PostgreSQL), 59 files. **Never run them on a new database**; the installer picks out the parts it needs |
| `cloudflare/` | The source of the official hosted cloud's newer backend (a Cloudflare Worker). It is tied to upstream's accounts, payments, public leaderboard and domains, and **is not supported for self-hosting** |
| `docs/` | Upstream's self-hosting documents, as they wrote them |

One part of the server code lives outside this directory: the **backend function sources** are in [`desktop/dashboard/edge-patches/`](../desktop/dashboard/edge-patches/). They share type definitions with the dashboard, which is why upstream keeps them under `dashboard/`. This fork leaves them there so that the weekly upstream sync does not run into a large number of conflicts. `build-functions.cjs` reads the 24 that self-hosting needs from there. For the leaderboard's two and the two images it takes everything but the handler; the handler is this fork's own, in `self-host/functions/`.

## Where requests go: official cloud versus a self-hosted instance

The client decides by the address it is given. On the **official address**, reads and uploads go to `https://api.tokentracker.cc` (upstream moved to Cloudflare in v1.5.31). On a **self-hosted instance's address**, reads and uploads go to the instance's own address and anon key, and never touch the official backend.

Linking an official cloud account adds one more kind of request, and only when a user asks for it: the desktop app's local server signs in at `https://api.tokentracker.cc` once, and the instance's `tokentracker-official-link` function calls the official API to verify the token it was handed. Usage data does not travel either way.

Bringing a history over from the official cloud (inside the desktop app only, from 2.2.4 on) also happens only when a user asks for it, and runs the other way. The desktop app's local server signs in at the official API for the user once; the dashboard then uses the token it was handed to read that account's device list and its day-by-day usage from the official cloud, straight from the user's computer, and hands the result to the instance through the two functions every device uploads with, `tokentracker-device-token-issue` and `tokentracker-ingest`. The instance receives the usage alone: each device brought over adds one device record with the platform `import`, named after the words for "official cloud" in the user's interface language and the original device's name. The official email, password and token never reach it, and it needs no upgrade for this.

Bringing a history over from a file (from 2.2.4 on) does not touch the official cloud at all. It is the other road, for when the official cloud opens no history to the account (no subscription or trial, or one that ended more than 30 days ago), and it works on the web too. The user chooses a file a desktop app saved with "Export this device" — the official app's or this app's, which write the same file — and the web page or the desktop app reads it on that device, then hands it to the instance through the same two functions, `tokentracker-device-token-issue` and `tokentracker-ingest`. The instance receives the usage alone: the machine the file came from gets one record with the platform `import`, named after the machine's name and "from a file"; a later file from the same machine lands in that same record, and an hour is kept only with its larger count, so nothing doubles. In the desktop app, when the file is this very machine's own export, the app first asks its local server which days this machine's own history has (`/api/local-usage` and the local `tokentracker-usage-daily`) and brings over only the days the machine no longer has — the part the official app had gathered before a tool cleaned up its old files. Where the local server cannot say, or on the web, the whole file comes over, and the window says what to do then: if this machine uploads here as well, merge the two records on the Usage page. The instance needs no upgrade for this either.

On 2026-12-13 a three-row file was brought over this road to this fork's hosted instance under the test account: the record was made, the same file a second time landed in that same record, and the usage read back had not grown. The window itself was gone through in an isolated browser, against a stand-in that answers as the instance and the local service do: a file from another machine, this machine's own file with only the missing days brought, nothing left to bring, this machine's history unreadable, and a damaged file, in English and Chinese; and once more from a hosted site's address, where no local service is asked.

On a self-hosted instance, with the user signed in and the Cloud sync switch on, the desktop app's dashboard also reports its four device-computed badges to the instance through `tokentracker-device-badges` (the fourth, Model Devotion, from 2.2.5 on; on an instance that has not taken the 2.2.5 function yet, the first three alone): the results alone (the tier, the metric and the hour each tier was reached), never the usage, a project or a device. With the switch off it only reads.

## Related documents

- [docs/self-hosting.md](docs/self-hosting.md) and [docs/self-hosting.zh-CN.md](docs/self-hosting.zh-CN.md): upstream's self-hosting overview
- [docs/self-hosting-backend.md](docs/self-hosting-backend.md): backend installation details and verification evidence
- [docs/self-hosting-status.md](docs/self-hosting-status.md): implementation status and remaining gates
- [InsForge's self-hosting instructions](https://github.com/InsForge/InsForge#self-hosted-docker-compose)
