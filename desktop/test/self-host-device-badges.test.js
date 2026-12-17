const test=require("node:test");
const assert=require("node:assert/strict");
const {createHash,randomUUID}=require("node:crypto");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {platform,fixture}=require("./helpers/self-host-fixture.cjs");
const {install}=require("../../server/self-host/install.cjs");
const {buildFunctions}=require("../../server/self-host/build-functions.cjs");
const manifest=require("../../server/self-host/manifest.cjs");
let instance;
test.before(async()=>{instance=await fixture();});
test.after(async()=>{await instance?.close();});

const BADGES="tokentracker-device-badges",TABLE="tokentracker_user_device_badges",MERGE="tokentracker_device_badges_merge";
const IDS=["project_hopper","project_devotion","model_devotion","night_owl"];
const NO_STORE="no-store, no-cache, must-revalidate, max-age=0";
// A badge as a device reports it: the badge, its tier, its metric, and the
// hour each tier was first reached, null where it was not.
const badge=(id,tier,metric_value,achieved={})=>({id,tier,metric_value,achieved:{bronze:null,silver:null,gold:null,diamond:null,...achieved}});
const post=(achievements,caller)=>instance.request(BADGES,{achievements},caller);
const read=caller=>instance.request(BADGES,undefined,caller);
const call=(init={},caller)=>fetch(instance.base+"/functions/"+BADGES,{...init,
  headers:{...(caller?{Authorization:"Bearer "+instance.token(caller)}:{}),"Content-Type":"application/json",...init.headers}})
  .then(async response=>({response,data:await response.text().then(text=>text?JSON.parse(text):null)}));
const stored=(user,name)=>instance.db.query(`SELECT tier,metric_value,achieved,updated_at FROM ${TABLE} WHERE user_id=$1 AND badge_id=$2`,[user,name]).then(result=>result.rows[0]);
const rowsOf=user=>instance.db.query(`SELECT badge_id FROM ${TABLE} WHERE user_id=$1 ORDER BY badge_id`,[user]).then(result=>result.rows.map(row=>row.badge_id));
const ofBadge=(answer,id)=>answer.data.achievements.find(entry=>entry.id===id);
// A report that is not allowed is refused whole, with a short reason.
const refused=async(achievements,pattern,caller)=>{const result=await post(achievements,caller);assert.deepEqual([result.response.status,Object.keys(result.data)],[400,["error"]],JSON.stringify(result.data));assert.match(result.data.error,pattern);};

test("only a signed-in user gets an answer, and nobody else's",async()=>{
  const ada=await instance.user();const grace=await instance.user();
  const unauthorized=async result=>assert.deepEqual([result.response.status,result.data],[401,{error:"Unauthorized"}]);
  // No token, on a read and on a report alike.
  await unauthorized(await read());
  await unauthorized(await call({method:"POST",body:JSON.stringify({achievements:[badge("night_owl",4,150)]})}));
  // A token that is not one, one that was tampered with, one that ran out,
  // and one signed for a user that is not an account id.
  await unauthorized(await read("not-a-token"));
  await unauthorized(await read(ada.slice(0,-3)+"xxx"));
  await unauthorized(await read(instance.token(ada,"authenticated",1)));
  await unauthorized(await post([badge("night_owl",4,150)],instance.token("not-an-account-id")));
  // It answers a read and a report, and a preflight; nothing else.
  const put=await call({method:"PUT",body:"{}"},ada);
  assert.deepEqual([put.response.status,put.data],[405,{error:"Method not allowed"}]);
  assert.equal((await call({method:"DELETE"},ada)).response.status,405);
  const options=await call({method:"OPTIONS"},ada);
  assert.deepEqual([options.response.status,options.response.headers.get("access-control-allow-methods")],[204,"GET, POST, OPTIONS"]);
  // Nothing of that reached the table.
  assert.deepEqual(await rowsOf(ada),[]);assert.deepEqual(await rowsOf(grace),[]);
});

