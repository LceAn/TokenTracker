const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");

const {
  cacheExpiresAtMs,
  getUsageLimits,
  resetUsageLimitsCache,
  USAGE_LIMITS_PROVIDER_IDS,
} = require("./helpers/usage-limits");
const {
  EXTRA_ACCOUNT_CONCURRENCY,
  homeLabel,
  listExtraCodexHomes,
  readCodexExtraAccounts,
} = require("../src/lib/codex-extra-accounts");

// Other Codex accounts on the Limits page (xiufengsun/TokenTracker#1163).
// Every credential below is a fake written into a temporary home, and every
// request is answered by a mock: nothing here reaches chatgpt.com.

const NOW_ISO = "2026-12-10T08:00:00.000Z";
const NOW_MS = Date.parse(NOW_ISO);
const NOW_SEC = NOW_MS / 1000;
const USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
const CREDITS_URL = "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits";
const REFRESH_URL = "https://auth.openai.com/oauth/token";
const TIMED_OUT = "Codex usage request timed out.";

function makeFakeCodexJwt({ planType = "plus", accountId = null, expired = false } = {}) {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const auth = {};
  if (planType) auth.chatgpt_plan_type = planType;
  if (accountId) auth.chatgpt_account_id = accountId;
  const payload = Buffer.from(JSON.stringify({
    "https://api.openai.com/auth": auth,
    jti: `fake-access-${accountId || "none"}`,
    exp: Math.floor(NOW_SEC) + (expired ? -3600 : 3 * 86400),
  })).toString("base64url");
  return `${header}.${payload}.`;
}

function usageBody({ five = 20, weekly = 40, fiveResetsIn = 3600, weeklyResetsIn = 86400 } = {}) {
  return {
    rate_limit: {
      primary_window: { used_percent: five, limit_window_seconds: 18000, reset_at: NOW_SEC + fiveResetsIn },
      secondary_window: { used_percent: weekly, limit_window_seconds: 604800, reset_at: NOW_SEC + weeklyResetsIn },
    },
  };
}

// Answers wham per account id, with an ordinary usage response unless a test
// says otherwise. Anything else — the token refresh endpoint included — never
// answers, so a request that should not be sent at all shows up as a hung
// round instead of passing unnoticed.
function makeFetch() {
  const calls = [];
  const byAccount = new Map();
  const respond = (body, status = 200) => Promise.resolve({ ok: status === 200, status, json: async () => body });
  const handlers = {
    usage: (options) => respond(usageBody(options)),
    status: (status) => respond({}, status),
    hang: () => new Promise(() => {}),
    fail: () => Promise.reject(new TypeError("fetch failed")),
    delay: (ms, response) => new Promise((resolve) => setTimeout(() => resolve(response), ms)),
  };
  const fetchImpl = (url, options = {}) => {
    const accountId = options?.headers?.["ChatGPT-Account-Id"] || null;
    calls.push({ url, accountId, token: options?.headers?.Authorization || null, at: performance.now() });
    if (url === CREDITS_URL) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ available_count: null, total_earned_count: null, credits: [] }),
      });
    }
    if (url !== USAGE_URL) return new Promise(() => {});
    return (byAccount.get(accountId) || handlers.usage)();
  };
  return {
    calls,
    handlers,
    fetchImpl,
    on(accountId, handler) {
      byAccount.set(accountId, handler);
    },
    usageCalls: () => calls.filter((call) => call.url === USAGE_URL),
  };
}

function listFiles(root, relative = "") {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const child = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listFiles(root, child));
    else out.push(child);
  }
  return out.sort();
}

// Relative path -> contents of every file under the fixture, to show that a
// round leaves them as they were.
function readTree(root) {
  const tree = new Map();
  for (const file of listFiles(root)) tree.set(file, fs.readFileSync(path.join(root, ...file.split("/")), "utf8"));
  return tree;
}

