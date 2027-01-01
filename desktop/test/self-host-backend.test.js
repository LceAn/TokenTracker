const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {platform,fixture}=require("./helpers/self-host-fixture.cjs");
const {install,buildSql,buildMigrationSql}=require("../../server/self-host/install.cjs");
const {steps}=require("../../server/self-host/manifest.cjs");
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const {buildFunctions}=require("../../server/self-host/build-functions.cjs");
let instance;
test.before(async()=>{instance=await fixture();});
test.after(async()=>{await instance?.close();});
const query=async(name,args)=>(await instance.db.query(`SELECT ${name}(${args.map((_,i)=>"$"+(i+1)).join(",")}) AS r`,args)).rows[0].r;
const issue=async(owner,name)=>{
  const result=await instance.request("tokentracker-device-token-issue",{device_name:name,platform:"test",machine_id:randomUUID()},owner);
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
const row=tokens=>({hour_start:"2026-10-01T12:00:00Z",source:"codex",model:"gpt-6",input_tokens:tokens,
  output_tokens:0,cached_input_tokens:0,cache_creation_input_tokens:0,reasoning_output_tokens:0,total_tokens:tokens,
  billable_total_tokens:tokens,total_cost_usd:0,conversation_count:1});
const upload=async(token,rows)=>instance.request("tokentracker-ingest",{buckets:rows},token);

test("clean self-host installation is repeatable and preserves real usage and identities",async()=>{
  assert.equal((await instance.db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,steps().length);
  const owner=await instance.user();const device=await issue(owner,"Preserved host");
  assert.equal((await upload(device.token,[row(100)])).response.status,200);
  await install(instance.db);
  assert.equal((await instance.db.query("SELECT sum(total_tokens)::int n FROM tokentracker_hourly WHERE user_id=$1",[owner])).rows[0].n,100);
  assert.equal((await instance.db.query("SELECT id FROM tokentracker_devices WHERE user_id=$1",[owner])).rows[0].id,device.device_id);
});

test("the billing account read works on a fresh install, so the dashboard can show the free membership",async()=>{
  // The dashboard's Cloud card opens with this call. It lists a user's orders
  // with columns upstream added after the waffo migrations; an installer that
  // does not carry them made every account read fail with a 503, and the card
  // showed an error instead of the self-hosted membership.
  const owner=await instance.user();
  const account=await instance.request("tokentracker-billing?action=account",undefined,owner);
  assert.equal(account.response.status,200,account.data.error);
  assert.equal(account.data.membership.status,"self_hosted");
  assert.deepEqual(account.data.pending_orders,[]);assert.deepEqual(account.data.payments,[]);
  const catalog=await instance.request("tokentracker-billing?action=catalog",undefined,owner);
  assert.equal(catalog.response.status,200,catalog.data.error);
  assert.equal(catalog.data.policy.hosting_mode,"self_hosted");assert.deepEqual(catalog.data.prices,[]);
});

test("self-hosted access is explicitly free without paid orders, trials, device quotas, or hosted history windows",async()=>{
  const owner=await instance.user();
  const state=await query("cloud_membership",[owner,"live"]);
  assert.equal(state.status,"self_hosted");assert.equal(state.phase,"active");
  assert.equal(state.can_upload_cloud,true);assert.equal(state.can_read_cloud,true);
  assert.equal(state.machine_limit,null);assert.equal(state.hourly_history_days,null);assert.equal(state.trial_available,false);
  assert.equal((await query("cloud_account_access",[owner,"live","hourly"])).available_from,null);
  for(let i=0;i<7;i++)assert.equal((await issue(owner,"Free host "+i)).membership.status,"self_hosted");
  assert.equal((await query("cloud_list_machines",[owner,"live",null])).machine_count,7);
  await assert.rejects(query("cloud_create_order",[owner,"live","waffo","cloud_usd_monthly",randomUUID()]),/free.*paid order/);
  await assert.rejects(query("cloud_start_trial",[owner,"live"]),/free.*trial/);
  await assert.rejects(query("cloud_membership",[randomUUID(),"live"]),/account does not exist/);
  assert.equal((await instance.db.query("SELECT count(*)::int n FROM tokentracker_cloud_payments")).rows[0].n,0);
});

test("two signed-in devices upload through actual SDK HTTP and private account reads remain isolated",async()=>{
  const owner=await instance.user();const stranger=await instance.user();
  const first=await issue(owner,"Laptop");const second=await issue(owner,"Workstation");
  for(const [device,tokens]of [[first,120],[second,80]]) {
    const result=await upload(device.token,[row(tokens)]);assert.equal(result.response.status,200,result.data.error);
    assert.equal(result.data.upload_scope,"cloud");assert.equal(result.data.membership.status,"self_hosted");
  }
  assert.equal((await upload(first.token,[row(120)])).response.status,200);
  const summary=await instance.request("tokentracker-account-summary?from=2026-10-01&to=2026-10-01&tz=UTC",undefined,owner);
  assert.equal(summary.response.status,200,summary.data.error);
  assert.equal(summary.data.totals.total_tokens,200);
  const foreign=await instance.request("tokentracker-account-summary?from=2026-10-01&to=2026-10-01&tz=UTC&user_id="+owner,undefined,stranger);
  assert.equal(foreign.response.status,200);assert.equal(foreign.data.totals.total_tokens,0);
  const devices=await instance.request("tokentracker-account-devices?from=2026-10-01&to=2026-10-01",undefined,stranger);
  assert.equal(devices.response.status,200);assert.deepEqual(devices.data.devices,[]);
});

test("self-host account model breakdown survives the worker text response transport with gzip accepted",async()=>{
  const owner=await instance.user();const device=await issue(owner,"Text transport");
  const rows=Array.from({length:80},(_,i)=>({...row(100+i),model:"unpriced-model-"+i}));
  assert.equal((await upload(device.token,rows)).response.status,200);
  const response=await fetch(instance.base+"/functions/tokentracker-account-model-breakdown?from=2026-10-01&to=2026-10-01&tz=UTC",{
    headers:{Authorization:"Bearer "+instance.token(owner),"Accept-Encoding":"gzip"},
  });
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Content-Encoding"),null);
  const body=await response.text();
  assert.ok(Buffer.byteLength(body)>=1024);
  assert.equal(JSON.parse(body).sources[0].models.length,80);
});

test("self-host installation cascades registered account deletion through machine aliases",async()=>{
  const owner=await instance.user();await issue(owner,"Deleted account");
  await instance.db.query("DELETE FROM auth.users WHERE id=$1",[owner]);
  for(const table of ["tokentracker_cloud_machines","tokentracker_cloud_machine_aliases"])
    assert.equal((await instance.db.query(`SELECT count(*)::int n FROM ${table} WHERE user_id=$1`,[owner])).rows[0].n,0);
  await install(instance.db);
});

test("free self-host policy does not bypass signatures, expiry, token revocation, or account RLS",async()=>{
  const owner=await instance.user();const device=await issue(owner,"Auth boundary");
  const forged=instance.token(owner).slice(0,-3)+"xxx";
  assert.equal((await instance.request("tokentracker-account-summary?from=2026-10-01&to=2026-10-01",undefined,forged)).response.status,401);
  assert.equal((await instance.request("tokentracker-account-summary?from=2026-10-01&to=2026-10-01",undefined,instance.token(owner,"authenticated",1))).response.status,401);
  assert.equal((await upload("unknown-token",[row(100)])).response.status,401);
  const removed=await instance.request("tokentracker-billing?action=remove-device",{machine_id:device.machine_id},owner);
  assert.equal(removed.response.status,200);
  assert.equal((await upload(device.token,[row(100)])).response.status,401);
  const permissions=(await instance.db.query(`SELECT
    has_table_privilege('anon','tokentracker_hourly','SELECT') AS anon_read,
    has_table_privilege('authenticated','tokentracker_hourly','SELECT') AS user_read,
    has_function_privilege('authenticated','cloud_ingest_usage(text,text,jsonb,jsonb,text)','EXECUTE') AS direct_upload,
    has_function_privilege('authenticated','account_summary_wire(uuid,uuid,timestamptz,timestamptz,text,integer,text,text)','EXECUTE') AS direct_private_read`)).rows[0];
  assert.deepEqual(permissions,{anon_read:false,user_read:false,direct_upload:false,direct_private_read:false});
  // Let the denied statement reject the callback so PGlite rolls back, rather
  // than swallowing it and attempting to COMMIT an already-aborted transaction.
  await assert.rejects(instance.db.transaction(async tx=>{
    await tx.exec("SET LOCAL ROLE authenticated");
    await tx.query("SELECT * FROM tokentracker_hourly");
  }), /permission denied/);
  // SET LOCAL ROLE must be gone after rollback; privileged fixture access works.
  await instance.db.query("SELECT count(*) FROM tokentracker_hourly");
});

test("self-host device authorization points to its own dashboard and the device flow uses that instance",async()=>{
  const owner=await instance.user();
  const code=await instance.request("tokentracker-device-flow-authorize",{client_info:"Self-host CLI",machine_id:randomUUID()});
  assert.equal(code.response.status,200);assert.equal(code.data.verification_uri,"https://private.example.test/device");
  assert.equal(new URL(code.data.verification_uri_complete).origin,"https://private.example.test");
  const pending=await instance.request("tokentracker-device-flow-poll",{device_code:code.data.device_code});
  assert.equal(pending.response.status,200);assert.equal(pending.data.status,"pending");
  const granted=await instance.request("tokentracker-device-flow-grant",{user_code:code.data.user_code},owner);
  assert.equal(granted.response.status,200,granted.data.error);
  const polled=await instance.request("tokentracker-device-flow-poll",{device_code:code.data.device_code});
  assert.equal(polled.response.status,200,polled.data.error);assert.equal(polled.data.status,"approved");
  assert.equal((await upload(polled.data.device_token,[row(50)])).response.status,200);
});

test("private aggregation sees whole-row corrections, timezone buckets, and DeepSeek weekend tiers",async()=>{
  const owner=await instance.user();const device=await issue(owner,"Correctable host");
  await upload(device.token,[row(100)]);
  const args=[owner,null,"2026-10-01T00:00:00Z","2026-10-02T00:00:00Z","hour","Asia/Shanghai",null];
  assert.equal((await query("account_usage_grouped_cached",args))[0].total_tokens,100);
  await upload(device.token,[row(60)]);
  const corrected=await query("account_usage_grouped_cached",args);
  assert.equal(corrected[0].total_tokens,60);assert.equal(corrected[0].bucket,"2026-10-01T20:00:00");
  const weekend=[["deepseek-v4-pro",70],["deepseek-v4.1-flash",71],["deepseek-flash",72]]
    .map(([model,tokens])=>({...row(tokens),model,hour_start:"2026-10-03T02:00:00Z"}));
  await upload(device.token,weekend);
  const tiers=await query("account_usage_grouped_cached",[owner,null,"2026-10-03T00:00:00Z","2026-10-04T00:00:00Z","day","UTC",null]);
  assert.deepEqual(Object.fromEntries(tiers.map(t=>[t.model,t.pricing_tier])),
    {"deepseek-v4-pro":"off_peak","deepseek-v4.1-flash":"off_peak","deepseek-flash":"off_peak"});
  assert.deepEqual(Object.fromEntries(tiers.map(t=>[t.model,t.total_tokens])),
    {"deepseek-v4-pro":70,"deepseek-v4.1-flash":71,"deepseek-flash":72});
});

test("installer refuses incomplete platform roles, existing unregistered applications, checksum drift, and missing functions",async()=>{
  const unsupported=await platform();
  try {
    await unsupported.exec("REVOKE SELECT(id) ON auth.users FROM project_admin");
    await assert.rejects(install(unsupported),/server role must be able to verify/);
    assert.equal((await unsupported.query("SELECT to_regclass('tokentracker_self_host_installations') AS name")).rows[0].name,null);
  } finally {await unsupported.close();}
  const fresh=await platform();
  try {
    await fresh.exec("CREATE TABLE tokentracker_devices(id uuid)");
    await assert.rejects(install(fresh),/existing unregistered/);
    assert.equal((await fresh.query("SELECT to_regclass('tokentracker_self_host_installations') AS name")).rows[0].name,null);
  } finally {await fresh.close();}
  const before=await instance.db.query("SELECT checksum FROM tokentracker_self_host_installations WHERE step='01-private-baseline'");
  await instance.db.query("UPDATE tokentracker_self_host_installations SET checksum='changed' WHERE step='01-private-baseline'");
  await assert.rejects(install(instance.db),/Installed step has changed/);
  await instance.db.query("UPDATE tokentracker_self_host_installations SET checksum=$1 WHERE step='01-private-baseline'",[before.rows[0].checksum]);
  const isolated=await platform();
  try {
    await install(isolated);await isolated.exec("DROP FUNCTION cloud_account_access(uuid,text,text)");
    await assert.rejects(install(isolated),/Installed function is missing/);
  } finally {await isolated.close();}
});

test("installation and function manifests exclude production data repairs and merchant secrets",async()=>{
  assert.equal(instance.manifest.functions.length,24);
  assert.ok(instance.manifest.functions.some(f=>f.slug==="tokentracker-device-flow-authorize"));
  // The official cloud binding is private: it speaks only to a signed-in user.
  assert.ok(instance.manifest.functions.some(f=>f.slug==="tokentracker-official-link"&&!f.public));
  // So are the badges a device reports and reads back for its account, and
  // the folding of one device record into another.
  assert.ok(instance.manifest.functions.some(f=>f.slug==="tokentracker-device-badges"&&!f.public));
  assert.ok(instance.manifest.functions.some(f=>f.slug==="tokentracker-device-merge"&&!f.public));
  // Payment webhooks are the official cloud's. The board and the switch behind it are the instance's own, and the browser reaches them itself.
  assert.ok(!instance.manifest.functions.some(f=>/webhook/.test(f.slug)));
  assert.deepEqual(instance.manifest.functions.filter(f=>/public-visibility|leaderboard/.test(f.slug)).map(f=>f.slug).sort(),
    ["tokentracker-leaderboard","tokentracker-leaderboard-profile","tokentracker-public-visibility"]);
  assert.ok(instance.manifest.functions.filter(f=>/public-visibility|leaderboard/.test(f.slug)).every(f=>f.public));
  // The two images, a README badge and a profile card, are asked for by an <img>, which sends no key: public too.
  assert.deepEqual(instance.manifest.functions.filter(f=>/-svg$/.test(f.slug)).map(f=>[f.slug,f.public]),
    [["tokentracker-badge-svg",true],["tokentracker-embed-svg",true]]);
  assert.ok(!instance.manifest.serverSecrets.some(name=>/WAFFO|PADDLE|ALIPAY|WECHAT/.test(name)));
  assert.ok(!buildSql().includes("ban-confirmed-leaderboard-manipulation"));
});

test("the policy migration keeps hosted charging semantics and leaves installed usage readers intact",async()=>{
  const db=await platform();
  try {
    const allSteps=steps();
    const policy=allSteps.find(step=>step.id==="10-self-hosted-policy");
    assert.ok(policy);
    assert.deepEqual(allSteps.slice(-5).map(step=>step.id),["23-self-host-themes","23-gemini-flash-time-pricing","24-hy4-discount-time-pricing","25-self-host-community","26-self-host-menubar"]);
    const provenanceIndex=allSteps.findIndex(step=>step.id==="14-usage-cost-provenance");
    assert.ok(provenanceIndex>=0);
    // Deliberately hold back the policy so both the provenance migration and
    // reapplying community policy can be checked against installed readers.
    for(const step of allSteps.slice(0,provenanceIndex))if(step!==policy)await db.exec(step.sql);
    const definition=async()=>(await db.query("SELECT pg_get_functiondef('account_usage_grouped(uuid,uuid[],timestamptz,timestamptz,text,text,integer)'::regprocedure) AS body")).rows[0].body;
    const before=await definition();
    await db.exec(allSteps[provenanceIndex].sql);
    const after=await definition();
    assert.equal(after,before);
    for(const step of allSteps.slice(provenanceIndex+1))await db.exec(step.sql);
    const scheduled=await definition();
    assert.ok(scheduled.includes("public.leaderboard_pricing_tier(model,hour_start) AS pricing_tier,"));
    await db.exec(policy.sql);
    assert.equal(await definition(),scheduled);
    const {rows:[tiers]}=await db.query(`SELECT
      leaderboard_pricing_tier('gemini-3.6-flash','2026-12-31T23:59:59Z') AS previous,
      leaderboard_pricing_tier('gemini-3.6-flash','2027-01-01T00:00:00Z') AS current_rate`);
    assert.deepEqual(tiers,{previous:"peak",current_rate:"gemini_2027"});
    await db.exec("UPDATE tokentracker_cloud_policy SET phase='active',launch_at=clock_timestamp() WHERE environment='live'");
    const owner=randomUUID();await db.query("INSERT INTO auth.users(id) VALUES($1)",[owner]);
    const free=(await db.query("SELECT cloud_membership($1,'live') AS r",[owner])).rows[0].r;
    assert.equal(free.status,"free");assert.equal(free.machine_limit,1);assert.equal(free.can_upload_cloud,false);assert.equal(free.can_read_cloud,false);
    const trial=(await db.query("SELECT cloud_start_trial($1,'live') AS r",[owner])).rows[0].r;
    assert.equal(trial.status,"trial");assert.equal(trial.machine_limit,5);
    const read=(await db.query("SELECT cloud_account_access($1,'live','hourly') AS r",[owner])).rows[0].r;
    assert.ok(read.available_from);
    assert.ok((await db.query("SELECT cloud_create_order($1,'live','waffo','cloud_usd_monthly',$2) AS r",[owner,randomUUID()])).rows[0].r.id);
  } finally {await db.close();}
});

test("the generated standalone SQL installs atomically and can be executed twice without nested transactions",async()=>{
  const db=await platform();
  try {
    const sql=buildSql();assert.ok(sql.startsWith("BEGIN;\nSELECT pg_advisory_xact_lock("));assert.ok(sql.endsWith("COMMIT;"));
    assert.ok(!buildSql({transactional:false}).startsWith("BEGIN;"));
    await db.exec(sql);await db.exec(sql);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,steps().length);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_cloud_policy WHERE hosting_mode='self_hosted'")).rows[0].n,2);
  } finally {await db.close();}
  const broken=await platform();
  try {
    const sql=buildSql().replace("CREATE TABLE public.tokentracker_devices (","SELECT * FROM intentionally_missing_self_host_table; CREATE TABLE public.tokentracker_devices (");
    await assert.rejects(broken.exec(sql),/intentionally_missing_self_host_table/);
    await broken.exec("ROLLBACK");
    assert.equal((await broken.query("SELECT to_regclass('tokentracker_self_host_installations') AS name")).rows[0].name,null);
    assert.equal((await broken.query("SELECT to_regclass('tokentracker_devices') AS name")).rows[0].name,null);
  } finally {await broken.close();}
});

test("platform migration output keeps the installation lock and uses its caller's atomic transaction",async()=>{
  const sql=buildMigrationSql();
  assert.ok(sql.startsWith("SELECT pg_advisory_xact_lock("));
  assert.ok(!sql.startsWith("BEGIN;"));assert.ok(!sql.endsWith("COMMIT;"));
  const db=await platform();
  try {
    await db.transaction(tx=>tx.exec(sql));await db.transaction(tx=>tx.exec(sql));
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,steps().length);
  } finally {await db.close();}
  const broken=await platform();
  try {
    await assert.rejects(broken.transaction(tx=>tx.exec(sql+"\nSELECT * FROM intentionally_missing_migration_table")),/intentionally_missing_migration_table/);
    assert.equal((await broken.query("SELECT to_regclass('tokentracker_self_host_installations') AS name")).rows[0].name,null);
  } finally {await broken.close();}
});