test("a device's report is answered with its account's badges, a badge not earned included",async()=>{
  const owner=await instance.user();const stranger=await instance.user();
  // Nothing has been reported: an answer with no badges, not an error.
  const empty=await read(owner);
  assert.equal(empty.response.status,200,empty.data.error);
  assert.deepEqual(empty.data,{achievements:[]});
  assert.equal(empty.response.headers.get("cache-control"),NO_STORE);
  const first=await post([badge("project_hopper",1,4,{bronze:"2026-11-01T10:00:00Z"}),
    badge("project_devotion",0,2500000),badge("model_devotion",0,900000),badge("night_owl",2,25,{bronze:"2026-11-01T08:00:00+08:00",silver:"2026-11-03T01:00:00Z"})],owner);
  assert.equal(first.response.status,200,first.data.error);
  assert.deepEqual(Object.keys(first.data),["achievements"]);
  // Every badge is there, in one order, with only what is kept: no device,
  // no project, no model, no serial number, and no clock of the server's but
  // the one that says when the row last changed.
  assert.deepEqual(first.data.achievements.map(entry=>[entry.id,Object.keys(entry).sort()]),
    IDS.map(id=>[id,["achieved","id","metric_value","tier","updated_at"]]));
  assert.deepEqual(first.data.achievements.map(entry=>[entry.id,entry.tier,entry.metric_value]),
    [["project_hopper",1,4],["project_devotion",0,2500000],["model_devotion",0,900000],["night_owl",2,25]]);
  // An hour is kept in one written form whatever form it came in.
  assert.deepEqual(first.data.achievements[3].achieved,{bronze:"2026-11-01T00:00:00.000Z",silver:"2026-11-03T01:00:00.000Z",gold:null,diamond:null});
  assert.deepEqual(Object.keys(first.data.achievements[0].achieved),["bronze","silver","gold","diamond"]);
  for(const entry of first.data.achievements)assert.ok(Number.isFinite(Date.parse(entry.updated_at)));
  assert.equal(first.response.headers.get("cache-control"),NO_STORE);
  // A read answers the same, and only for the account that reported.
  assert.deepEqual((await read(owner)).data,first.data);
  assert.deepEqual((await read(stranger)).data,{achievements:[]});
  assert.deepEqual(await rowsOf(stranger),[]);
});

test("the account's badges only move forward: the higher tier, the higher metric, the earlier hour, nothing cleared",async()=>{
  const owner=await instance.user();
  // A first device: bronze, four projects.
  await post([badge("project_hopper",1,4,{bronze:"2026-11-01T10:00:00Z"})],owner);
  // A second device with less to show, reported later: nothing goes back. It
  // reached bronze earlier, so the earlier hour is the account's.
  const earlier=await post([badge("project_hopper",0,2,{bronze:"2026-10-01T10:00:00Z"})],owner);
  assert.deepEqual([ofBadge(earlier,"project_hopper").tier,ofBadge(earlier,"project_hopper").metric_value,ofBadge(earlier,"project_hopper").achieved.bronze],
    [1,4,"2026-10-01T10:00:00.000Z"]);
  // A device that has not reached a tier does not clear the hour it was reached.
  const none=await post([badge("project_hopper",1,4)],owner);
  assert.equal(ofBadge(none,"project_hopper").achieved.bronze,"2026-10-01T10:00:00.000Z");
  // A later hour for a tier already reached changes nothing.
  const later=await post([badge("project_hopper",1,4,{bronze:"2026-12-01T10:00:00Z"})],owner);
  assert.equal(ofBadge(later,"project_hopper").achieved.bronze,"2026-10-01T10:00:00.000Z");
  // More of each, from whichever device: the greater tier and the greater
  // metric, and each tier's earliest hour.
  const more=await post([badge("project_hopper",3,12,{bronze:"2026-12-01T10:00:00Z",silver:"2026-12-02T10:00:00Z",gold:"2026-12-03T10:00:00Z"})],owner);
  const top=ofBadge(more,"project_hopper");
  assert.deepEqual([top.tier,top.metric_value,top.achieved],
    [3,12,{bronze:"2026-10-01T10:00:00.000Z",silver:"2026-12-02T10:00:00.000Z",gold:"2026-12-03T10:00:00.000Z",diamond:null}]);
  // A report with less of everything leaves all of it as it is.
  const less=await post([badge("project_hopper",0,1,{bronze:"2026-10-01T10:00:00Z"})],owner);
  assert.deepEqual([ofBadge(less,"project_hopper").tier,ofBadge(less,"project_hopper").metric_value,ofBadge(less,"project_hopper").achieved],
    [3,12,top.achieved]);
  // The top tier is a tier like the others.
  const utmost=await post([badge("project_hopper",4,20,{diamond:"2026-12-04T10:00:00Z"})],owner);
  assert.deepEqual([ofBadge(utmost,"project_hopper").tier,ofBadge(utmost,"project_hopper").achieved.diamond],[4,"2026-12-04T10:00:00.000Z"]);
  // One badge does not move another: each is merged on its own. A badge that
  // is not earned moves by its metric, which is what shows its progress.
  await post([badge("night_owl",0,3)],owner);
  const both=await post([badge("night_owl",0,7),badge("project_hopper",3,12)],owner);
  assert.deepEqual(both.data.achievements.map(entry=>[entry.id,entry.tier,entry.metric_value]),
    [["project_hopper",4,20],["night_owl",0,7]]);
  assert.deepEqual((await post([badge("night_owl",0,5)],owner)).data.achievements.map(entry=>[entry.id,entry.tier,entry.metric_value]),
    [["project_hopper",4,20],["night_owl",0,7]]);
  // The progress is kept as it was reported: a fraction is a number too.
  await post([badge("project_devotion",0,1.5)],owner);
  assert.equal(ofBadge(await read(owner),"project_devotion").metric_value,1.5);
  await post([badge("project_devotion",0,2)],owner);
  assert.equal(ofBadge(await read(owner),"project_devotion").metric_value,2);
});

