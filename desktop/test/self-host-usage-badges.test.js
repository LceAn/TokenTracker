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

const STEP="20-self-host-usage-badges",BOARD="tokentracker-leaderboard",PAGE="tokentracker-leaderboard-profile",SWITCH="tokentracker-public-visibility";
// The twelve as the catalog orders them.
const IDS=["token_titan","big_day","wordsmith","marathoner","streak","weekend_warrior","momentum","polyglot","trendsetter","multitool","podium","veteran"];
const DAY=24*60*60*1000;
const dayOf=date=>date.toISOString().slice(0,10);
// The database's arithmetic goes by its own clock, so the days here are by the
// real one: the Monday of the current week, UTC, and noon of a day.
const monday=()=>{const now=new Date();return Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-((now.getUTCDay()+6)%7));};
// A day of the week that starts `weeks` weeks before this one: `offset` days after its Monday.
const weekDay=(weeks,offset)=>dayOf(new Date(monday()+(offset-7*weeks)*DAY))+"T12:00:00Z";
const fromToday=offset=>dayOf(new Date(Date.now()+offset*DAY))+"T12:00:00Z";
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
// How many a board must hold for the badge of places to be given (step 21):
// the catalog's lowest threshold for it, read as the database keeps it.
const placeNeeds=async()=>Number((await instance.db.query("SELECT bronze FROM tokentracker_badge_catalog WHERE badge_id='podium'")).rows[0].bronze);
// A board that holds that many (step 21): as many accounts again, each with
// one token of a model of their own on a day long past — no streak of theirs
// own, and nobody else's numbers moved. Made once; the board keeps them.
let crowd=0;
const fullBoard=async()=>{
  for(const needed=await placeNeeds();crowd<needed;crowd+=1) await player([usage(weekDay(7,0),1,{model:"crowd"})]);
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
const turn=async(caller,body)=>{
  const result=await instance.request(SWITCH,body,caller);
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
// What the two functions read, read the same way: as the server role, by name.
const asServer=(name,args=[])=>instance.db.transaction(async tx=>{
  await tx.exec("SET LOCAL ROLE project_admin");
  return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
});
const rowsOf=(user,all=true)=>asServer("user_badges_full",[user,all]);
const badge=(rows,id)=>rows.find(row=>row.id===id);
const state=()=>instance.db.query("SELECT refreshed_at,usage::text AS usage FROM tokentracker_badge_state WHERE id").then(result=>result.rows[0]);
// The last computation made old, as ten quiet minutes would have: the next ask computes.
const age=()=>instance.db.query("UPDATE tokentracker_badge_state SET refreshed_at=now()-interval '1 day' WHERE id");
// The tier a value earns by the thresholds a row carries: one rule for each direction.
const tierOf=(value,[bronze,silver,gold,diamond],lower)=>{
  const hit=at=>lower?value<=at:value>=at;
  return hit(diamond)?4:hit(gold)?3:hit(silver)?2:hit(bronze)?1:0;
};
const sorted=values=>[...values].sort();

test("the step is appended after the device merge's, and an instance that had the nineteen gains it with the badges of the usage it holds",async()=>{
  const db=await platform();
  try {
    const all=manifest.steps();
    const at=all.findIndex(step=>step.id===STEP);
    assert.equal(all[at-1].id,"19-self-host-device-merge");
    // What the earlier installer left: its nineteen steps, each run once and
    // recorded by its checksum.
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,at)) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",
        [step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    // An account with three days of usage on an instance that has no badges.
    const owner=randomUUID();const device=randomUUID();
    await db.query("INSERT INTO auth.users(id,email,profile) VALUES($1,'ada@older.example','{\"name\":\"\"}')",[owner]);
    await db.query("INSERT INTO tokentracker_devices(id,user_id,device_name,machine_id) VALUES($1,$2,'Old host','machine-1')",[device,owner]);
    // Keep these three days in one UTC week. A rolling window can straddle
    // Monday and legitimately earn momentum on the very data meant to lack it.
    for(const offset of [0,1,2]) {
      await db.query(`INSERT INTO tokentracker_hourly(user_id,device_id,hour_start,source,model,input_tokens,cached_input_tokens,
        cache_creation_input_tokens,output_tokens,reasoning_output_tokens,total_tokens,conversations)
        VALUES($1,$2,$3,'codex','gpt-6',60000000,0,0,0,0,60000000,1)`,[owner,device,weekDay(1,offset)]);
    }
    assert.equal((await db.query("SELECT to_regclass('public.tokentracker_user_badges') AS name")).rows[0].name,null);
    const asTheServer=(name,args)=>db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE project_admin");
      return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
    });
    // The next run of the installer adds the steps it lacks and touches none
    // of the others, and works the badges out as it goes: nobody has asked.
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations WHERE step=$1",[STEP])).rows[0].n,1);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
    const rows=await asTheServer("user_badges_full",[owner,true]);
    assert.deepEqual([badge(rows,"token_titan").tier,badge(rows,"token_titan").metric_value],[1,180000000]);
    assert.deepEqual([badge(rows,"big_day").tier,badge(rows,"streak").tier,badge(rows,"marathoner").tier,badge(rows,"marathoner").metric_value],[1,1,0,3]);
    // No week qualified for momentum, so there is no row to show.
    assert.ok(!rows.some(row=>row.id==="momentum"));
    assert.deepEqual((await db.query("SELECT badge_id FROM tokentracker_badge_catalog ORDER BY sort_order")).rows.map(row=>row.badge_id),IDS);
    // Nothing of it is open to a client role: the tables, the refresh, the
    // reads and the rows it counts. The server role reads and computes.
    const rights=(await db.query(`SELECT
      has_table_privilege('anon','public.tokentracker_user_badges','SELECT') AS anon_read,
      has_table_privilege('authenticated','public.tokentracker_badge_catalog','SELECT') AS user_read_catalog,
      has_table_privilege('authenticated','public.tokentracker_badge_state','SELECT') AS user_read_state,
      has_function_privilege('anon','public.user_badges_compact(uuid[])','EXECUTE') AS anon_compact,
      has_function_privilege('authenticated','public.user_badges_full(uuid,boolean)','EXECUTE') AS user_full,
      has_function_privilege('authenticated','public.self_host_badges_refresh(integer)','EXECUTE') AS user_refresh,
      has_function_privilege('anon','public.self_host_usage_deduped(timestamptz,timestamptz)','EXECUTE') AS anon_deduped,
      has_function_privilege('authenticated','public.user_badges_assign_serials()','EXECUTE') AS user_serials,
      has_function_privilege('project_admin','public.user_badges_compact(uuid[])','EXECUTE') AS server_compact,
      has_function_privilege('project_admin','public.user_badges_full(uuid,boolean)','EXECUTE') AS server_full,
      has_function_privilege('project_admin','public.self_host_badges_refresh(integer)','EXECUTE') AS server_refresh,
      has_function_privilege('project_admin','public.self_host_usage_deduped(timestamptz,timestamptz)','EXECUTE') AS server_deduped,
      (SELECT relrowsecurity FROM pg_class WHERE oid='public.tokentracker_badge_state'::regclass) AS state_rls,
      (SELECT relrowsecurity FROM pg_class WHERE oid='public.tokentracker_badge_catalog'::regclass) AS catalog_rls`)).rows[0];
    assert.deepEqual(rights,{anon_read:false,user_read_catalog:false,user_read_state:false,anon_compact:false,user_full:false,
      user_refresh:false,anon_deduped:false,user_serials:false,server_compact:true,server_full:true,server_refresh:true,
      server_deduped:true,state_rls:true,catalog_rls:true});
    // The installer has nothing left to do.
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
  } finally {await db.close();}
});

