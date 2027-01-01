const fs = require("node:fs");
const path = require("node:path");
// This folder sits beside the npm package and borrows from it: the reviewed
// function sources live in that package's dashboard tree (read through `root`
// and `read`). The migrations it extracts SQL from sit next to this folder,
// and its own schema scripts sit in it.
const root = path.resolve(__dirname,"../../desktop");
const server = path.resolve(__dirname,"..");
const read = name => fs.readFileSync(path.join(root,name),"utf8");
const readMigration = name => fs.readFileSync(path.join(server,name),"utf8");
const readOwn = name => fs.readFileSync(path.join(__dirname,name),"utf8");
function stripTransaction(sql) {
  return sql.replace(/^[ \t]*BEGIN;[ \t]*\n/im, "").replace(/\n[ \t]*COMMIT;[ \t]*\n?$/i, "\n");
}
function functionSql(source,name) {
  const matchName = source.match(new RegExp(`CREATE(?: OR REPLACE)? FUNCTION public\\.${name}\\(`));
  const start = matchName?.index ?? -1;
  if (start < 0) throw Error(`Missing reviewed function ${name}`);
  const match = source.slice(start).match(/AS (\$\w*\$)/);
  if (!match) throw Error(`Missing function delimiter ${name}`);
  const body = source.indexOf(match[1],start)+match[1].length;
  const end = source.indexOf(match[1]+";",body);
  if (end < 0) throw Error(`Missing function end ${name}`);
  return source.slice(start,end+match[1].length+1).replace(/^CREATE FUNCTION/,"CREATE OR REPLACE FUNCTION");
}
// The functions of the instance's own leaderboard come last, so an instance
// that had the first fifteen keeps their order in its deployment.
const privateFunctions = [
  "tokentracker-device-flow-authorize","tokentracker-device-flow-grant","tokentracker-device-flow-poll",
  "tokentracker-device-token-issue","tokentracker-device-rename","tokentracker-ingest",
  "tokentracker-account-summary","tokentracker-account-daily","tokentracker-account-hourly",
  "tokentracker-account-monthly","tokentracker-account-heatmap","tokentracker-account-model-breakdown",
  "tokentracker-account-devices","tokentracker-billing","tokentracker-official-link",
  "tokentracker-public-visibility","tokentracker-leaderboard","tokentracker-leaderboard-profile",
  // Last, so that an instance which had the eighteen keeps their order too:
  // the badges a device computes, shared across the devices of an account.
  "tokentracker-device-badges",
  // Last for the same reason: one device record folded into another.
  "tokentracker-device-merge",
  // Last for the same reason: the two images a README takes — a badge and a
  // profile card — which upstream reads from a snapshot and the bundle's
  // read from the board.
  "tokentracker-badge-svg","tokentracker-embed-svg",
  // Last for the same reason: the spellings of one model the user merged
  // into one row, kept per account so every device shows the same rows.
  "tokentracker-model-groups",
  "tokentracker-themes",
];
// The browser calls these directly, with no server of its own in between: the
// device sign-in's two, the board and its profile pages, read by anyone, the
// switch, turned by the signed-in user it is about, and the two images, which
// an <img> asks for and so carry no key.
const publicFunctions = ["tokentracker-device-flow-authorize","tokentracker-device-flow-poll",
  "tokentracker-public-visibility","tokentracker-leaderboard","tokentracker-leaderboard-profile",
  "tokentracker-badge-svg","tokentracker-embed-svg","tokentracker-themes"];