test("a report that moves nothing leaves the row, and the hour of its last change, as it is",async()=>{
  const owner=await instance.user();
  const old="2020-01-01T00:00:00Z";
  const setOld=()=>instance.db.query(`UPDATE ${TABLE} SET updated_at=$2::timestamptz WHERE user_id=$1`,[owner,old]);
  const hourOf=answer=>Date.parse(ofBadge(answer,"night_owl").updated_at);
  await post([badge("night_owl",1,5,{bronze:"2026-09-01T02:00:00Z"})],owner);
  // The hour is set back on purpose, so that the test does not depend on how
  // fine the database's clock is.
  await setOld();
  // The same report again, then less than what is there, then a read, then a
  // report with nothing in it: none of them moves the row.
  assert.equal(hourOf(await post([badge("night_owl",1,5,{bronze:"2026-09-01T02:00:00Z"})],owner)),Date.parse(old));
  assert.equal(hourOf(await post([badge("night_owl",0,1)],owner)),Date.parse(old));
  assert.equal(hourOf(await read(owner)),Date.parse(old));
  assert.equal(hourOf(await post([],owner)),Date.parse(old));
  // A tier first reached moves it, and each is kept in the form it is written in.
  const reached=await post([badge("night_owl",2,20,{bronze:"2026-09-01T02:00:00Z",silver:"2026-09-20T03:00:00Z"})],owner);
  assert.ok(hourOf(reached)>Date.parse(old));
  // So does an earlier hour for a tier already reached, and a higher metric.
  for(const moved of [badge("night_owl",2,20,{bronze:"2026-08-01T02:00:00Z",silver:"2026-09-20T03:00:00Z"}),
    badge("night_owl",2,21,{bronze:"2026-08-01T02:00:00Z",silver:"2026-09-20T03:00:00Z"})]) {
    await setOld();
    const answer=await post([moved],owner);
    assert.ok(hourOf(answer)>Date.parse(old),JSON.stringify(moved));
  }
  const final=await read(owner);
  assert.deepEqual([ofBadge(final,"night_owl").tier,ofBadge(final,"night_owl").metric_value,ofBadge(final,"night_owl").achieved],
    [2,21,{bronze:"2026-08-01T02:00:00.000Z",silver:"2026-09-20T03:00:00.000Z",gold:null,diamond:null}]);
  // The table holds what the answer says.
  assert.deepEqual((await stored(owner,"night_owl")).achieved,{bronze:"2026-08-01T02:00:00.000Z",silver:"2026-09-20T03:00:00.000Z",gold:null,diamond:null});
});

