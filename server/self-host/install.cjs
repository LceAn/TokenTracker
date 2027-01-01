const fs=require("node:fs/promises");
const path=require("node:path");
const {createHash}=require("node:crypto");
const manifest=require("./manifest.cjs");
const digest=sql=>createHash("sha256").update(sql).digest("hex");
const literal=value=>"'"+value.replaceAll("'","''")+"'";
function installStep(step) {
  const checksum=digest(step.sql);
  return `DO $install$ DECLARE v_checksum text; BEGIN
      SELECT checksum INTO v_checksum FROM public.tokentracker_self_host_installations WHERE step = ${literal(step.id)};
      IF FOUND AND v_checksum <> ${literal(checksum)} THEN RAISE EXCEPTION 'Installed step has changed: %',${literal(step.id)}; END IF;
      IF NOT FOUND THEN
        EXECUTE ${literal(step.sql)};
        INSERT INTO public.tokentracker_self_host_installations(step,checksum) VALUES (${literal(step.id)},${literal(checksum)});
      END IF;
    END $install$;`;
}

// An existing installation can opt into sharing without reapplying cloud policy
// or touching any of the other functions.
function buildThemeUpgradeSql() {
  const steps=manifest.steps();
  const previous=steps.find(s=>s.id==="22-self-host-model-groups");
  const themes=steps.find(s=>s.id==="23-self-host-themes");
  const community=steps.find(s=>s.id==="25-self-host-community");
  const menubar=steps.find(s=>s.id==="26-self-host-menubar");
  return `BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtextextended('tokentracker:self-host-install',0));
DO $check$ BEGIN
  IF NOT EXISTS (SELECT FROM public.tokentracker_self_host_installations
                 WHERE step=${literal(previous.id)} AND checksum=${literal(digest(previous.sql))}) THEN
    RAISE EXCEPTION 'Expected self-host step 22, use the full installer for other baselines';
  END IF;
END $check$;
${installStep(themes)}
${installStep(community)}
${installStep(menubar)}
DO $verify$ DECLARE rpc regprocedure := 'public.self_host_themes(uuid,text,integer,jsonb)'::regprocedure; BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.tokentracker_themes'::regclass)
    OR NOT has_function_privilege('project_admin',rpc,'EXECUTE')
    OR has_function_privilege('anon',rpc,'EXECUTE')
    OR has_function_privilege('authenticated',rpc,'EXECUTE')
    OR has_table_privilege('anon','public.tokentracker_themes','SELECT,INSERT,UPDATE,DELETE')
    OR has_table_privilege('authenticated','public.tokentracker_themes','SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Unexpected theme permissions';
  END IF;
  IF EXISTS (
    SELECT FROM pg_class
    WHERE oid IN ('public.tokentracker_theme_stars'::regclass,'public.tokentracker_theme_reports'::regclass,
                  'public.tokentracker_theme_activity'::regclass)
    AND (NOT relrowsecurity OR has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')
      OR has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE'))
  ) THEN RAISE EXCEPTION 'Unexpected social permissions'; END IF;
END $verify$;
NOTIFY pgrst,'reload schema';
COMMIT;`;
}
function buildSql({transactional=true}={}) {
  const preflight=`DO $preflight$ BEGIN
    IF to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL OR
      NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') OR
      NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') OR
      NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'project_admin' AND rolbypassrls) THEN
      RAISE EXCEPTION 'Install the compatible InsForge auth schema and API roles first';
    END IF;
    IF NOT has_schema_privilege('project_admin','auth','USAGE') OR
      NOT has_column_privilege('project_admin','auth.users','id','SELECT') THEN
      RAISE EXCEPTION 'The InsForge server role must be able to verify auth.users.id';
    END IF;
    IF to_regclass('public.tokentracker_self_host_installations') IS NULL AND
      (to_regclass('public.tokentracker_devices') IS NOT NULL OR to_regclass('public.tokentracker_cloud_policy') IS NOT NULL) THEN
      RAISE EXCEPTION 'This clean installer refuses an existing unregistered TokenTracker database';
    END IF;
  END $preflight$;
  CREATE TABLE IF NOT EXISTS public.tokentracker_self_host_installations(
    step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp());
  ALTER TABLE public.tokentracker_self_host_installations ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public.tokentracker_self_host_installations FROM PUBLIC,anon,authenticated;
  GRANT ALL ON public.tokentracker_self_host_installations TO project_admin;`;
  const steps=manifest.steps().map(installStep);
  const verify=`DO $verify$ DECLARE v_name text; BEGIN
    FOREACH v_name IN ARRAY ARRAY['tokentracker_devices','tokentracker_device_codes','tokentracker_device_tokens',
      'tokentracker_hourly','tokentracker_device_machine','tokentracker_account_session_states','tokentracker_cloud_machines',
      'tokentracker_official_account_links','tokentracker_user_settings','tokentracker_public_views','tokentracker_user_profiles',
      'tokentracker_user_device_badges','tokentracker_device_merges',
      'tokentracker_badge_catalog','tokentracker_user_badges','tokentracker_badge_state'] LOOP
      IF to_regclass('public.'||v_name) IS NULL THEN RAISE EXCEPTION 'Installed table is missing: %',v_name; END IF;
    END LOOP;
    FOREACH v_name IN ARRAY ARRAY['cloud_membership(uuid,text)','cloud_account_access(uuid,text,text)',
      'cloud_ingest_usage(text,text,jsonb,jsonb,text)','cloud_issue_device_token(uuid,text,text,text,text,text[],uuid,text,boolean,text)',
      'account_summary_wire(uuid,uuid,timestamptz,timestamptz,text,integer,text,text)',
      'account_daily_wire(uuid,uuid,timestamptz,timestamptz,text,integer,text,text)',
      'account_heatmap_wire(uuid,uuid,timestamptz,timestamptz,text,integer,text,text)',
      'account_model_breakdown_wire(uuid,uuid,timestamptz,timestamptz,text,integer,text,text)',
      'tokentracker_official_link_attempt(uuid)','self_host_leaderboard_rows(timestamptz,timestamptz)',
      'self_host_leaderboard_users(uuid[])','tokentracker_device_badges_merge(uuid,jsonb)',
      'tokentracker_merge_unreported_tokens(jsonb,bigint,bigint,bigint,bigint,bigint)',
      'cloud_merge_device_usage(uuid,text,uuid,uuid,boolean)',
      'self_host_usage_deduped(timestamptz,timestamptz)','self_host_badges_refresh(integer)',
      'user_badges_assign_serials()','user_badges_compact(uuid[])','user_badges_full(uuid,boolean)',
      'self_host_badge_profile(uuid)','self_host_badge_profile_save(uuid,text,text[])',
      'self_host_badges_refresh_ungated(integer)','self_host_badge_gate()'] LOOP
      IF to_regprocedure('public.'||v_name) IS NULL THEN RAISE EXCEPTION 'Installed function is missing: %',v_name; END IF;
      IF has_function_privilege('anon','public.'||v_name,'EXECUTE') OR
        has_function_privilege('authenticated','public.'||v_name,'EXECUTE') THEN
        RAISE EXCEPTION 'Private function is exposed to a client role: %',v_name;
      END IF;
    END LOOP;
  END $verify$;`;
  const sql=[preflight,...steps,verify,`UPDATE public.tokentracker_cloud_policy SET hosting_mode = 'self_hosted',phase = 'active',launch_at = coalesce(launch_at,clock_timestamp());\nNOTIFY pgrst,'reload schema';`].join("\n\n");
  return transactional
    ? "BEGIN;\nSELECT pg_advisory_xact_lock(hashtextextended('tokentracker:self-host-install',0));\n"+sql+"\nCOMMIT;"
    : sql;
}
async function install(db) {
  return db.transaction(async tx=>{
    await tx.exec("SELECT pg_advisory_xact_lock(hashtextextended('tokentracker:self-host-install',0))");
    await tx.exec(buildSql({transactional:false}));
  });
}
function buildMigrationSql() {
  return "SELECT pg_advisory_xact_lock(hashtextextended('tokentracker:self-host-install',0));\n"+buildSql({transactional:false});
}
async function main() {
  const args=process.argv.slice(2);
  const migration=args[0]==="--migration";
  const flagged=migration||args[0]==="--sql";
  const output=args[flagged?1:0];
  if(!output||args.length!==(flagged?2:1)||output.startsWith("--"))throw Error("Usage: node server/self-host/install.cjs [--sql|--migration] /absolute/path/to/install.sql");
  const target=path.resolve(output);
  await fs.writeFile(target,(migration?buildMigrationSql():buildSql())+"\n",{mode:0o600});
  console.log(`Wrote self-host ${migration?"platform migration":"standalone transaction"} SQL to ${target}`);
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={buildSql,buildMigrationSql,buildThemeUpgradeSql,install};