// Upstream's profile function, everything before its handler: the pricing
// above all, which the board's two functions price rows with as it does, and
// the two images after them as well.
const leaderboardHelpersSource = "dashboard/edge-patches/tokentracker-leaderboard-profile.ts";
const leaderboardHandlersStart = "export default async function (req: Request): Promise<Response> {";
// Five functions have a handler of the bundle's own, in functions/. Each
// says what it takes of upstream's file, and what to call it when a line of it
// moved. `before`: everything upstream defines before its handler, with the
// bundle's handler after it. `whole`: all of upstream's, its handler kept
// under another name, with the bundle's handler after that to call it and add
// to what it answers.
const handlerFunctions = {
  "tokentracker-public-visibility": {whole:"dashboard/edge-patches/tokentracker-public-visibility.ts",what:"Public visibility"},
  "tokentracker-leaderboard": {before:leaderboardHelpersSource,what:"Leaderboard profile"},
  "tokentracker-leaderboard-profile": {before:leaderboardHelpersSource,what:"Leaderboard profile"},
  "tokentracker-badge-svg": {before:"dashboard/edge-patches/tokentracker-badge-svg.ts",what:"README badge"},
  "tokentracker-embed-svg": {before:"dashboard/edge-patches/tokentracker-embed-svg.ts",what:"Profile card"},
};
function steps() {
  const sessions=readMigration("migrations/20260817120000_account-session-states.sql");
  const concurrent=readMigration("migrations/20260719152022_harden-backend-concurrency.sql");
  return [
    {id:"01-private-baseline",sql:readOwn("baseline.sql")},
    {id:"02-account-sessions",sql:sessions.slice(0,sessions.indexOf("-- Leaderboard: account-level sources")) + `
CREATE TRIGGER self_host_sessions_insert_cache AFTER INSERT ON public.tokentracker_account_session_states
  REFERENCING NEW TABLE AS changed_new FOR EACH STATEMENT EXECUTE FUNCTION public.self_host_invalidate_usage_cache();
CREATE TRIGGER self_host_sessions_update_cache AFTER UPDATE ON public.tokentracker_account_session_states
  REFERENCING OLD TABLE AS changed_old NEW TABLE AS changed_new FOR EACH STATEMENT EXECUTE FUNCTION public.self_host_invalidate_usage_cache();
CREATE TRIGGER self_host_sessions_delete_cache AFTER DELETE ON public.tokentracker_account_session_states
  REFERENCING OLD TABLE AS changed_old FOR EACH STATEMENT EXECUTE FUNCTION public.self_host_invalidate_usage_cache();` },
    {id:"03-device-identity",sql:functionSql(concurrent,"refresh_tokentracker_device_identity")},
    {id:"04-private-aggregation",sql:[
      readOwn("aggregation.sql"),
      functionSql(readMigration("migrations/20260904090000_promote-single-scan-account-usage.sql"),"account_usage_grouped_v2"),
      functionSql(concurrent,"account_usage_grouped_cached"),
      readMigration("migrations/20260918041500_fold-account-summary-and-heatmap-aggregation.sql"),
      readMigration("migrations/20260918043000_fold-account-model-breakdown-aggregation.sql"),
      readMigration("migrations/20260918050000_fold-account-daily-aggregation.sql"),
      readMigration("migrations/20261002090000_compact-account-model-wire.sql"),
      readMigration("migrations/20261003093000_compact-account-summary-model-wire.sql"),
      readOwn("private-rpc-access.sql"),
    ].join("\n\n")},
    ...["20261003120000_cloud-subscriptions.sql","20261004120000_cloud-machine-access.sql",
      "20261007120000_cloud-waffo.sql","20261007130000_cloud-waffo-retry.sql","20261007140000_cloud-waffo-attempts.sql",
      "20261007150000_cloud-waffo-authorizations.sql","20261007160000_cloud-waffo-sandbox-periods.sql"]
      .map(name=>({id:name.slice(0,-4),sql:readMigration("migrations/"+name)})),
    {id:"10-self-hosted-policy",sql:readMigration("migrations/20261008120000_self-hosted-access.sql")},
    {id:"11-token-environment-validation",sql:readMigration("migrations/20261008120001_validate-cloud-token-environment.sql")},
    {id:"12-pro-gifts",sql:readMigration("migrations/20261009120000_cloud-gifts.sql")},
    {id:"13-machine-alias-cascade",sql:readMigration("migrations/20261012120000_cloud-machine-alias-cascade.sql")},
    {id:"14-usage-cost-provenance",sql:[
      // usage_cost_provenance_v1 calls this peak/off-peak calendar; the hosted
      // leaderboard migrations that create it are not part of the self-host set.
      `CREATE OR REPLACE FUNCTION public.leaderboard_pricing_tier(p_model text,p_hour_start timestamptz)
  RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE
    WHEN lower(p_model) LIKE '%deepseek-v4-flash%' OR lower(p_model) LIKE '%deepseek-v4.1-flash%'
      OR lower(p_model) LIKE '%deepseek-flash%' OR lower(p_model) LIKE '%deepseek-v4-pro%' THEN CASE
      WHEN p_hour_start >= timestamptz '2026-08-22T16:00:00Z'
        AND extract(dow FROM ((p_hour_start AT TIME ZONE 'UTC')+interval '8 hours')) IN (0,6) THEN 'off_peak'
      WHEN extract(hour FROM p_hour_start AT TIME ZONE 'UTC')>=1 AND extract(hour FROM p_hour_start AT TIME ZONE 'UTC')<4
        OR extract(hour FROM p_hour_start AT TIME ZONE 'UTC')>=6 AND extract(hour FROM p_hour_start AT TIME ZONE 'UTC')<10
      THEN 'peak' ELSE 'off_peak' END ELSE 'peak' END $f$;
REVOKE ALL ON FUNCTION public.leaderboard_pricing_tier(text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_pricing_tier(text,timestamptz) TO project_admin;`,
      stripTransaction(readMigration("migrations/20261124022850_usage-cost-provenance.sql")),
    ].join("\n")},
    // Fixes what the 14 functions read on a fresh install: without these
    // columns tokentracker-billing cannot list orders and every account read
    // fails with a 503. It is appended, never folded into an earlier step, so
    // existing installations pick it up on their next run of the installer.
    {id:"15-cloud-order-columns",sql:readOwn("cloud-order-columns.sql")},
    // The table behind the Account page's official cloud binding. Appended for
    // the same reason as the step above: existing installations keep their
    // recorded checksums and pick this one up on the next run.
    {id:"16-official-account-links",sql:readOwn("official-account-links.sql")},
    // The instance's own leaderboard, the profile pages it leads to and the
    // switch that takes a user off it. Appended like the two before it.
    {id:"17-self-host-leaderboard",sql:readOwn("leaderboard.sql")},
    // The badges each device computes, kept per account so that every device
    // signed in to it shows the best any of them has done. Appended like the
    // three before it: an installed step is never edited.
    {id:"18-self-host-device-badges",sql:readOwn("device-badges.sql")},
    // A device record folded into another of the same account: the history
    // brought over from another server, or a machine that signed in twice.
    // Appended like the four before it.
    {id:"19-self-host-device-merge",sql:readOwn("device-merge.sql")},
    // The twelve achievements the official cloud works out, worked out by the
    // instance from the usage it holds. Appended like the five before it. Its
    // SQL is put together from upstream's file and the bundle's own, not read.
    {id:"20-self-host-usage-badges",sql:usageBadgesSql()},
    // The badge a user wears as a title and the ones shown first on their
    // profile, with the board's read of a user carrying the title. Appended
    // like the six before it.
    {id:"21-self-host-badge-profile",sql:readOwn("badge-profile.sql")},
    // The spellings of one model a user merged into one row, kept per
    // account. Appended like the seven before it.
    {id:"22-self-host-model-groups",sql:readOwn("model-groups.sql")},
    {id:"23-self-host-themes",sql:readOwn("themes.sql")},
    // Append the UTC rate calendar without changing any installed step's checksum.
    {id:"23-gemini-flash-time-pricing",sql:readMigration("migrations/20261229120000_gemini-flash-time-pricing.sql")},
    {id:"24-hy4-discount-time-pricing",sql:readMigration("migrations/20261231070000_hy4-discount-time-pricing.sql")},
    {id:"25-self-host-community",sql:readOwn("community.sql")},
    {id:"26-self-host-menubar",sql:menuBarFilterSql()},
  ];
}