test("two devices reporting at once both count",async()=>{
  const owner=await instance.user();
  const laptop=badge("night_owl",2,25,{bronze:"2026-01-05T03:00:00Z",silver:"2026-02-06T03:00:00Z"});
  const desk=badge("night_owl",1,6,{bronze:"2026-01-01T03:00:00Z"});
  const answers=await Promise.all([post([laptop],owner),post([desk],owner)]);
  for(const answer of answers)assert.equal(answer.response.status,200,answer.data.error);
  // Whatever order they arrived in, the account has the greater tier and the
  // greater metric, and the earlier hour at which bronze was reached.
  assert.deepEqual((await read(owner)).data.achievements.map(entry=>[entry.tier,entry.metric_value,entry.achieved]),
    [[2,25,{bronze:"2026-01-01T03:00:00.000Z",silver:"2026-02-06T03:00:00.000Z",gold:null,diamond:null}]]);
  // And so for the same badge from one device twice over.
  const twins=await Promise.all([post([badge("project_devotion",1,1000000,{bronze:"2026-03-01T05:00:00Z"})],owner),
    post([badge("project_devotion",2,10000000,{bronze:"2026-03-02T05:00:00Z",silver:"2026-03-04T05:00:00Z"})],owner)]);
  for(const answer of twins)assert.equal(answer.response.status,200,answer.data.error);
  assert.deepEqual(twins.at(-1).data.achievements.find(entry=>entry.id==="project_devotion").achieved,
    {bronze:"2026-03-01T05:00:00.000Z",silver:"2026-03-04T05:00:00.000Z",gold:null,diamond:null});
});