// A temporary home with a tracker dir. Codex homes are added under it, each
// with a fake auth.json; the scan-root list is written last so a test can
// first take a reading without any extra account.
function createFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "tokentracker-codex-accounts-"));
  const home = path.join(root, "home");
  const trackerDir = path.join(home, ".tokentracker", "tracker");
  fs.mkdirSync(trackerDir, { recursive: true });
  const accessTokens = [];
  const tokensByAccount = new Map();
  const secrets = [];
  return {
    root,
    home,
    trackerDir,
    accessTokens,
    tokensByAccount,
    secrets,
    addHome(relative, { accountId = null, planType = "plus", expired = false, auth = "full" } = {}) {
      const dir = path.join(home, ...relative.split("/"));
      fs.mkdirSync(dir, { recursive: true });
      if (auth === "none") return dir;
      const accessToken = makeFakeCodexJwt({ planType, accountId, expired });
      const authJson = auth === "full"
        ? {
          tokens: {
            access_token: accessToken,
            id_token: accessToken,
            refresh_token: `fake-refresh-${accountId}`,
            account_id: accountId,
          },
          last_refresh: new Date(NOW_MS - 30 * 86400000).toISOString(),
        }
        : { tokens: { refresh_token: `fake-refresh-${accountId}` } };
      const authPath = path.join(dir, "auth.json");
      fs.writeFileSync(authPath, `${JSON.stringify(authJson, null, 2)}\n`);
      accessTokens.push(accessToken);
      if (accountId) {
        tokensByAccount.set(accountId, accessToken);
        secrets.push(`fake-refresh-${accountId}`, accountId);
      }
      return dir;
    },
    listHomes(dirs, { trackerDir: configDir = trackerDir } = {}) {
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(path.join(configDir, "config.json"), JSON.stringify({ scanRoots: { codex: dirs } }, null, 2));
    },
    readAuth(dir) {
      return fs.readFileSync(path.join(dir, "auth.json"), "utf8");
    },
    files: () => listFiles(root),
    cleanup() {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

function limitsOptions(fixture, fetch, { providerTimeoutMs = 2000, ...extra } = {}) {
  return {
    home: fixture.home,
    platform: "linux",
    env: {},
    providerTimeoutMs,
    nowMs: NOW_MS,
    securityRunner() {
      return { status: 1, stdout: "" };
    },
    commandRunner() {
      return { status: 1, stdout: "" };
    },
    fetchImpl: fetch.fetchImpl,
    hiddenProviders: USAGE_LIMITS_PROVIDER_IDS.filter((id) => id !== "codex"),
    ...extra,
  };
}

function withoutExtras(codex) {
  const { extra_accounts: _extraAccounts, ...primary } = codex;
  return primary;
}

function window_(used, seconds, resetsIn) {
  return { used_percent: used, limit_window_seconds: seconds, reset_at: NOW_SEC + resetsIn };
}

describe("other Codex accounts on the limits aggregate (xiufengsun/TokenTracker#1163)", () => {
  it("lists every listed home that is signed in, each asked with its own account, beside an unchanged primary account", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.addHome("accounts/codex-personal", { accountId: "acc-personal", planType: "pro" });

    resetUsageLimitsCache();
    const before = makeFetch();
    const primaryOnly = await getUsageLimits(limitsOptions(fixture, before));
    assert.equal(primaryOnly.codex.configured, true);
    assert.equal(Object.hasOwn(primaryOnly.codex, "extra_accounts"), false, "no list, no extra accounts");

    // `~` entries expand against the home, never against the working directory.
    fixture.listHomes(["~/codex-work", "~/accounts/codex-personal"]);
    resetUsageLimitsCache();
    const fetch = makeFetch();
    fetch.on("acc-work", () => fetch.handlers.usage({ five: 12, weekly: 55 }));
    const result = await getUsageLimits(limitsOptions(fixture, fetch));

    assert.deepEqual(result.codex.extra_accounts, [
      {
        configured: true,
        label: "codex-work",
        plan_type: "plus",
        plan_label: "Plus",
        error: null,
        primary_window: window_(12, 18000, 3600),
        secondary_window: window_(55, 604800, 86400),
        credit_window: null,
        spark_primary_window: null,
        spark_secondary_window: null,
        reset_credits: null,
        stale: false,
        cached_at: NOW_ISO,
      },
      {
        configured: true,
        label: "codex-personal",
        plan_type: "pro",
        plan_label: "Pro",
        error: null,
        primary_window: window_(20, 18000, 3600),
        secondary_window: window_(40, 604800, 86400),
        credit_window: null,
        spark_primary_window: null,
        spark_secondary_window: null,
        reset_credits: null,
        stale: false,
        cached_at: NOW_ISO,
      },
    ]);
    assert.deepEqual(
      fetch.usageCalls().map((call) => call.accountId).sort(),
      ["acc-personal", "acc-primary", "acc-work"],
      "one usage read per account, under its own account id",
    );
    for (const call of fetch.usageCalls()) {
      assert.equal(
        call.token,
        `Bearer ${fixture.tokensByAccount.get(call.accountId)}`,
        "each account's read carries that account's own token",
      );
    }
    assert.equal(result.codex.plan_label, "Plus", "the primary account keeps its own plan");
    assert.deepEqual(withoutExtras(result.codex), primaryOnly.codex, "the primary account's result is unchanged");
  });

  it("leaves out a home without credentials, a home listed twice, the primary home and an account already listed", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-empty", { auth: "none" });
    fixture.addHome("codex-no-token", { accountId: "acc-no-token", auth: "refresh-only" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.addHome("codex-same-account", { accountId: "acc-work" });
    fixture.addHome("codex-link-to-primary", { accountId: "acc-primary" });
    fixture.listHomes([
      "~/codex-empty",
      "~/codex-no-token",
      "codex-work",
      "./codex-work",
      "~/.codex",
      "codex-same-account",
      "codex-link-to-primary",
      "~/codex-work/",
    ]);
    const fetch = makeFetch();
    const result = await getUsageLimits(limitsOptions(fixture, fetch));

    assert.deepEqual(
      result.codex.extra_accounts.map((account) => account.label),
      ["codex-work"],
      "only the home that is signed in with an account of its own",
    );
    assert.deepEqual(
      fetch.usageCalls().map((call) => call.accountId).sort(),
      ["acc-primary", "acc-work"],
      "an account is read once, whichever homes hold it",
    );
  });

  it("names an account after its folder, or the folder holding a home called .codex, and numbers repeated names", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("work/.codex", { accountId: "acc-a" });
    fixture.addHome("personal/.CODEX", { accountId: "acc-b" });
    fixture.addHome("one/codex", { accountId: "acc-c" });
    fixture.addHome("two/codex", { accountId: "acc-d" });
    fixture.addHome("bare", { accountId: "acc-e" });
    fixture.listHomes(["~/work/.codex", "~/personal/.CODEX", "~/one/codex", "~/two/codex", "~/bare"]);
    const result = await getUsageLimits(limitsOptions(fixture, makeFetch()));

    assert.deepEqual(
      result.codex.extra_accounts.map((account) => account.label),
      ["work", "personal", "codex", "codex (2)", "bare"],
    );
    for (const account of result.codex.extra_accounts) {
      assert.equal(account.plan_label, "Plus");
    }
  });

  it("reads no credential of the other accounts while the Codex provider is hidden", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.listHomes(["~/codex-work"]);
    const authPath = path.join(fixture.home, "codex-work", "auth.json");
    const read = [];
    // readJson awaits fs/promises.readFile when it runs, so recording that
    // module's property sees every file the aggregate opens.
    const fsp = require("node:fs/promises");
    const originalReadFile = fsp.readFile;
    t.mock.method(fsp, "readFile", (target, ...rest) => {
      read.push(String(target));
      return originalReadFile(target, ...rest);
    });

    resetUsageLimitsCache();
    const fetch = makeFetch();
    const hidden = await getUsageLimits(limitsOptions(fixture, fetch, {
      hiddenProviders: [...USAGE_LIMITS_PROVIDER_IDS],
    }));
    assert.deepEqual(hidden.codex, { configured: false }, "the hidden row is the bare sentinel");
    assert.equal(read.includes(authPath), false, "the extra account's auth.json is not opened");
    assert.equal(fetch.calls.length, 0, "and nothing is asked upstream");

    resetUsageLimitsCache();
    const visible = await getUsageLimits(limitsOptions(fixture, fetch));
    assert.equal(visible.codex.extra_accounts?.length, 1);
    assert.equal(read.includes(authPath), true, "the same home is opened once the provider is visible again");
  });

  it("reports a hung account as timed out at the provider timeout, with the primary account none the slower", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.addHome("codex-hang", { accountId: "acc-hang" });
    fixture.listHomes(["~/codex-hang", "~/codex-work"]);

    resetUsageLimitsCache();
    const calm = makeFetch();
    const reference = await getUsageLimits(limitsOptions(fixture, calm));

    resetUsageLimitsCache();
    const fetch = makeFetch();
    fetch.on("acc-hang", () => fetch.handlers.hang());
    const startedAt = performance.now();
    const result = await getUsageLimits(limitsOptions(fixture, fetch, { providerTimeoutMs: 300 }));
    const elapsedMs = performance.now() - startedAt;

    assert.ok(elapsedMs >= 280, `the deadline is the provider timeout, not sooner (took ${Math.round(elapsedMs)} ms)`);
    assert.ok(elapsedMs < 2500, `one hung account must not hold the round (took ${Math.round(elapsedMs)} ms)`);
    assert.deepEqual(withoutExtras(result.codex), withoutExtras(reference.codex), "the primary account reads as it does without the hung account");
    assert.deepEqual(
      result.codex.extra_accounts.map((account) => [account.label, account.error, account.primary_window?.used_percent ?? null]),
      [["codex-hang", TIMED_OUT, null], ["codex-work", null, 20]],
      "the hung account alone reports the timeout",
    );
    const primaryCall = fetch.usageCalls().find((call) => call.accountId === "acc-primary");
    assert.ok(primaryCall, "the primary account is read");
    assert.ok(primaryCall.at - startedAt < 150, "its read starts at once, not behind the extra accounts");
  });

  it("ends the round at the provider timeout even when every extra account hangs and the pool is full", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    const homes = ["one", "two", "three", "four", "five"];
    homes.forEach((name, index) => fixture.addHome(`codex-${name}`, { accountId: `acc-${index}` }));
    fixture.listHomes(homes.map((name) => `~/codex-${name}`));
    const fetch = makeFetch();
    homes.forEach((_name, index) => fetch.on(`acc-${index}`, () => fetch.handlers.hang()));

    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    t.after(() => process.off("unhandledRejection", onUnhandled));

    const startedAt = performance.now();
    const result = await getUsageLimits(limitsOptions(fixture, fetch, { providerTimeoutMs: 300 }));
    const elapsedMs = performance.now() - startedAt;
    // Give a late rejection of an abandoned request time to surface.
    await new Promise((resolve) => setTimeout(resolve, 100));

    assert.ok(elapsedMs < 2500, `five hung accounts must not hold the round (took ${Math.round(elapsedMs)} ms)`);
    assert.equal(result.codex.error, null);
    assert.equal(result.codex.extra_accounts.length, 5);
    assert.ok(result.codex.extra_accounts.every((account) => account.error === TIMED_OUT));
    assert.deepEqual(unhandled, []);
  });

  it("never refreshes an extra account's tokens and writes nothing", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    const work = fixture.addHome("codex-work", { accountId: "acc-work", expired: true });
    const spare = fixture.addHome("codex-spare", { accountId: "acc-spare", expired: true });
    fixture.listHomes(["~/codex-work", "~/codex-spare"]);
    const filesBefore = fixture.files();
    const treeBefore = readTree(fixture.root);
    const authBefore = [work, spare].map((dir) => ({
      raw: fixture.readAuth(dir),
      mtimeMs: fs.statSync(path.join(dir, "auth.json")).mtimeMs,
    }));

    const fetch = makeFetch();
    fetch.on("acc-work", () => fetch.handlers.status(401));
    const result = await getUsageLimits(limitsOptions(fixture, fetch));

    assert.equal(
      fetch.calls.some((call) => call.url === REFRESH_URL),
      false,
      "the token endpoint is not asked for an extra account, expired or not",
    );
    assert.deepEqual(
      fixture.files().filter((file) => !filesBefore.includes(file)),
      ["home/.tokentracker/tracker/codex-usage-limits-cache.json"],
      "the only new file is the one the primary account has always written",
    );
    const treeAfter = readTree(fixture.root);
    for (const [file, contents] of treeBefore) {
      assert.equal(treeAfter.get(file), contents, `${file} is byte for byte what it was`);
    }
    [work, spare].forEach((dir, index) => {
      assert.equal(fs.statSync(path.join(dir, "auth.json")).mtimeMs, authBefore[index].mtimeMs, "auth.json was not rewritten");
    });
    assert.equal(
      Object.hasOwn(JSON.parse(fs.readFileSync(path.join(fixture.trackerDir, "codex-usage-limits-cache.json"), "utf8")).codex, "extra_accounts"),
      false,
      "the primary account's own disk cache does not carry them",
    );
    assert.equal(result.codex.extra_accounts[0].auth_action_required, "reauth");
  });

  it("reports a failure on the account it belongs to and on no other", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    const names = ["refused", "forbidden", "broken", "offline", "fine"];
    names.forEach((name) => fixture.addHome(`codex-${name}`, { accountId: `acc-${name}` }));
    fixture.listHomes(names.map((name) => `~/codex-${name}`));
    const fetch = makeFetch();
    fetch.on("acc-refused", () => fetch.handlers.status(401));
    fetch.on("acc-forbidden", () => fetch.handlers.status(403));
    fetch.on("acc-broken", () => fetch.handlers.status(500));
    fetch.on("acc-offline", () => fetch.handlers.fail());
    const result = await getUsageLimits(limitsOptions(fixture, fetch));

    assert.equal(result.codex.error, null, "the primary account is not touched by any of them");
    assert.deepEqual(
      result.codex.extra_accounts.map((account) => [account.label, account.error, account.auth_action_required ?? null, account.primary_window]),
      [
        ["codex-refused", "Codex refused this account's sign-in (HTTP 401). Its tokens are only read here, never refreshed.", "reauth", undefined],
        ["codex-forbidden", null, null, null],
        ["codex-broken", "Codex API returned 500", null, undefined],
        ["codex-offline", "fetch failed", null, undefined],
        ["codex-fine", null, null, window_(20, 18000, 3600)],
      ],
    );
  });

  it("carries no token, account id or folder path in what it hands out", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.addHome("codex-refused", { accountId: "acc-refused", expired: true });
    fixture.listHomes(["~/codex-work", "~/codex-refused"]);
    const fetch = makeFetch();
    fetch.on("acc-refused", () => fetch.handlers.status(401));
    const result = await getUsageLimits(limitsOptions(fixture, fetch));
    const payload = JSON.stringify(result);

    assert.equal(result.codex.extra_accounts.length, 2);
    for (const secret of [...fixture.accessTokens, ...fixture.secrets, fixture.home, path.join(fixture.home, "codex-work")]) {
      // Compared the way JSON writes it, backslashes escaped.
      const written = JSON.stringify(secret).slice(1, -1);
      assert.equal(payload.includes(written), false, `the payload must not contain ${secret.slice(0, 16)}…`);
    }
  });

  it("expires the saved round when an extra account's window resets", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.listHomes(["~/codex-work"]);
    const fetch = makeFetch();
    fetch.on("acc-work", () => fetch.handlers.usage({ fiveResetsIn: 60 }));
    const result = await getUsageLimits(limitsOptions(fixture, fetch));

    assert.equal(cacheExpiresAtMs(result, NOW_MS), NOW_MS + 60_000, "the earliest reset of any account ends the round's cache");
  });

  it("shows the other accounts when the default location has no sign-in", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { auth: "none" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.listHomes(["~/codex-work"]);
    const result = await getUsageLimits(limitsOptions(fixture, makeFetch()));

    assert.equal(result.codex.configured, false, "the primary account is still reported as not signed in");
    assert.deepEqual(result.codex.extra_accounts.map((account) => account.label), ["codex-work"]);
  });

  it("does not list the home CODEX_HOME points to, only the other listed homes", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    const envHome = fixture.addHome("env-home", { accountId: "acc-env" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    fixture.addHome(".codex", { accountId: "acc-default" });
    fixture.listHomes([envHome, "~/codex-work"]);
    const fetch = makeFetch();
    const result = await getUsageLimits(limitsOptions(fixture, fetch, { env: { CODEX_HOME: envHome } }));

    assert.equal(result.codex.plan_type, "plus");
    assert.deepEqual(
      fetch.usageCalls().map((call) => call.accountId).sort(),
      ["acc-env", "acc-work"],
      "the home CODEX_HOME names is the primary account, the default location is not read at all",
    );
    assert.deepEqual(result.codex.extra_accounts.map((account) => account.label), ["codex-work"]);
  });

  it("finds the list where the local API keeps the tracker data", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    const elsewhere = path.join(fixture.root, "tracker-elsewhere");
    fixture.listHomes(["~/codex-work"], { trackerDir: elsewhere });
    const result = await getUsageLimits(limitsOptions(fixture, makeFetch(), { trackerDir: elsewhere }));

    assert.deepEqual(result.codex.extra_accounts.map((account) => account.label), ["codex-work"]);
  });

  it("asks nothing when no home is listed or the list cannot be read", async (t) => {
    const fixture = createFixture();
    t.after(() => {
      resetUsageLimitsCache();
      fixture.cleanup();
    });
    fixture.addHome(".codex", { accountId: "acc-primary" });
    fixture.addHome("codex-work", { accountId: "acc-work" });
    for (const config of [undefined, "{ not json", JSON.stringify({ scanRoots: { codex: " ~/codex-work " } }), JSON.stringify({ scanRoots: { codex: ["~/codex-work", 42, "", null, "~/"] } })]) {
      if (config === undefined) fs.rmSync(path.join(fixture.trackerDir, "config.json"), { force: true });
      else fs.writeFileSync(path.join(fixture.trackerDir, "config.json"), config);
      resetUsageLimitsCache();
      const fetch = makeFetch();
      const result = await getUsageLimits(limitsOptions(fixture, fetch));
      const labels = result.codex.extra_accounts?.map((account) => account.label) ?? [];
      assert.deepEqual(
        labels,
        config && config.includes("~/codex-work") ? ["codex-work"] : [],
        `a list written as ${JSON.stringify(config)} must not fail the round`,
      );
      assert.equal(result.codex.error, null);
    }
  });
});