// Step 25 is immutable. Reuse only its original RPC and grants, never the
// table DDL. Both the full and scoped installers record the same new hash.
function menuBarFilterSql() {
  const source = readOwn("community.sql");
  const index = source.indexOf("CREATE OR REPLACE FUNCTION public.self_host_themes(");
  const old = "part NOT IN ('','dashboard','widget','pet')";
  if (index < 0 || source.slice(index).split(old).length !== 2) throw Error("Unexpected step 25 RPC");
  return source.slice(index).replace(old, "part NOT IN ('','dashboard','widget','pet','menubar')");
}

// The twelve achievements the official cloud works out. Upstream defines and
// evaluates them in one file, scripts/ops/user-badges.sql; their storage, their
// arithmetic and their reads are taken from it as they are, each between two
// lines of it that stand out, so that nothing here is a second copy to drift
// from it. usage-badges.sql says where each part goes and holds the three
// pieces that are the bundle's own. A line that moved, or is no longer there
// once, is to be looked at: the build stops and says so.
const usageBadgesSource="scripts/ops/user-badges.sql";
function usageBadgesSql(source, own) {
  source??=read(usageBadgesSource);
  const at=(pattern,what)=>{
    const found=[...source.matchAll(new RegExp(pattern.source,"gm"))];
    if(found.length!==1)throw Error(`Badge source changed: ${what} is ${found.length?"there "+found.length+" times":"not there"}; review it`);
    return found[0].index;
  };
  const marks=[
    [/^CREATE TABLE IF NOT EXISTS public\.tokentracker_badge_catalog \(/m,"the catalog table"],
    [/^-- ── 3\. Refresh/m,"the heading of the refresh"],
    [/^  -- Active day := any tokens that UTC day\./m,"the days of usage"],
    [/^  -- Current rank from the newest total-period snapshot window/m,"the rank read from a snapshot"],
    [/^  facts AS \(/m,"the facts"],
    [/^  GET DIAGNOSTICS v_upserted = ROW_COUNT;/m,"the count of what was written"],
    [/^CREATE OR REPLACE FUNCTION public\.user_badges_compact\(p_user_ids uuid\[\]\)/m,"the reads"],
    [/^-- ── 5\. Schedule/m,"the heading of the schedule"],
  ].map(([pattern,what])=>at(pattern,what));
  if(marks.some((mark,index)=>index>0&&mark<=marks[index-1]))throw Error("Badge source changed: its parts are not in the order the bundle takes them; review it");
  const parts={
    storage:source.slice(marks[0],marks[1]),
    days:source.slice(marks[2],marks[3]),
    facts:source.slice(marks[4],marks[5]),
    reads:source.slice(marks[6],marks[7]),
  };
  const template=own??readOwn("usage-badges.sql");
  const placed=[...template.matchAll(/\{\{(storage|days|facts|reads)\}\}/g)].map(match=>match[1]);
  if(placed.length!==4||Object.keys(parts).some(part=>placed.filter(name=>name===part).length!==1))
    throw Error("usage-badges.sql does not name each part of the badge source exactly once");
  return template.replace(/[ \t]*\{\{(storage|days|facts|reads)\}\}\n?/g,(whole,name)=>parts[name].replace(/\s+$/,"")+"\n\n");
}
module.exports={root,read,functionSql,privateFunctions,publicFunctions,handlerFunctions,
  leaderboardHelpersSource,leaderboardHandlersStart,steps,usageBadgesSource,usageBadgesSql};