test("a report is refused whole when it carries anything that is not kept",async()=>{
  const owner=await instance.user();
  const fine=badge("project_hopper",1,4,{bronze:"2026-11-01T10:00:00Z"});
  // The four device badges alone. A badge of the official cloud's catalog, a
  // misspelt one, or something that is not an id at all.
  for(const id of ["token_titan","streak","project_hopper ","PROJECT_HOPPER","",123,null,{id:"night_owl"}])
    await refused([{...fine,id}],/is not one of the 4 device badges/,owner);
  // A threshold riding along refuses the report, under any name: each device
  // keeps its own. So does anything else about the badge or the device.
  for(const extra of [{thresholds:[3,5,10,20]},{next_threshold:5},{lower_is_better:false},{serials:{bronze:1}},
    {meta:{project_key:"secret-project"}},{user_id:randomUUID()},{scope:"local"}])
    await refused([{...fine,...extra}],/and nothing else/,owner);
  for(const missing of ["tier","metric_value","achieved"]) {
    const {[missing]:_,...item}=fine;await refused([item],/must hold id, tier, metric_value, achieved$/,owner);
  }
  for(const item of [null,"project_hopper",5,[],undefined])await refused([item],/must be an object/,owner);
  for(const extra of [{thresholds:[3,5,10,20]},{user_id:randomUUID()},{device_id:"laptop"},{generated_at:"2026-11-01T10:00:00Z"}]) {
    const result=await instance.request(BADGES,{achievements:[fine],...extra},owner);
    assert.deepEqual([result.response.status,result.data],[400,{error:"achievements is all a report carries"}],JSON.stringify(extra));
  }
  // Too many, or one badge twice.
  await refused(IDS.map(id=>badge(id,0,0)).concat(badge("night_owl",1,5)),/at most 4 achievements/,owner);
  await refused([fine,{...fine,tier:2}],/is reported twice/,owner);
  // The tier, the metric and the hours are each checked.
  for(const tier of [-1,5,1.5,"2",true,null])await refused([{...fine,tier}],/tier must be an integer from 0 to 4/,owner);
  for(const metric_value of [-1,"4",true,null,NaN])await refused([{...fine,metric_value}],/metric_value must be a number of 0 or more/,owner);
  for(const achieved of [[],null,"2026-11-01T10:00:00Z",5,true])
    await refused([{...fine,achieved}],/achieved must be an object/,owner);
  await refused([{...fine,achieved:{bronze:null,platinum:"2027-01-01T00:00:00Z"}}],/achieved must hold bronze, silver, gold, diamond and nothing else/,owner);
  for(const value of [5,true,{},[],"yesterday","2026-11-01","2026-11-01T10:00:00","2026-11-01T10:00","1761972000","x".repeat(500),
    "2026-13-01T10:00:00Z","2026-02-31T10:00:00Z","2026-02-29T10:00:00Z","2026-04-31T00:00:00Z","2026-11-01T24:00:00Z","2026-11-01T10:00:00.1234Z"])
    await refused([{...fine,achieved:{bronze:value}}],/achievements\[0\]\.achieved\.bronze must be an ISO timestamp or null/,owner);
  await refused([{...fine,achieved:{bronze:"2026-11-01T10:00:00Z",silver:"not-an-hour"}}],/achievements\[0\]\.achieved\.silver must be an ISO timestamp or null/,owner);
  // A number too large to be one is not one: JSON has no infinity.
  {
    const result=await call({method:"POST",body:'{"achievements":[{"id":"project_hopper","tier":0,"metric_value":1e999,"achieved":{}}]}'},owner);
    assert.deepEqual([result.response.status,result.data],[400,{error:"achievements[0].metric_value must be a number of 0 or more"}]);
  }
  // The report itself: not an object, no list, a list of something else,
  // nothing at all, not JSON, or too large to be one.
  for(const body of [[],"x",5,null]) {
    const result=await call({method:"POST",body:JSON.stringify(body)},owner);
    assert.deepEqual([result.response.status,result.data],[400,{error:"the report must be an object"}],JSON.stringify(body));
  }
  for(const body of [{},{achievements:{}},{achievements:"project_hopper"},{achievements:null}]) {
    const result=await call({method:"POST",body:JSON.stringify(body)},owner);
    assert.deepEqual([result.response.status,result.data],[400,{error:"achievements must be an array"}],JSON.stringify(body));
  }
  assert.deepEqual((await call({method:"POST",body:"   "},owner)).data,{error:"Invalid JSON"});
  assert.deepEqual((await call({method:"POST",body:"{not json"},owner)).data,{error:"Invalid JSON"});
  const huge=await call({method:"POST",body:JSON.stringify({achievements:[fine],padding:"x".repeat(20*1024)})},owner);
  assert.deepEqual([huge.response.status,huge.data],[413,{error:"Report is too large"}]);
  // A missing hour is one not reached: the badge, its tier and its metric are
  // what a report has to hold.
  const sparse=await post([{id:"project_devotion",tier:0,metric_value:1.5,achieved:{}}],owner);
  assert.deepEqual([sparse.response.status,Object.keys(sparse.data.achievements[0]),sparse.data.achievements[0].achieved],
    [200,["id","tier","metric_value","achieved","updated_at"],{bronze:null,silver:null,gold:null,diamond:null}]);
  // An hour in another zone is the same hour.
  const zoned=await post([badge("project_devotion",1,1000000,{bronze:"2026-11-01T08:00:00+08:00"})],owner);
  assert.equal(ofBadge(zoned,"project_devotion").achieved.bronze,"2026-11-01T00:00:00.000Z");
  // Nothing of what was refused was written: only the badge that was allowed.
  assert.deepEqual(await rowsOf(owner),["project_devotion"]);
});