describe("listExtraCodexHomes", () => {
  it("expands entries against the home, drops the primary home and repeats, and works from paths alone", async (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());
    const work = path.join(fixture.home, "codex-work");
    const other = path.join(fixture.home, "codex-other");
    const defaultHome = path.join(fixture.home, ".codex");
    const envHome = path.join(fixture.home, "env-home");
    const configPath = path.join(fixture.trackerDir, "config.json");
    fs.writeFileSync(configPath, JSON.stringify({
      scanRoots: {
        codex: ["~/.codex", "codex-work", "~/codex-work", work, "", 7, "~/codex-other"],
        claude: ["~/should-not-matter"],
      },
    }));
    // With CODEX_HOME set, the default location is one of the other accounts.
    assert.deepEqual(
      await listExtraCodexHomes({ home: fixture.home, env: { CODEX_HOME: envHome } }),
      [defaultHome, work, other],
    );
    assert.deepEqual(
      await listExtraCodexHomes({ home: fixture.home, env: {} }),
      [work, other],
      "without CODEX_HOME the default location is the primary home",
    );
    assert.deepEqual(
      await listExtraCodexHomes({ home: fixture.home, env: { CODEX_HOME: work } }),
      [defaultHome, other],
      "a listed home that is the primary one is not an extra account",
    );
    // None of these folders exists: the homes are not probed here.
    assert.deepEqual(fs.existsSync(work), false);
  });

  it("answers nothing without a home or without a list", async (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());
    assert.deepEqual(await listExtraCodexHomes({}), []);
    assert.deepEqual(await listExtraCodexHomes({ home: fixture.home, env: {} }), []);
    assert.deepEqual(await listExtraCodexHomes({ home: fixture.home, env: {}, trackerDir: path.join(fixture.root, "missing") }), []);
    assert.deepEqual(await listExtraCodexHomes({ home: fixture.home, env: { CODEX_HOME: path.join(fixture.home, ".codex") } }), []);
  });
});