test("the CommonJS self-host wrapper uses reserved internal routing and leaves the caller environment intact",async()=>{
  const owner=await instance.user();const environment=globalThis.Deno;
  const previousUrl=instance.env.INSFORGE_BASE_URL;const previousKey=instance.env.INSFORGE_SERVICE_ROLE_KEY;
  instance.env.INSFORGE_INTERNAL_URL=previousUrl;instance.env.API_KEY=previousKey;
  instance.env.INSFORGE_BASE_URL="https://unreachable-public-self-host.example";
  delete instance.env.INSFORGE_SERVICE_ROLE_KEY;
  try {
    const device=await issue(owner,"Reserved runtime routing");
    assert.equal((await upload(device.token,[row(77)])).response.status,200);
    assert.equal(globalThis.Deno,environment);
  } finally {
    instance.env.INSFORGE_BASE_URL=previousUrl;instance.env.INSFORGE_SERVICE_ROLE_KEY=previousKey;
    delete instance.env.INSFORGE_INTERNAL_URL;delete instance.env.API_KEY;
  }
});

test("self-host billing preserves the installed payment dependency locks and the official CommonJS export",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-runtime-contract-"));
  try {
    await buildFunctions(directory);
    const code=await fs.readFile(path.join(directory,"tokentracker-billing.js"),"utf8");
    assert.ok(code.startsWith("module.exports = async function(req)"));
    assert.ok(!code.includes('await import("npm:alipay-sdk@'));
    assert.ok(!code.includes('await import("npm:urllib@'));
    const lock=JSON.parse(await fs.readFile(path.join(__dirname,"../package-lock.json"),"utf8"));
    const undici=lock.packages["node_modules/urllib/node_modules/undici"].version;
    assert.ok(code.includes('await import("npm:undici@'+undici+'")'));
    assert.ok(code.includes("File: mod.File || globalThis.File"));
    assert.ok(code.includes('const Buffer = __selfHostModules["node:buffer"].Buffer'));
    await buildFunctions(directory);
    assert.equal(await fs.readFile(path.join(directory,"tokentracker-billing.js"),"utf8"),code);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});