test("the table and its merge function are reached through the server role alone",async()=>{
  const privileges=(await instance.db.query(`SELECT
    has_table_privilege('anon','${TABLE}','SELECT') AS anon_read,
    has_table_privilege('authenticated','${TABLE}','SELECT') AS user_read,
    has_table_privilege('authenticated','${TABLE}','INSERT,UPDATE,DELETE') AS user_write,
    has_table_privilege('project_admin','${TABLE}','SELECT,INSERT,UPDATE') AS server_write,
    has_function_privilege('anon','${MERGE}(uuid,jsonb)','EXECUTE') AS anon_merge,
    has_function_privilege('authenticated','${MERGE}(uuid,jsonb)','EXECUTE') AS user_merge,
    has_function_privilege('project_admin','${MERGE}(uuid,jsonb)','EXECUTE') AS server_merge,
    (SELECT relrowsecurity FROM pg_class WHERE oid='public.${TABLE}'::regclass) AS rls,
    (SELECT count(*)::int FROM pg_policy WHERE polrelid='public.${TABLE}'::regclass) AS policies`)).rows[0];
  assert.deepEqual(privileges,{anon_read:false,user_read:false,user_write:false,server_write:true,
    anon_merge:false,user_merge:false,server_merge:true,rls:true,policies:0});
  for(const role of ["anon","authenticated"]) {
    await assert.rejects(instance.db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE "+role);await tx.query(`SELECT * FROM ${TABLE}`);
    }),/permission denied/);
    await assert.rejects(instance.db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE "+role);await tx.query(`SELECT ${MERGE}($1,'{"achievements":[]}'::jsonb)`,[randomUUID()]);
    }),/permission denied/);
  }
  const structure=(await instance.db.query(`SELECT column_name,is_nullable,data_type,column_default FROM information_schema.columns
    WHERE table_schema='public' AND table_name='${TABLE}' ORDER BY ordinal_position`)).rows;
  assert.deepEqual(structure,[
    {column_name:"user_id",is_nullable:"NO",data_type:"uuid",column_default:null},
    {column_name:"badge_id",is_nullable:"NO",data_type:"text",column_default:null},
    {column_name:"tier",is_nullable:"NO",data_type:"smallint",column_default:"0"},
    {column_name:"metric_value",is_nullable:"NO",data_type:"numeric",column_default:"0"},
    {column_name:"achieved",is_nullable:"NO",data_type:"jsonb",column_default:"'{}'::jsonb"},
    {column_name:"updated_at",is_nullable:"NO",data_type:"timestamp with time zone",column_default:"now()"}]);
  // A tier outside the four is not a tier the table can hold, and a row is
  // one per account and badge.
  await assert.rejects(instance.db.query(`INSERT INTO ${TABLE}(user_id,badge_id,tier) VALUES($1,'night_owl',5)`,[await instance.user()]),
    /violates check constraint "tokentracker_user_device_badges_tier_check"/);
  const owner=await instance.user();
  await instance.db.query(`INSERT INTO ${TABLE}(user_id,badge_id) VALUES($1,'night_owl')`,[owner]);
  await assert.rejects(instance.db.query(`INSERT INTO ${TABLE}(user_id,badge_id) VALUES($1,'night_owl')`,[owner]),/duplicate key value/);
});

test("an account that is deleted takes its badges with it",async()=>{
  const gone=await instance.user();
  await post([badge("night_owl",1,5,{bronze:"2026-09-01T02:00:00Z"})],gone);
  assert.deepEqual(await rowsOf(gone),["night_owl"]);
  await instance.db.query("DELETE FROM auth.users WHERE id=$1",[gone]);
  assert.deepEqual(await rowsOf(gone),[]);
});

