const test=require("node:test");
const assert=require("node:assert/strict");
const {createHash,randomUUID}=require("node:crypto");
const {platform,fixture}=require("./helpers/self-host-fixture.cjs");
const {install}=require("../../server/self-host/install.cjs");
const manifest=require("../../server/self-host/manifest.cjs");
let instance;
test.before(async()=>{instance=await fixture();});
test.after(async()=>{await instance?.close();});

// The badge of places on a board too small for a place to mean anything
// (step 21). How many a board must hold is not written here: it is the
// catalog's lowest threshold for the badge, read as the database keeps it.
const STEP="21-self-host-badge-profile",BOARD="tokentracker-leaderboard",PAGE="tokentracker-leaderboard-profile",SWITCH="tokentracker-public-visibility";
const DAY=24*60*60*1000;
const fromToday=offset=>new Date(Date.now()+offset*DAY).toISOString().slice(0,10)+"T12:00:00Z";
const issue=async(owner,name)=>{
  const result=await instance.request("tokentracker-device-token-issue",{device_name:name,platform:"test",machine_id:randomUUID()},owner);
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
const usage=(hour_start,tokens,over={})=>({hour_start,source:"codex",model:"gpt-6",input_tokens:tokens,
  output_tokens:0,cached_input_tokens:0,cache_creation_input_tokens:0,reasoning_output_tokens:0,total_tokens:tokens,
  billable_total_tokens:tokens,total_cost_usd:0,conversation_count:1,...over});
const upload=async(device,rows)=>{
  const result=await instance.request("tokentracker-ingest",{buckets:rows},device.token);
  assert.equal(result.response.status,200,result.data.error);
};
// An account with a device of its own and the rows given on it.
const player=async rows=>{
  const owner=await instance.user();const device=await issue(owner,"Player");
  await upload(device,rows);return {owner,device};
};
const get=(slug,query,caller)=>instance.request(slug+(query?"?"+query:""),undefined,caller);
const board=(query="",caller)=>get(BOARD,"period=total"+(query?"&"+query:""),caller);
// An ask of the board for a user's own row: it makes the badges current too.
const mine=async owner=>{
  const result=await board("user_id="+owner);
  assert.equal(result.response.status,200,result.data.error);return result.data.me;
};
const page=(userId,query="",caller)=>get(PAGE,"user_id="+userId+"&period=total"+(query?"&"+query:""),caller);
const ownBadges=(userId,caller)=>page(userId,"view=badges",caller);
const ask=(caller,body)=>instance.request(SWITCH,body,caller);
// What the functions read, read the same way: as the server role, by name.
const asServer=(name,args=[])=>instance.db.transaction(async tx=>{
  await tx.exec("SET LOCAL ROLE project_admin");
  return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
});
const rowsOf=user=>asServer("user_badges_full",[user,true]);
const badge=(rows,id)=>rows.find(row=>row.id===id);
// The last computation made old, as ten quiet minutes would have: the next ask computes.
const age=()=>instance.db.query("UPDATE tokentracker_badge_state SET refreshed_at=now()-interval '1 day' WHERE id");
const bronze=async db=>Number((await db.query("SELECT bronze FROM tokentracker_badge_catalog WHERE badge_id='podium'")).rows[0].bronze);
const placeNeeds=()=>bronze(instance.db);
const held=async()=>Number((await instance.db.query("SELECT count(*) AS n FROM tokentracker_user_badges WHERE badge_id='podium'")).rows[0].n);
const withheld=async()=>asServer("self_host_badge_gate");

test("on a board of fewer users than the lowest threshold of the badge of places names, it is given to nobody, and the user is told what the board lacks",async()=>{
  const one=await player([usage(fromToday(-1),300)]);
  const two=await player([usage(fromToday(-1),200,{source:"claude",model:"claude-sonnet-4-5"})]);
  const needed=await placeNeeds();
  assert.ok(needed>2,"the threshold is for a board of many more than this");
  const [first,second]=await Promise.all([mine(one.owner),mine(two.owner)]);
  assert.deepEqual([first.rank,second.rank],[1,2]);
  // First and second of two: a diamond and a diamond by the official thresholds, which were set for a board of hundreds. Nobody holds the badge.
  for(const play of [one,two]) {
    assert.equal(badge(await rowsOf(play.owner),"podium"),undefined);
    const row=await mine(play.owner);
    assert.ok(!(row.badges||[]).some(entry=>entry.id==="podium"));
  }
  assert.equal(await held(),0);
  assert.deepEqual(await withheld(),[{id:"podium",minimum_users:needed}]);
  // The user's own view and their own page say what the board lacks; a stranger's page says nothing of it.
  for(const answer of [await ownBadges(one.owner,one.owner),await page(one.owner,"",one.owner)]) {
    assert.equal(answer.response.status,200,answer.data.error);
    assert.deepEqual(answer.data.withheld,[{id:"podium",minimum_users:needed}]);
    assert.ok(!answer.data.badges.some(row=>row.id==="podium"),"no row of the badge, not one at no tier");
  }
  assert.deepEqual((await page(one.owner)).data.withheld,[]);
  // It cannot be worn: a title and a showcase entry are badges the user holds.
  assert.deepEqual(await ask(one.owner,{badge_title:"podium"}).then(refused=>[refused.response.status,refused.data.code]),[400,"badge_not_held"]);
  assert.deepEqual(await ask(one.owner,{showcase:["podium"]}).then(refused=>[refused.response.status,refused.data.code]),[400,"showcase_not_held"]);
  // Step 20's refresh is kept as it was, under another name, and gives what it always gave.
  assert.ok(await asServer("self_host_badges_refresh_ungated",[0])>0);
  assert.deepEqual((await Promise.all([rowsOf(one.owner),rowsOf(two.owner)])).map(rows=>badge(rows,"podium").tier),[4,4]);
  assert.equal(await held(),2);
  // The name the functions call takes it away again, computing or not.
  assert.equal(await asServer("self_host_badges_refresh",[600]),0);
  assert.equal(await held(),0);
  assert.deepEqual(await withheld(),[{id:"podium",minimum_users:needed}]);
});

test("a board that holds as many users as the threshold names is given the badge by its places, and keeps giving it",async()=>{
  const needed=await placeNeeds();
  // Enough accounts to fill the board: one token each, under the two already on it.
  const fillers=[];
  for(let index=2;index<needed;index+=1) fillers.push((await player([usage(fromToday(-1),1)])).owner);
  const entries=(await board("limit=100")).data.entries;
  assert.equal(entries.length,needed);
  const [top,last]=[entries[0],entries[entries.length-1]];
  assert.equal(badge(await rowsOf(top.user_id),"podium").tier,4);
  assert.deepEqual([badge(await rowsOf(last.user_id),"podium").metric_value,badge(await rowsOf(last.user_id),"podium").tier],[needed,1],
    "the last place within the threshold is a bronze");
  assert.equal(await held(),needed);
  assert.deepEqual(await withheld(),[]);
  assert.deepEqual((await ownBadges(top.user_id,top.user_id)).data.withheld,[]);
  // What was earned on a board large enough stays when others leave the board.
  for(const owner of fillers.slice(0,20)) assert.equal((await ask(owner,{enabled:false})).response.status,200);
  await age();
  await mine(top.user_id);
  assert.equal(await held(),needed,"the rows of those who left are kept");
  assert.deepEqual(await withheld(),[]);
  assert.equal(badge(await rowsOf(top.user_id),"podium").tier,4);
  // And it is worn as any other badge is: the first on the board wears it as a title.
  const worn=await ask(top.user_id,{badge_title:"podium"});
  assert.deepEqual([worn.response.status,worn.data.badge_title],[200,{id:"podium",tier:4}]);
});

test("the step keeps step 20's refresh under another name, wraps it, and takes the badge of places from what an instance held on a board too small",async()=>{
  const db=await platform();
  try {
    const all=manifest.steps();
    const at=all.findIndex(step=>step.id===STEP);
    // What the earlier installer left: its twenty steps, each run once and recorded by its checksum.
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,at)) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",
        [step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    const named=async name=>(await db.query("SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=$1",[name])).rows[0].n;
    assert.equal(await named("self_host_badges_refresh_ungated"),0);
    assert.equal(await named("self_host_badges_refresh"),1);
    // An instance of step 20 whose board of one gave the badge of places to that one, as its refresh kept it.
    const owner=randomUUID();
    await db.query("INSERT INTO auth.users(id,email,profile) VALUES($1,'only@older.example','{\"name\":\"\"}')",[owner]);
    await db.query("INSERT INTO tokentracker_user_badges(user_id,badge_id,tier,metric_value) VALUES($1,'podium',4,1)",[owner]);
    const asTheServer=(name,args=[])=>db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE project_admin");
      return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
    });
    assert.ok(Number(await asTheServer("self_host_badges_refresh",[0]))>=0);
    assert.equal((await db.query("SELECT tier FROM tokentracker_user_badges WHERE user_id=$1 AND badge_id='podium'",[owner])).rows[0].tier,4);
    // The next run of the installer adds the step it lacks and touches none of the others.
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
    assert.equal(await named("self_host_badges_refresh_ungated"),1);
    assert.equal(await named("self_host_badges_refresh"),1);
    assert.equal(await named("self_host_badge_gate"),1);
    // The badge is gone by the step itself: the board holds one.
    assert.deepEqual((await db.query("SELECT count(*)::int n FROM tokentracker_user_badges WHERE badge_id='podium'")).rows[0].n,0);
    assert.deepEqual(await asTheServer("self_host_badge_gate"),[{id:"podium",minimum_users:await bronze(db)}]);
    // Nothing of the three is open to a client role; the server may call each.
    const rights=(await db.query(`SELECT
      has_function_privilege('anon','public.self_host_badges_refresh(integer)','EXECUTE') AS anon_wrap,
      has_function_privilege('anon','public.self_host_badges_refresh_ungated(integer)','EXECUTE') AS anon_ungated,
      has_function_privilege('anon','public.self_host_badge_gate()','EXECUTE') AS anon_gate,
      has_function_privilege('authenticated','public.self_host_badges_refresh_ungated(integer)','EXECUTE') AS user_ungated,
      has_function_privilege('authenticated','public.self_host_badge_gate()','EXECUTE') AS user_gate,
      has_function_privilege('project_admin','public.self_host_badges_refresh_ungated(integer)','EXECUTE') AS server_ungated,
      has_function_privilege('project_admin','public.self_host_badge_gate()','EXECUTE') AS server_gate`)).rows[0];
    assert.deepEqual(rights,{anon_wrap:false,anon_ungated:false,anon_gate:false,user_ungated:false,user_gate:false,server_ungated:true,server_gate:true});
    // The step run again, as nothing does twice, leaves one of each: what was renamed is not renamed again.
    await db.exec(all[at].sql);
    assert.equal(await named("self_host_badges_refresh_ungated"),1);
    assert.equal(await named("self_host_badges_refresh"),1);
    // The installer has nothing left to do.
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
  } finally {await db.close();}
});

test("the built functions read what is withheld by name, and nothing of it is a number of their own",async()=>{
  const {buildFunctions}=require("../../server/self-host/build-functions.cjs");
  const fs=require("node:fs/promises");const os=require("node:os");const path=require("node:path");
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-badge-gate-build-"));
  try {
    await buildFunctions(directory);
    const pageCode=await fs.readFile(path.join(directory,PAGE+".js"),"utf8");
    assert.match(pageCode,/"self_host_badge_gate"/);
    assert.match(pageCode,/withheld/);
    for(const literal of ["thresholds: [","100000000000","100000000","tokentracker_leaderboard_snapshots"]) assert.ok(!pageCode.includes(literal),"the built function carries "+literal);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