test("the badges are upstream's: every part is taken from its one file when the install file is built, and nothing here is a second copy",async()=>{
  const step=manifest.steps().find(step=>step.id===STEP);
  const folder=path.join(manifest.root,"../server/self-host");
  const upstream=await fs.readFile(path.join(manifest.root,manifest.usageBadgesSource),"utf8");
  // The catalog as upstream seeds it, the numbering, the days and the two reads.
  for(const pattern of [
    /INSERT INTO public\.tokentracker_badge_catalog[\s\S]*?diamond = EXCLUDED\.diamond;/,
    /CREATE OR REPLACE FUNCTION public\.user_badges_assign_serials\(\)[\s\S]*?\nEND\n\$func\$;/,
    /  daily AS \([\s\S]*?  fav AS \(/,
    /  facts AS \([\s\S]*?    updated_at = now\(\);/,
    /CREATE OR REPLACE FUNCTION public\.user_badges_compact\(p_user_ids uuid\[\]\)[\s\S]*?\n\$func\$;/,
    /CREATE OR REPLACE FUNCTION public\.user_badges_full\(p_user_id uuid, p_include_unearned boolean\)[\s\S]*?\n\$func\$;/,
  ]) {
    const text=pattern.exec(upstream)?.[0];
    assert.ok(text,String(pattern));
    assert.ok(step.sql.includes(text),String(pattern));
  }
  // What only the official cloud has is not named in an instance's step.
  for(const name of ["tokentracker_leaderboard_rollup_daily_v2","leaderboard_hourly_dedup_v2","tokentracker_leaderboard_snapshots",
    "leaderboard_refresh_try_claim","user_badges_refresh_v2","cron.schedule"]) assert.ok(!step.sql.includes(name),name);
  assert.ok(step.sql.includes("SELECT public.self_host_badges_refresh(0);"),"worked out once as the step runs");
  // No file of the bundle's own carries a threshold of the cloud's: it is read
  // from upstream's file when the install file is built.
  for(const name of await fs.readdir(folder)) {
    if(!name.endsWith(".sql"))continue;
    const text=await fs.readFile(path.join(folder,name),"utf8");
    for(const literal of ["100000000000","100_000_000_000","10_000_000_000"]) assert.ok(!text.includes(literal),name+" carries "+literal);
  }
  // A line of upstream's that moved, or is no longer there once, is said so
  // rather than built around.
  const moved=(from,to)=>manifest.usageBadgesSql(upstream.replace(from,to));
  assert.throws(()=>moved("  -- Current rank from the newest total-period snapshot window","  -- the place"),/Badge source changed: the rank read from a snapshot is not there; review it/);
  assert.throws(()=>moved("-- ── 3. Refresh","-- 3. Refresh"),/Badge source changed: the heading of the refresh is not there; review it/);
  assert.throws(()=>moved("  facts AS (","  facts AS  ("),/Badge source changed: the facts is not there; review it/);
  assert.throws(()=>moved("  -- Active day := any tokens that UTC day.","  -- Active day := any tokens that UTC day.\n  -- Active day := any tokens that UTC day."),
    /Badge source changed: the days of usage is there 2 times; review it/);
  // A template that does not name where each part goes is not built either.
  const template=await fs.readFile(path.join(folder,"usage-badges.sql"),"utf8");
  assert.throws(()=>manifest.usageBadgesSql(upstream,template.replace("{{reads}}","")),/does not name each part/);
});

test("a user's badges follow their usage by upstream's rules, and their tokens are the board's own numbers",async()=>{
  // A board large enough for a place to be a badge, so that the badge of places is among them.
  await fullBoard();
  const tag=randomUUID().slice(0,8);
  // Two models nobody had used, on a day five accounts use them: a debut.
  const fresh=[`new-a-${tag}`,`new-b-${tag}`];const late=`late-${tag}`;const first=`first-${tag}`;
  const days=extra=>[
    // Seven weeks back: a first day, which is where the veteran badge counts from.
    usage(weekDay(7,0),1000+extra,{model:first}),
    // Sixteen days in a row from the Saturday of three weeks back: two weekends among them.
    usage(weekDay(4,5),1000,{model:late,source:"claude"}),usage(weekDay(4,6),1000,{model:late,source:"codex"}),
    // A week of ten million, then the week after with ten times that.
    ...[0,1,2,3,4].map(offset=>usage(weekDay(3,offset),2000000,{model:"glm-5",source:"codex"})),
    usage(weekDay(3,5),1000,{model:late,source:"claude"}),usage(weekDay(3,6),1000,{model:late,source:"codex"}),
    // The week after: one day of a hundred million, a quarter of it written, on the two new models.
    usage(weekDay(2,0),50000000+extra,{model:fresh[0],input_tokens:37000000,output_tokens:13000000}),
    usage(weekDay(2,0),50000000,{model:fresh[1],input_tokens:37000000,output_tokens:13000000}),
    // The first of them once more, so that it is the favorite and no tie.
    usage(weekDay(2,1),1000,{model:fresh[0],source:"claude"}),
    ...[2,3,4,5,6].map(offset=>usage(weekDay(2,offset),1000,{model:late,source:"claude"})),
  ];
  // Five accounts, so that a model has enough users to have debuted at all.
  const players=[];
  for(let index=0;index<5;index++) players.push(await player(days(index*1000)));
  const [one]=players;
  const me=await mine(one.owner);
  const rows=await rowsOf(one.owner);
  assert.deepEqual(sorted(rows.map(row=>row.id)),sorted(IDS),"all twelve");
  const of=id=>badge(rows,id);
  assert.deepEqual([of("token_titan").tier,of("token_titan").metric_value],[1,me.total_tokens]);
  assert.equal(me.total_tokens,110011000);
  assert.deepEqual([of("big_day").tier,of("big_day").metric_value,of("big_day").meta.date],[2,100000000,weekDay(2,0).slice(0,10)]);
  assert.deepEqual([of("wordsmith").tier,of("wordsmith").metric_value],[2,26000000]);
  assert.deepEqual([of("marathoner").tier,of("marathoner").metric_value],[1,17]);
  assert.deepEqual([of("streak").tier,of("streak").metric_value,of("streak").meta.run_start,of("streak").meta.run_end],
    [2,16,weekDay(4,5).slice(0,10),weekDay(2,6).slice(0,10)]);
  assert.deepEqual([of("weekend_warrior").tier,of("weekend_warrior").metric_value],[1,6]);
  assert.deepEqual([of("momentum").tier,Math.round(of("momentum").metric_value),of("momentum").meta.week],[2,10,weekDay(2,0).slice(0,10)]);
  assert.deepEqual([of("polyglot").tier,of("polyglot").metric_value,of("polyglot").meta.favorite_model],[1,5,fresh[0]]);
  assert.deepEqual([of("trendsetter").tier,of("trendsetter").metric_value],[1,2]);
  assert.deepEqual([of("multitool").tier,of("multitool").metric_value],[1,2]);
  assert.deepEqual([of("veteran").tier,of("veteran").metric_value>=49,of("veteran").metric_value<=55,of("veteran").meta.first_day],
    [1,true,true,weekDay(7,0).slice(0,10)]);
  // Each row carries what a dashboard needs to show it, and nothing it may work out itself.
  assert.deepEqual(Object.keys(of("streak")).sort(),
    ["achieved","id","lower_is_better","meta","metric_value","next_threshold","serials","thresholds","tier","updated_at"]);
  assert.deepEqual(of("streak").thresholds,[3,7,30,100]);
  assert.deepEqual([of("streak").lower_is_better,of("streak").next_threshold,of("podium").lower_is_better],[false,30,true]);
  // (As upstream's, the keys of `achieved` come in the order the database
  // keeps them, which is not the tiers': a dashboard reads them by name.)
  assert.deepEqual(sorted(Object.keys(of("streak").achieved)),sorted(["bronze","silver","gold","diamond"]));
  assert.deepEqual([Boolean(of("streak").achieved.bronze),Boolean(of("streak").achieved.silver),of("streak").achieved.gold,of("streak").achieved.diamond],
    [true,true,null,null]);
  // Who reached a tier is numbered, once each; a tier not reached has no number.
  const streaks=await Promise.all(players.map(play=>rowsOf(play.owner).then(list=>badge(list,"streak"))));
  assert.deepEqual(sorted(streaks.map(row=>row.serials.bronze)),[1,2,3,4,5]);
  assert.deepEqual(streaks.map(row=>row.serials.gold),[null,null,null,null,null]);
  // The place is the one the board gives, among everybody on it.
  for(const play of players) {
    const row=await mine(play.owner);
    const podium=badge(await rowsOf(play.owner),"podium");
    assert.deepEqual([podium.metric_value,podium.tier],[row.rank,tierOf(row.rank,podium.thresholds,true)]);
  }
  // Usage that arrives is in the badges by the next ask, as it is on the board.
  await upload(one.device,[usage(weekDay(2,3),10000000,{model:fresh[0]})]);
  const row=await mine(one.owner);
  const titan=badge(await rowsOf(one.owner),"token_titan");
  assert.deepEqual([titan.tier,titan.metric_value,row.total_tokens],[1,120011000,120011000]);
});

test("the board shows the best three of a user's badges and how many they have, and the pages keep the rest for their owner",async()=>{
  const owner=await instance.user({name:"Badged"});const device=await issue(owner,"Badged");
  // Three days of one past week, and a second tool on one of them.
  await upload(device,[
    usage(weekDay(1,0),60000000,{input_tokens:54000000,output_tokens:6000000}),usage(weekDay(1,1),60000000),usage(weekDay(1,2),60000000),
    usage(weekDay(1,1),1000,{source:"claude",model:"claude-sonnet-4-5"}),
  ]);
  // What is earned, as the database keeps it: the tier's order, then the catalog's.
  const me=await mine(owner);
  await fullBoard();
  const earned=["big_day","multitool","podium","streak","token_titan","wordsmith"];
  const kept=(await rowsOf(owner)).filter(row=>row.tier>=1);
  assert.deepEqual(sorted(kept.map(row=>row.id)),earned);
  // The entry shows the best three of them, by tier and then by the catalog's order.
  const best=kept.slice(0,3).map(row=>({id:row.id,tier:row.tier}));
  assert.equal(best.length,3);
  assert.deepEqual([me.badges,me.badge_count],[best,earned.length]);
  const entry=(await board()).data.entries.find(row=>row.user_id===owner);
  assert.deepEqual([entry.badges,entry.badge_count],[best,earned.length]);
  // The same on a board of one tool, short and in full.
  const ofTool=async query=>(await board(query)).data.entries.find(row=>row.user_id===owner);
  assert.deepEqual([(await ofTool("agent=codex")).badges,(await ofTool("agent=codex&tools=1")).badge_count],[best,earned.length]);
  assert.equal((await ofTool("agent=codex")).pro_active,false);
  // Their own view of their badges: every badge, the ones not earned included.
  // A badge with no value yet has no row at all: here trendsetter's, which
  // counts models used within a week of their debut.
  const own=await ownBadges(owner,owner);
  assert.equal(own.response.status,200,own.data.error);
  assert.deepEqual(Object.keys(own.data).sort(),["badges","badges_include_unearned","withheld"]);
  assert.deepEqual(own.data.withheld,[]);
  assert.deepEqual([own.data.badges_include_unearned,own.data.badges.map(row=>[row.id,row.tier>0])],
    [true,[...kept.map(row=>[row.id,true]),...["marathoner","weekend_warrior","polyglot","veteran"].map(id=>[id,false])]]);
  // A stranger's and an anonymous view of the page: the earned ones alone, and said so.
  const stranger=await instance.user();
  for(const caller of [stranger,undefined]) {
    const shown=await page(owner,"",caller);
    assert.equal(shown.response.status,200,shown.data.error);
    assert.deepEqual([shown.data.badges_include_unearned,shown.data.badges.map(row=>[row.id,row.tier])],[false,kept.map(row=>[row.id,row.tier])]);
  }
  // Their own page has all of them too.
  const ownPage=await page(owner,"",owner);
  assert.deepEqual([ownPage.data.badges_include_unearned,ownPage.data.badges.map(row=>row.id)],[true,own.data.badges.map(row=>row.id)]);
  // Nobody else may ask for a user's badge view.
  assert.equal((await ownBadges(owner,stranger)).response.status,403);
  assert.equal((await ownBadges(owner)).response.status,403);
  // An account with no usage has no badges to show, not an error.
  const idle=await instance.user();
  assert.deepEqual(await ownBadges(idle,idle).then(result=>[result.response.status,result.data]),[200,{badges:[],badges_include_unearned:true,withheld:[]}]);
});

test("a tier only moves up: usage that stops counting lowers no badge, and a place once reached stays the best",async()=>{
  // A board large enough for a place to be a badge, so that the badge of places is among them.
  await fullBoard();
  const owner=await instance.user();const kept=await issue(owner,"Kept");const retired=await issue(owner,"Retired");
  await upload(kept,[usage(fromToday(-1),1000000),usage(fromToday(-2),1000000),usage(fromToday(-3),1000000)]);
  await upload(retired,[usage(fromToday(-1),99000000)]);
  await upload(kept,[usage(fromToday(-2),1000,{source:"claude",model:"claude-sonnet-4-5"})]);
  await mine(owner);
  const before=await rowsOf(owner);
  assert.deepEqual([badge(before,"token_titan").tier,badge(before,"token_titan").metric_value,badge(before,"streak").tier,badge(before,"multitool").tier],
    [1,102001000,1,1]);
  // The device is retired: three days of a million are what is left of it.
  await instance.db.query("UPDATE tokentracker_devices SET revoked_at=clock_timestamp() WHERE id=$1",[retired.device_id]);
  // Nothing changed in the usage rows, so the badges are current until ten
  // quiet minutes have passed; then the next ask works them out again.
  assert.equal(badge(await rowsOf(owner),"token_titan").metric_value,102001000);
  await age();await mine(owner);
  const after=await rowsOf(owner);
  // The tier is earned for good, and the hour it was reached; the number is what is counted now.
  assert.deepEqual([badge(after,"token_titan").tier,badge(after,"token_titan").metric_value],[1,3001000]);
  assert.deepEqual([badge(after,"streak").tier,badge(after,"streak").metric_value,badge(after,"multitool").tier,badge(after,"multitool").metric_value],
    [1,3,1,2]);
  assert.deepEqual([badge(after,"streak").achieved.bronze,badge(after,"token_titan").achieved.bronze],
    [badge(before,"streak").achieved.bronze,badge(before,"token_titan").achieved.bronze]);
  // The place once reached is kept, though the account is lower on the board now.
  const place=badge(after,"podium");const me=await mine(owner);
  assert.deepEqual([place.tier,tierOf(place.metric_value,place.thresholds,true),place.metric_value<=me.rank],
    [badge(before,"podium").tier,badge(before,"podium").tier,true]);
});

test("the refresh runs when the usage has changed or when its last run is old: otherwise it answers at once",async()=>{
  const owner=await instance.user();
  // Somebody's board makes the badges current.
  await upload(await issue(owner,"Counter"),[usage(fromToday(-1),500)]);
  await board();
  const first=await state();
  // What it saw: so many usage rows, and no session states.
  assert.deepEqual(JSON.parse(first.usage).map(part=>part[0]>0),[true,false]);
  // Nothing changed: at once, and the last run is still the one before.
  assert.equal(await asServer("self_host_badges_refresh",[600]),0);
  assert.equal((await state()).refreshed_at.getTime(),first.refreshed_at.getTime());
  // Usage arrives: nothing runs by itself, and the next ask computes.
  await upload(await issue(owner,"Again"),[usage(fromToday(-2),500)]);
  assert.equal((await state()).refreshed_at.getTime(),first.refreshed_at.getTime());
  assert.ok(await asServer("self_host_badges_refresh",[600])>0);
  const second=await state();
  assert.ok(second.refreshed_at>first.refreshed_at);
  assert.equal(await asServer("self_host_badges_refresh",[600]),0);
  // Told that no age is quiet enough, it computes; made old, it computes.
  assert.ok(await asServer("self_host_badges_refresh",[0])>0);
  assert.equal(await asServer("self_host_badges_refresh",[600]),0);
  await age();
  assert.ok(await asServer("self_host_badges_refresh",[600])>0);
  assert.equal(await asServer("self_host_badges_refresh",[600]),0);
});

test("the place a badge keeps is the one on the board as it stands, among the users on it",async()=>{
  // A board large enough for a place to be a badge, so that the badge of places is among them.
  await fullBoard();
  const first=await player([usage(fromToday(-1),300)]);
  const second=await player([usage(fromToday(-1),200,{source:"claude",model:"claude-sonnet-4-5"})]);
  const third=await player([usage(fromToday(-1),100)]);
  const users=[first,second,third];
  // The place on the board for each, and the place each one's badge keeps.
  const places=async()=>(await Promise.all(users.map(play=>rowsOf(play.owner)))).map(rows=>badge(rows,"podium").metric_value);
  const ranks=await Promise.all(users.map(play=>mine(play.owner).then(row=>row.rank)));
  assert.ok(ranks[0]<ranks[1]&&ranks[1]<ranks[2]);
  assert.deepEqual(await places(),ranks);
  // The second leaves the board: the third moves up to their place, and the
  // one who left keeps the best they had.
  await turn(second.owner,{enabled:false});
  await age();
  const [firstRank,thirdRank]=await Promise.all([mine(first.owner),mine(third.owner)].map(ask=>ask.then(row=>row.rank)));
  assert.equal(thirdRank,ranks[2]-1);
  assert.deepEqual(await places(),[firstRank,ranks[1],thirdRank]);
  // Back on: where their tokens put them, and no worse for the one who moved up.
  await turn(second.owner,{enabled:true});
  await age();
  const again=await Promise.all(users.map(play=>mine(play.owner).then(row=>row.rank)));
  assert.deepEqual(again,[firstRank,ranks[1],ranks[2]]);
  assert.deepEqual(await places(),[firstRank,ranks[1],thirdRank]);
});

test("the board counts as it always counted, so the badges count the same rows",async()=>{
  const owner=await instance.user({name:"Many devices"});
  const laptop=await issue(owner,"Laptop");const again=await issue(owner,"Laptop again");const retired=await issue(owner,"Retired");
  // Usage read from a provider's account is the same on every device that synced it.
  const account=usage(fromToday(-1),70000000,{source:"cursor",model:"grok-code"});
  await upload(laptop,[account,usage(fromToday(-1),30000000)]);
  await upload(again,[usage(fromToday(-1),25000000)]);
  // One machine registered as two devices keeps one row an hour: the larger.
  await instance.db.query("INSERT INTO tokentracker_device_machine(device_id,machine_cluster_id) VALUES($1,'one-machine'),($2,'one-machine')",
    [laptop.device_id,again.device_id]);
  const titan=async()=>badge(await rowsOf(owner),"token_titan").metric_value;
  assert.deepEqual([(await mine(owner)).total_tokens,await titan()],[100000000,100000000]);
  // A device counts while it is live, and stops once it is retired. Retiring
  // it changes no usage row: the badges catch up when ten quiet minutes pass.
  await upload(retired,[usage(fromToday(-1),500000000)]);
  assert.deepEqual([(await mine(owner)).total_tokens,await titan()],[600000000,600000000]);
  await instance.db.query("UPDATE tokentracker_devices SET revoked_at=clock_timestamp() WHERE id=$1",[retired.device_id]);
  await age();
  assert.deepEqual([(await mine(owner)).total_tokens,await titan()],[100000000,100000000]);
  // A provider's sessions are an account's too, wherever they were read.
  await instance.db.query(`INSERT INTO tokentracker_account_session_states(user_id,source,session_id,model,bucket_start,
    input_tokens,output_tokens,cached_input_tokens,cache_creation_input_tokens,reasoning_output_tokens,total_tokens,snapshot_verified_at)
    VALUES($1,'trae-cn','session-1','trae-model',$2,40000000,0,0,0,0,40000000,now())`,[owner,fromToday(-1)]);
  assert.deepEqual([(await mine(owner)).total_tokens,await titan()],[140000000,140000000]);
});

test("the two functions are built with the bundle, read the badges by name, and carry no threshold",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-usage-badges-build-"));
  try {
    const built=await buildFunctions(directory);
    assert.equal(built.functions.length,24);
    const [list,profile]=await Promise.all(["tokentracker-leaderboard","tokentracker-leaderboard-profile"]
      .map(slug=>fs.readFile(path.join(directory,slug+".js"),"utf8")));
    // Each makes the badges current, then reads what it shows: the list the
    // best three of a page's users, the profile all of one user's.
    assert.match(list,/"self_host_badges_refresh"/);
    assert.match(list,/"user_badges_compact"/);
    assert.match(profile,/"self_host_badges_refresh"/);
    assert.match(profile,/"user_badges_full"/);
    for(const code of [list,profile]) {
      for(const literal of ["100000000000","10000000000","thresholds: [","tokentracker_leaderboard_snapshots"]) assert.ok(!code.includes(literal),"the built function carries "+literal);
    }
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});

test("a function deployed ahead of its step shows no badges, and the board and the pages open all the same",async()=>{
  const play=await player([usage(fromToday(-1),50000000)]);const owner=play.owner;
  const before=await mine(owner);
  assert.ok(before.badge_count>0);
  const parts=[["user_badges_compact","uuid[]"],["user_badges_full","uuid, boolean"],["self_host_badges_refresh","integer"]];
  for(const [name,args] of parts) await instance.db.query(`ALTER FUNCTION public.${name}(${args}) RENAME TO ${name}_away`);
  try {
    const still=await mine(owner);
    assert.deepEqual([still.total_tokens,still.badges,still.badge_count],[50000000,[],0]);
    assert.deepEqual(await ownBadges(owner,owner).then(result=>[result.response.status,result.data]),[200,{badges:[],badges_include_unearned:true,withheld:[]}]);
    const shown=await page(owner);
    assert.deepEqual([shown.response.status,shown.data.badges,shown.data.badges_include_unearned],[200,[],false]);
    assert.equal((await ownBadges(owner,await instance.user())).response.status,403);
    assert.equal((await page(owner)).response.status,200);
  } finally {
    for(const [name,args] of parts) await instance.db.query(`ALTER FUNCTION public.${name}_away(${args}) RENAME TO ${name}`);
  }
  assert.deepEqual((await mine(owner)).badges,before.badges);
});