// The official cloud, standing in for the one at api.tokentracker.cc: a
// token it would accept, shaped as the access tokens it issues (HS256, with
// an expiry). Only the official cloud can check the signature, which is the
// point of the function asking it.
const officialToken=(subject,expired=false)=>{
  const part=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({alg:"HS256",typ:"JWT"})}.${part({sub:subject,exp:Math.floor(Date.now()/1000)+(expired?-60:900)})}.`+
    Buffer.from("signed by the official cloud").toString("base64url");
};

test("an account binds, reads back and drops its official cloud account, and touches nobody else's",async()=>{
  const ada=await instance.user();const grace=await instance.user();
  const adaToken=officialToken("official-ada");const graceToken=officialToken("official-grace");const unknown=officialToken("official-nobody");
  const users=new Map([
    [adaToken,{id:"official-ada",email:"ada@official.example",profile:{name:"Ada Lovelace"}}],
    [graceToken,{id:"official-grace",email:"grace@official.example",profile:{}}],
  ]);
  let mode="ok";const asked=[];
  const fixtureFetch=globalThis.fetch;
  globalThis.fetch=async(input,init)=>{
    const url=new URL(typeof input==="string"?input:input.url||input.href);
    if(url.origin!=="https://api.tokentracker.cc")return fixtureFetch(input,init);
    const authorization=String(init?.headers?.Authorization||"");
    asked.push({path:url.pathname,authorization});
    if(mode==="down")throw new Error("connect ENETUNREACH");
    const user=users.get(authorization.replace(/^Bearer\s+/i,""));
    const status=user?(mode==="busy"?429:200):401;
    return new Response(JSON.stringify(user?{user}:{error:"AUTH_UNAUTHORIZED",message:"Unauthorized"}),{status,headers:{"Content-Type":"application/json"}});
  };
  const link="tokentracker-official-link";
  const TABLE="tokentracker_official_account_links";
  // [status, the error code when there is one, otherwise the whole answer]
  const call=(user,token)=>instance.request(link,{token},user).then(result=>[result.response.status,result.data.error??result.data]);
  const read=user=>instance.request(link,undefined,user).then(result=>result.data);
  const drop=user=>fetch(`${instance.base}/functions/${link}`,{method:"DELETE",headers:{...(user?{Authorization:"Bearer "+instance.token(user)}:{})}})
    .then(async response=>[response.status,await response.json()]);
  const stored=user=>instance.db.query(`SELECT * FROM ${TABLE} WHERE user_id=$1`,[user]).then(result=>result.rows[0]);
  const holders=()=>instance.db.query("SELECT user_id FROM tokentracker_official_account_links WHERE official_user_id='official-ada'").then(result=>result.rows.length);
  const unbound={linked:false,official:null};
  try {
    // Only a signed-in user gets an answer, whichever way they come.
    assert.equal((await instance.request(link)).response.status,401);
    assert.equal((await instance.request(link,{token:adaToken})).response.status,401);
    assert.equal((await instance.request(link,undefined,"not-a-token")).response.status,401);
    assert.equal((await drop())[0],401);
    assert.equal(asked.length,0);

    // Nothing is bound, and nobody is asked about it.
    assert.deepEqual(await read(ada),unbound);assert.deepEqual(await read(grace),unbound);
    assert.equal(await stored(ada),undefined);assert.equal(asked.length,0);

    // A token that is not a JWT, or has expired, is turned away unasked and
    // costs no attempt.
    for(const token of ["not-a-jwt",officialToken("official-ada",true)])
      assert.deepEqual(await call(ada,token),[400,"invalid_token"]);
    assert.equal(asked.length,0);assert.equal(await stored(ada),undefined);

    // The official cloud has the last word on a token.
    assert.deepEqual(await call(ada,unknown),[401,"official_token_rejected"]);
    assert.deepEqual(asked.at(-1),{path:"/api/auth/sessions/current",authorization:"Bearer "+unknown});
    // The ask was counted, and bound nothing.
    assert.equal((await stored(ada)).official_user_id,null);assert.equal((await stored(ada)).attempt_count,1);

    // A good token binds, and only the account's identity is kept.
    const bound=await instance.request(link,{token:adaToken},ada);
    assert.equal(bound.response.status,200,bound.data.error);
    const adaLink={id:"official-ada",email:"ada@official.example",display_name:"Ada Lovelace",linked_at:bound.data.official.linked_at};
    assert.deepEqual(bound.data,{linked:true,official:adaLink});
    const row=await stored(ada);
    assert.deepEqual(Object.keys(row).sort(),["attempt_count","attempt_window_started_at","linked_at","official_display_name","official_email","official_user_id","updated_at","user_id"]);
    assert.equal(row.official_user_id,"official-ada");assert.equal(row.official_email,"ada@official.example");
    assert.equal(row.linked_at.toISOString(),adaLink.linked_at);assert.equal(row.attempt_count,2);
    assert.ok(!JSON.stringify(row).includes(adaToken),"the token is used for the one request and not kept");
    assert.deepEqual(await read(ada),bound.data);
    // Another account sees nothing of it.
    assert.deepEqual(await read(grace),unbound);

    // Binding again replaces the binding, and dates it from then.
    await new Promise(resolve=>setTimeout(resolve,5));
    const rebound=await instance.request(link,{token:graceToken},ada);
    assert.equal(rebound.response.status,200,rebound.data.error);
    assert.deepEqual(rebound.data.official,{id:"official-grace",email:"grace@official.example",display_name:"",linked_at:rebound.data.official.linked_at});
    assert.ok(Date.parse(rebound.data.official.linked_at)>Date.parse(adaLink.linked_at));
    assert.equal((await stored(ada)).official_user_id,"official-grace");
    // An official account belongs to one account here.
    assert.deepEqual(await call(grace,graceToken),[409,"official_account_taken"]);
    assert.equal((await stored(grace)).official_user_id,null);

    // Unbinding is the owner's alone, and clears rather than deletes: the
    // row still counts the account's attempts.
    assert.deepEqual(await drop(grace),[200,unbound]);
    assert.equal((await stored(ada)).official_user_id,"official-grace");
    assert.deepEqual(await drop(ada),[200,unbound]);
    const cleared=await stored(ada);
    assert.equal(cleared.official_user_id,null);assert.equal(cleared.linked_at,null);assert.equal(cleared.official_email,null);
    assert.equal(cleared.attempt_count,3);
    assert.deepEqual(await read(ada),unbound);

    // Two accounts binding the same official account at once: neither finds
    // it taken beforehand, the unique index decides, and the other is told.
    const race=await Promise.all([call(ada,adaToken),call(grace,adaToken)]);
    assert.deepEqual(race.map(([status])=>status).sort(),[200,409]);
    assert.equal(await holders(),1);
    assert.deepEqual([await drop(ada),await drop(grace)],[[200,unbound],[200,unbound]]);
    assert.equal(await holders(),0);

    // The official cloud not answering is not reported as a bad token.
    const pat=await instance.user();
    for(const outage of ["down","busy"]) {
      mode=outage;
      assert.deepEqual(await call(pat,adaToken),[502,"official_unreachable"],outage);
      assert.equal((await stored(pat)).official_user_id,null);
    }
    mode="ok";

    // A loop of attempts is cut off before it becomes a stream of requests,
    // and unbinding does not start the count over.
    const loop=await instance.user();const before=asked.length;
    for(let i=0;i<5;i++)assert.deepEqual(await call(loop,unknown),[401,"official_token_rejected"]);
    await drop(loop);
    assert.deepEqual(await call(loop,adaToken),[429,"too_many_attempts"]);
    assert.equal(asked.length,before+5);
    assert.equal((await stored(loop)).official_user_id,null);
    // A closed window starts the count over.
    await instance.db.query(`UPDATE ${TABLE} SET attempt_window_started_at=clock_timestamp()-interval '11 minutes' WHERE user_id=$1`,[loop]);
    const afterWindow=await call(loop,adaToken);
    assert.equal(afterWindow[0],200,JSON.stringify(afterWindow[1]));
    assert.equal(afterWindow[1].official.id,"official-ada");assert.equal((await stored(loop)).attempt_count,1);

    // The table and its counter are reachable only through the server role.
    const privileges=(await instance.db.query(`SELECT
      has_table_privilege('anon','${TABLE}','SELECT') AS anon_read,
      has_table_privilege('authenticated','${TABLE}','SELECT') AS user_read,
      has_function_privilege('authenticated','tokentracker_official_link_attempt(uuid)','EXECUTE') AS user_count,
      has_table_privilege('project_admin','${TABLE}','SELECT,INSERT,UPDATE') AS server_write`)).rows[0];
    assert.deepEqual(privileges,{anon_read:false,user_read:false,user_count:false,server_write:true});
    await assert.rejects(instance.db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE authenticated");
      await tx.query(`SELECT * FROM ${TABLE}`);
    }),/permission denied/);
    await assert.rejects(instance.db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE authenticated");
      await tx.query("SELECT tokentracker_official_link_attempt($1)",[randomUUID()]);
    }),/permission denied/);
  } finally {globalThis.fetch=fixtureFetch;}
});