test("the step is appended after the leaderboard's, and an instance that had the seventeen gains it on its next run",async()=>{
  const db=await platform();
  try {
    const all=manifest.steps();
    const at=id=>all.findIndex(step=>step.id===id);
    // The step came after the leaderboard's; what was appended after it is
    // not this test's.
    assert.ok(at("15-cloud-order-columns")>0);
    assert.deepEqual(all.slice(at("15-cloud-order-columns"),at("19-self-host-device-merge")+1).map(step=>step.id),
      ["15-cloud-order-columns","16-official-account-links","17-self-host-leaderboard","18-self-host-device-badges","19-self-host-device-merge"]);
    // What the earlier installer left: its seventeen steps, each run once and
    // recorded by its checksum.
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,at("18-self-host-device-badges"))) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",[step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    // An account of that instance, with nothing reported for it and no table to report into.
    const owner=randomUUID();
    await db.query("INSERT INTO auth.users(id,email,profile) VALUES($1,'ada@older.example','{\"name\":\"\"}')",[owner]);
    assert.equal((await db.query("SELECT to_regclass('public.tokentracker_user_device_badges') AS name")).rows[0].name,null);
    // The next run of the installer adds the steps it lacks and touches none of the others.
    await install(db);
    const ledger=async()=>(await db.query("SELECT step FROM tokentracker_self_host_installations ORDER BY step")).rows.map(row=>row.step);
    assert.deepEqual(await ledger(),all.map(step=>step.id).sort());
    assert.ok((await db.query("SELECT to_regclass('public.tokentracker_user_device_badges') AS name")).rows[0].name);
    // The server role merges through the function, as the edge function does.
    const asServer=(name,args)=>db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE project_admin");
      return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
    });
    const report=JSON.stringify({achievements:[badge("project_hopper",2,5,{bronze:"2026-11-01T10:00:00Z",silver:"2026-11-02T10:00:00Z"})]});
    const merged=await asServer(MERGE,[owner,report]);
    assert.deepEqual(merged.achievements.map(entry=>[entry.id,entry.tier,entry.metric_value]),[["project_hopper",2,5]]);
    // Again: nothing moves. And a report with nothing in it is a read.
    assert.deepEqual(await asServer(MERGE,[owner,report]),merged);
    assert.deepEqual(await asServer(MERGE,[owner,"{}"]),merged);
    // The installer has nothing left to do.
    await install(db);
    assert.deepEqual(await ledger(),all.map(step=>step.id).sort());
  } finally {await db.close();}
});

test("the badges function is built with the bundle, after the three, and private",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-device-badges-build-"));
  try {
    const built=await buildFunctions(directory);
    assert.deepEqual(built.functions.at(-2),{slug:"tokentracker-device-badges",file:"tokentracker-device-badges.js",public:false});
    assert.equal(built.functions.length,20);
    assert.equal(built.functions.filter(func=>func.public).length,5);
    // The eighteen that came before keep their order.
    assert.deepEqual(built.functions.slice(0,-2).map(func=>func.slug),manifest.privateFunctions.slice(0,-2));
    assert.ok(!manifest.publicFunctions.includes("tokentracker-device-badges"));
    const code=await fs.readFile(path.join(directory,"tokentracker-device-badges.js"),"utf8");
    assert.ok(code.startsWith("module.exports = async function(req)"));
    // It merges through the step's function, for the signed-in user alone.
    assert.match(code,/tokentracker_device_badges_merge/);
    assert.match(code,/"project_hopper",\s*"project_devotion",\s*"model_devotion",\s*"night_owl"/);
    assert.match(code,/Unauthorized/);
    // The allowlist is of ids alone: no threshold travels with it.
    for(const literal of ["1000000000","100000000","10000000","3, 5, 10, 20","5, 20, 60, 150","thresholds: [","serials"])
      assert.ok(!code.includes(literal),"the built function carries "+literal);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});

test("a function deployed ahead of its step answers 500, and works once the step has run",async()=>{
  const owner=await instance.user();
  // The step not run yet: there is no merge function for the call to reach.
  await instance.db.query(`ALTER FUNCTION public.${MERGE}(uuid,jsonb) RENAME TO ${MERGE}_away`);
  try {
    assert.deepEqual((await post([badge("night_owl",1,5,{bronze:"2026-09-01T02:00:00Z"})],owner)).data,{error:"Failed to save achievements"});
    assert.equal((await post([badge("night_owl",1,5,{bronze:"2026-09-01T02:00:00Z"})],owner)).response.status,500);
    assert.deepEqual((await read(owner)).data,{error:"Failed to read achievements"});
    assert.equal((await read(owner)).response.status,500);
    assert.deepEqual(await rowsOf(owner),[]);
  } finally {await instance.db.query(`ALTER FUNCTION public.${MERGE}_away(uuid,jsonb) RENAME TO ${MERGE}`);}
  const after=await post([badge("night_owl",1,5,{bronze:"2026-09-01T02:00:00Z"})],owner);
  assert.equal(after.response.status,200,after.data.error);
  assert.deepEqual((await read(owner)).data.achievements.map(entry=>entry.id),["night_owl"]);
});