describe("homeLabel", () => {
  it("uses the folder's own name, or the folder holding a home called .codex", () => {
    const accounts = path.resolve("D:/accounts");
    assert.equal(homeLabel(path.join(accounts, "work")), "work");
    assert.equal(homeLabel(path.join(accounts, "work", ".codex")), "work");
    assert.equal(homeLabel(path.join(accounts, "Work", ".CODEX")), "Work");
    assert.equal(homeLabel(path.join(accounts, "bare")), "bare");
    assert.equal(homeLabel(path.join(accounts, "x", ".codex", "")), "x");
  });
});

describe("readCodexExtraAccounts", () => {
  // A fixture of n listed homes with no file on disk: the credential reader is
  // injected, so these tests are about the pool and the deadline only.
  function poolFixture(count) {
    const fixture = createFixture();
    const homes = [];
    for (let index = 0; index < count; index += 1) {
      homes.push(fixture.addHome(`home-${index}`, { accountId: `acc-${index}` }));
    }
    fixture.listHomes(homes.map((dir) => path.relative(fixture.home, dir).split(path.sep).join("/")));
    const readAuthBundle = async (codexHome) => ({
      accessToken: `fake-token-${path.basename(codexHome)}`,
      accountId: `acc-${path.basename(codexHome).slice(5)}`,
      planType: "plus",
      authPath: path.join(codexHome, "auth.json"),
    });
    const usage = () => ({
      upstream_status: 200,
      primary_window: window_(10, 18000, 3600),
      secondary_window: null,
      credit_window: null,
      spark_primary_window: null,
      spark_secondary_window: null,
      reset_credits: null,
    });
    return { fixture, homes, readAuthBundle, usage };
  }

  it(`reads at most ${EXTRA_ACCOUNT_CONCURRENCY} accounts at the same time, and more than one`, async (t) => {
    const { fixture, homes, readAuthBundle, usage } = poolFixture(7);
    t.after(() => fixture.cleanup());
    let inFlight = 0;
    let peak = 0;
    const accounts = await readCodexExtraAccounts({
      home: fixture.home,
      env: {},
      fetchImpl: () => new Promise(() => {}),
      providerTimeoutMs: 5000,
      readAuthBundle,
      fetchUsage: async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 25));
        inFlight -= 1;
        return usage();
      },
    });

    assert.equal(accounts.length, homes.length);
    assert.equal(peak, EXTRA_ACCOUNT_CONCURRENCY, "three at a time, not one by one and not all seven at once");
    assert.deepEqual(accounts.map((account) => account.label), homes.map((_home, index) => `home-${index}`));
  });

  it("reports an account still waiting for a free slot as timed out once the deadline has passed", async (t) => {
    const { fixture, readAuthBundle, usage } = poolFixture(3);
    t.after(() => fixture.cleanup());
    const asked = [];
    const startedAt = performance.now();
    const accounts = await readCodexExtraAccounts({
      home: fixture.home,
      env: {},
      fetchImpl: () => new Promise(() => {}),
      providerTimeoutMs: 150,
      concurrency: 1,
      readAuthBundle,
      fetchUsage: async (accessToken) => {
        asked.push(accessToken);
        return accessToken.endsWith("home-0") ? new Promise(() => {}) : usage();
      },
    });
    const elapsedMs = performance.now() - startedAt;

    assert.deepEqual(asked, ["fake-token-home-0"], "the slot stays with the hung account");
    assert.deepEqual(accounts.map((account) => [account.label, account.error]), [
      ["home-0", TIMED_OUT],
      ["home-1", TIMED_OUT],
      ["home-2", TIMED_OUT],
    ]);
    assert.ok(elapsedMs >= 140 && elapsedMs < 1500, `the group ends at its deadline (took ${Math.round(elapsedMs)} ms)`);
  });

  it("leaves out a home whose sign-in cannot be read in time, and reads the others all the same", async (t) => {
    const { fixture, readAuthBundle, usage } = poolFixture(3);
    t.after(() => fixture.cleanup());
    const accounts = await readCodexExtraAccounts({
      home: fixture.home,
      env: {},
      fetchImpl: () => new Promise(() => {}),
      providerTimeoutMs: 150,
      // home-1 stands for a folder on a share that does not answer.
      readAuthBundle: (codexHome) => (codexHome.endsWith("home-1") ? new Promise(() => {}) : readAuthBundle(codexHome)),
      fetchUsage: async () => usage(),
    });

    assert.deepEqual(accounts.map((account) => [account.label, account.error]), [
      ["home-0", null],
      ["home-2", null],
    ]);
  });

  it("ignores an answer that arrives after the deadline and leaves no rejection behind", async (t) => {
    const { fixture, readAuthBundle, usage } = poolFixture(2);
    t.after(() => fixture.cleanup());
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    t.after(() => process.off("unhandledRejection", onUnhandled));
    const late = () => new Promise((_resolve, reject) => {
      setTimeout(() => reject(new Error("too late")), 150);
    });
    const accounts = await readCodexExtraAccounts({
      home: fixture.home,
      env: {},
      fetchImpl: () => new Promise(() => {}),
      providerTimeoutMs: 100,
      readAuthBundle,
      fetchUsage: (accessToken) => (accessToken.endsWith("home-0") ? late() : usage()),
    });
    assert.deepEqual(accounts.map((account) => account.error), [TIMED_OUT, null]);
    // The late answer falls due after the group has ended; give it time.
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.deepEqual(unhandled, []);
  });

  it("leaves out an account whose credentials are the primary account's", async (t) => {
    const { fixture, readAuthBundle } = poolFixture(2);
    t.after(() => fixture.cleanup());
    const asked = [];
    const accounts = await readCodexExtraAccounts({
      home: fixture.home,
      env: {},
      fetchImpl: () => new Promise(() => {}),
      providerTimeoutMs: 2000,
      readAuthBundle: async (codexHome) => ({
        ...(await readAuthBundle(codexHome)),
        accountId: "acc-same",
        authPath: path.join(fixture.home, "elsewhere", "auth.json"),
      }),
      primaryAccountId: "acc-same",
      fetchUsage: async (accessToken) => {
        asked.push(accessToken);
        return {};
      },
    });
    assert.deepEqual(accounts, []);
    assert.deepEqual(asked, []);
  });

  it("lists nothing when there is no usage call to make", async (t) => {
    const { fixture } = poolFixture(2);
    t.after(() => fixture.cleanup());
    assert.deepEqual(await readCodexExtraAccounts({ home: fixture.home, env: {} }), []);
  });
});
