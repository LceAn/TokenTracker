const test=require("node:test");
const assert=require("node:assert/strict");
const {createHash,randomUUID}=require("node:crypto");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {platform,fixture}=require("./helpers/self-host-fixture.cjs");
const {install}=require("../../server/self-host/install.cjs");
const {buildFunctions}=require("../../server/self-host/build-functions.cjs");
const manifest=require("../../server/self-host/manifest.cjs");
let instance;
test.before(async()=>{instance=await fixture();});
test.after(async()=>{await instance?.close();});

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
// The switch, asked for a change: the whole answer, to read its status by.
const ask=(caller,body)=>instance.request(SWITCH,body,caller);
const worn=async owner=>{
  const result=await get(SWITCH,undefined,owner);
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
const columns=async db=>(await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='tokentracker_user_settings' ORDER BY ordinal_position"))
  .rows.map(row=>row.column_name);
const installations=async db=>(await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n;
// What the two steps' functions read, read the same way: as the server role, by name.
const asServer=(db,name,args=[])=>db.transaction(async tx=>{
  await tx.exec("SET LOCAL ROLE project_admin");
  return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
});
// How many a board must hold for the badge of places to be given: the catalog's lowest threshold for it, read as the database keeps it.
const placeNeeds=async()=>Number((await instance.db.query("SELECT bronze FROM tokentracker_badge_catalog WHERE badge_id='podium'")).rows[0].bronze);

test("the step is appended after the usage badges', and an instance that had the twenty gains it without touching the rest",async()=>{
  const db=await platform();
  try {
    const all=manifest.steps();
    const at=all.findIndex(step=>step.id===STEP);
    assert.equal(all[at-1].id,"20-self-host-usage-badges");
    // What the earlier installer left: its twenty steps, each run once and
    // recorded by its checksum.
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,at)) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",
        [step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    // A user of that instance who already said how the board shows them: a row as step 17 made it.
    const owner=randomUUID();
    await db.query("INSERT INTO auth.users(id,email,profile) VALUES($1,'ada@older.example','{\"name\":\"\"}')",[owner]);
    await db.query("INSERT INTO tokentracker_user_settings(user_id,leaderboard_public,display_name) VALUES($1,true,'Ada')",[owner]);
    assert.ok(!(await columns(db)).includes("badge_title"));
    // The next run of the installer adds the step it lacks and touches none
    // of the others: a changed one would stop it.
    await install(db);
    assert.equal(await installations(db),all.length);
    assert.deepEqual(await columns(db),["user_id","leaderboard_public","leaderboard_anonymous","display_name","github_url",
      "show_github_url","updated_at","badge_title","showcase"]);
    // The row is as it was, and says that its user wears nothing.
    assert.deepEqual((await db.query("SELECT leaderboard_public,display_name,badge_title,showcase::text AS showcase FROM tokentracker_user_settings WHERE user_id=$1",[owner])).rows[0],
      {leaderboard_public:true,display_name:"Ada",badge_title:null,showcase:"[]"});
    // The board's read of a user who wears none is as it was — no key for a
    // title — and the read of what is worn is one row, saying nothing.
    const [user]=await asServer(db,"self_host_leaderboard_users",[[owner]]);
    assert.equal(user.display_name,"Ada");
    assert.ok(!("badge_title" in user));
    assert.deepEqual(await asServer(db,"self_host_badge_profile",[owner]),{badge_title:null,showcase:[]});
    // A user who never saved anything is read the same way.
    const silent=randomUUID();
    await db.query("INSERT INTO auth.users(id,email,profile) VALUES($1,'no-row@older.example','{\"name\":\"\"}')",[silent]);
    assert.deepEqual(await asServer(db,"self_host_badge_profile",[silent]),{badge_title:null,showcase:[]});
    // Nothing of it is open to a client role: the two functions, and the two
    // columns beside the rest of the row. The server role reads and writes.
    const rights=(await db.query(`SELECT
      has_function_privilege('anon','public.self_host_badge_profile(uuid)','EXECUTE') AS anon_read,
      has_function_privilege('anon','public.self_host_badge_profile_save(uuid,text,text[])','EXECUTE') AS anon_save,
      has_function_privilege('authenticated','public.self_host_badge_profile(uuid)','EXECUTE') AS user_read,
      has_function_privilege('authenticated','public.self_host_badge_profile_save(uuid,text,text[])','EXECUTE') AS user_save,
      has_function_privilege('project_admin','public.self_host_badge_profile(uuid)','EXECUTE') AS server_read,
      has_function_privilege('project_admin','public.self_host_badge_profile_save(uuid,text,text[])','EXECUTE') AS server_save,
      has_column_privilege('authenticated','public.tokentracker_user_settings','showcase','SELECT') AS user_column,
      (SELECT relrowsecurity FROM pg_class WHERE oid='public.tokentracker_user_settings'::regclass) AS rls`)).rows[0];
    assert.deepEqual(rights,{anon_read:false,anon_save:false,user_read:false,user_save:false,server_read:true,server_save:true,user_column:false,rls:true});
    // The installer has nothing left to do.
    await install(db);
    assert.equal(await installations(db),all.length);
  } finally {await db.close();}
});

test("the step's file carries no threshold of the cloud's, and the board's read keeps what it said",async()=>{
  const step=manifest.steps().find(step=>step.id===STEP);
  // Step 17's read of a user, as it was: everything it answered is answered here too, in the same words.
  const before=manifest.steps().find(step=>step.id==="17-self-host-leaderboard").sql;
  const readOf=sql=>sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.self_host_leaderboard_users("));
  for(const line of [
    "COALESCE(s.leaderboard_public, true) AS leaderboard_public,",
    "COALESCE(s.leaderboard_anonymous, false) AS leaderboard_anonymous,",
    "s.github_url,",
    "COALESCE(s.show_github_url, false) AS show_github_url,",
    "p.display_name, p.avatar_url",
    "FROM unnest(p_user_ids) WITH ORDINALITY AS u(user_id, ord)",
    "JOIN public.tokentracker_user_profiles p ON p.user_id = u.user_id",
    "LEFT JOIN public.tokentracker_user_settings s ON s.user_id = u.user_id",
  ]) {
    assert.ok(readOf(before).includes(line),line);
    assert.ok(readOf(step.sql).includes(line),line);
  }
  // The size of a showcase is this step's own rule, and nothing in its code is
  // a number to compare usage with. The catalog of thresholds is read — its
  // lowest for the badge of places, the number of users a board must hold —
  // and never written.
  const code=step.sql.replace(/--[^\n]*/g,"");
  for(const literal of ["100000000000","10000000000","100000000","thresholds"]) assert.ok(!code.includes(literal),literal);
  assert.ok(!/INTO public\.tokentracker_badge_catalog|UPDATE public\.tokentracker_badge_catalog/.test(code),"the catalog is not written");
  assert.match(code,/SELECT c\.bronze INTO v_needed\s+FROM public\.tokentracker_badge_catalog c\s+WHERE c\.badge_id = 'podium' AND c\.lower_is_better/);
  assert.equal(step.sql.split("v_count > 6").length,2);
  // The page goes by the same number for how many a showcase holds: it stops offering before the instance would refuse.
  const { SHOWCASE_MAX } = await import(pathToFileURL(path.join(manifest.root, "dashboard/src/lib/badge-profile.js")).href);
  assert.equal(Number(/v_count > (\d+)/.exec(step.sql)[1]), SHOWCASE_MAX);
});

test("a title and a showcase are badges the user holds and nothing else: the database decides, and a refusal writes nothing",async()=>{
  const owner=await instance.user({name:"Wearer"});const device=await issue(owner,"Wearer");
  // Four days in a row on two tools, one of them a big day: streak, multitool
  // and big_day are held by these rows; marathoner, at seven days, is not.
  const days=[usage(fromToday(-1),60000000),usage(fromToday(-2),1000),usage(fromToday(-3),1000),
    usage(fromToday(-4),500,{source:"claude",model:"claude-sonnet-4-5"})];
  await upload(device,days);
  // Nobody has asked for the badges when the first title is asked for: they
  // are made current before anything is decided, as a badge view does.
  const first=await ask(owner,{badge_title:"streak"});
  assert.deepEqual([first.response.status,first.data.badge_title,first.data.showcase],[200,{id:"streak",tier:1},[]]);
  assert.deepEqual([first.data.updated_at,first.data.enabled,first.data.anonymous],[first.data.updated_at,undefined,undefined],
    "an answer says what was asked for, as upstream's does");
  // What is not held is not worn: a badge the user is short of, and an id that
  // is no badge. The database refuses each, in one word for both, and the
  // title worn stays.
  for(const badge_title of ["marathoner","no_such_badge"]) {
    const refused=await ask(owner,{badge_title});
    assert.deepEqual([refused.response.status,refused.data.code,refused.data.error],[400,"badge_not_held","badge_title: a title is a badge its user holds"],
      "badge_title: "+JSON.stringify(badge_title));
  }
  // A number, or a badge sent as an object, is not an id at all: refused before the database is asked.
  for(const badge_title of [7,{id:"big_day"}]) {
    const refused=await ask(owner,{badge_title});
    assert.deepEqual([refused.response.status,refused.data.code],[400,"badge_not_held"],"badge_title: "+JSON.stringify(badge_title));
  }
  assert.equal((await worn(owner)).badge_title.id,"streak");
  // The showcase: badges the user holds, each once — the second time is not
  // kept — and in the order sent. One the user is short of refuses the whole list.
  const twice=await ask(owner,{showcase:["streak","multitool","streak"]});
  assert.deepEqual([twice.response.status,twice.data.showcase.map(badge=>badge.id)],[200,["streak","multitool"]]);
  for(const showcase of [["multitool","marathoner"],["no_such_badge"],"streak",[1],null,7]) {
    const refused=await ask(owner,{showcase});
    assert.deepEqual([refused.response.status,refused.data.code],[400,"showcase_not_held"],"showcase: "+JSON.stringify(showcase));
  }
  assert.deepEqual((await worn(owner)).showcase.map(badge=>badge.id),["streak","multitool"]);
  // One field sent alone leaves the other as it is.
  const shown=await ask(owner,{badge_title:"big_day"});
  assert.deepEqual([shown.data.badge_title,shown.data.showcase.map(badge=>badge.id)],[{id:"big_day",tier:1},["streak","multitool"]]);
  const led=await ask(owner,{showcase:["multitool"]});
  assert.deepEqual([led.data.badge_title,led.data.showcase],[{id:"big_day",tier:1},[{id:"multitool",tier:1}]]);
  // At most six. Badges nobody's usage earned yet, put as the database keeps them, so that there are enough to fill it.
  await instance.db.query(`INSERT INTO tokentracker_user_badges AS badge(user_id,badge_id,tier,metric_value)
    VALUES ($1,'wordsmith',1,0),($1,'weekend_warrior',1,0),($1,'polyglot',1,0),($1,'trendsetter',1,0),
           ($1,'veteran',1,0),($1,'podium',1,1),($1,'token_titan',1,0)
    ON CONFLICT (user_id,badge_id) DO UPDATE SET tier = GREATEST(badge.tier,EXCLUDED.tier)`,[owner]);
  const seven=["streak","multitool","big_day","wordsmith","polyglot","veteran","podium"];
  assert.deepEqual(await ask(owner,{showcase:seven}).then(refused=>[refused.response.status,refused.data.code,refused.data.error]),
    [400,"showcase_not_held","showcase: at most six badges its user holds, each once"]);
  const six=await ask(owner,{showcase:seven.slice(0,6)});
  assert.deepEqual([six.response.status,six.data.showcase.length],[200,6]);
  // None, asked for each way: a null title, an empty title and an empty list.
  assert.deepEqual(await ask(owner,{badge_title:null}).then(cleared=>cleared.data.badge_title),null);
  assert.deepEqual(await ask(owner,{badge_title:""}).then(cleared=>cleared.data.badge_title),null);
  assert.deepEqual(await ask(owner,{showcase:[]}).then(cleared=>[cleared.data.badge_title,cleared.data.showcase]),[null,[]]);
  // Both at once, with what upstream keeps beside them.
  const both=await ask(owner,{anonymous:true,badge_title:"streak",showcase:["multitool","big_day"]});
  assert.deepEqual([both.response.status,both.data.anonymous,both.data.badge_title,both.data.showcase.map(badge=>badge.id)],
    [200,true,{id:"streak",tier:1},["multitool","big_day"]]);
  const read=await worn(owner);
  assert.deepEqual([read.anonymous,read.badge_title,read.showcase.map(badge=>badge.id)],[true,{id:"streak",tier:1},["multitool","big_day"]]);
  await ask(owner,{anonymous:false});
  // A change upstream refuses saves no title either: its word comes first.
  const invalid=await ask(owner,{github_url:"https://example.test/not-github",badge_title:"big_day"});
  assert.deepEqual([invalid.response.status,invalid.data.error],[400,"Invalid GitHub URL. Use https://github.com/<username> or a bare username."]);
  assert.equal((await worn(owner)).badge_title.id,"streak");
  // An ask with nothing of the two in it is answered as it always was, and changes neither.
  const plain=await ask(owner,{enabled:false});
  assert.deepEqual([plain.response.status,Object.keys(plain.data).sort()],[200,["enabled","updated_at"]]);
  assert.equal((await worn(owner)).badge_title.id,"streak");
  const nothing=await ask(owner,{});
  assert.deepEqual(Object.keys(nothing.data),["updated_at"]);
  // Only a token's own user wears anything. Another account's token is that
  // account's: it holds nothing here, and wears nothing.
  const stranger=await instance.user();
  assert.deepEqual(await ask(stranger,{badge_title:"streak"}).then(refused=>[refused.response.status,refused.data.code]),[400,"badge_not_held"]);
  assert.deepEqual(await worn(stranger).then(read=>[read.badge_title,read.showcase]),[null,[]]);
  assert.equal((await worn(owner)).badge_title.id,"streak");
  assert.equal((await ask(undefined,{badge_title:"streak"})).response.status,401);
  assert.equal((await ask("not-a-token",{badge_title:"streak"})).response.status,401);
  // What is kept is the badge's id and the list, in the row the switch always wrote.
  const stored=(await instance.db.query("SELECT badge_title,showcase::text AS showcase,leaderboard_public FROM tokentracker_user_settings WHERE user_id=$1",[owner])).rows[0];
  assert.deepEqual(stored,{badge_title:"streak",showcase:'["multitool", "big_day"]',leaderboard_public:false});
});

test("the board and a profile show the title a user wears at the tier it is held at, and the profile leads with the showcase",async()=>{
  const play=await player([usage(fromToday(-1),1000),usage(fromToday(-2),1000,{source:"claude",model:"claude-sonnet-4-5"}),
    usage(fromToday(-3),1000),usage(fromToday(-4),1000)]);
  const owner=play.owner;
  await mine(owner);
  await ask(owner,{badge_title:"streak",showcase:["multitool","streak"]});
  // The list: the user's own row, the row everybody sees, and a board of one tool, short and in full.
  assert.deepEqual((await mine(owner)).badge_title,{id:"streak",tier:1});
  const everyone=(await board()).data.entries.find(row=>row.user_id===owner);
  assert.deepEqual([everyone.badge_title,everyone.is_anonymous],[{id:"streak",tier:1},false]);
  const ofTool=async query=>(await board(query)).data.entries.find(row=>row.user_id===owner);
  assert.deepEqual([(await ofTool("agent=codex")).badge_title,(await ofTool("agent=codex&tools=1")).badge_title],
    [{id:"streak",tier:1},{id:"streak",tier:1}]);
  // A user who wears none is shown none.
  const bare=await player([usage(fromToday(-1),1000)]);
  assert.equal((await mine(bare.owner)).badge_title,null);
  assert.equal((await board()).data.entries.find(row=>row.user_id===bare.owner).badge_title,null);
  // The tier is the one the badge is held at, read again with every ask: four
  // more days make the streak a week, and the title is silver by the ask after
  // the one that made the badges current.
  await upload(play.device,[usage(fromToday(-5),1000),usage(fromToday(-6),1000),usage(fromToday(-7),1000),usage(fromToday(-8),1000,{source:"claude",model:"claude-sonnet-4-5"})]);
  await mine(owner);
  assert.deepEqual((await mine(owner)).badge_title,{id:"streak",tier:2});
  // Without a name the title stays: it is a badge, not a name.
  await ask(owner,{anonymous:true});
  const masked=(await board()).data.entries.find(row=>row.user_id===owner);
  assert.deepEqual([masked.display_name,masked.is_anonymous,masked.badge_title],["Anonymous",true,{id:"streak",tier:2}]);
  // The profile: the title beside the name, and the showcase by id, in the
  // order chosen, each among the badges the page shows. The same for a stranger.
  for(const caller of [owner,await instance.user(),undefined]) {
    const shown=await page(owner,"",caller);
    assert.equal(shown.response.status,200,shown.data.error);
    assert.deepEqual([shown.data.user.display_name,shown.data.user.badge_title,shown.data.showcase],["Anonymous",{id:"streak",tier:2},["multitool","streak"]]);
    const held=shown.data.badges.filter(badge=>badge.tier>=1).map(badge=>badge.id);
    assert.ok(shown.data.showcase.every(id=>held.includes(id)),"each of the showcase is a badge the page shows");
  }
  // A user who wears none has an empty list; the user's own badge view is as it was.
  assert.deepEqual([bare.owner&&(await page(bare.owner)).data.showcase,(await page(bare.owner)).data.user.badge_title],[[],null]);
  const own=await page(owner,"view=badges",owner);
  assert.deepEqual(Object.keys(own.data).sort(),["badges","badges_include_unearned","withheld"]);
  // The badge of places is withheld on a board of a few (step 21): said so, with what the board has to hold.
  assert.deepEqual(own.data.withheld,[{id:"podium",minimum_users:await placeNeeds()}]);
  // Off the board, the page — title and showcase with it — is the owner's alone.
  await ask(owner,{enabled:false});
  assert.equal((await page(owner)).response.status,404);
  assert.equal((await page(owner,"",owner)).data.user.badge_title.id,"streak");
  assert.equal((await board()).data.entries.some(row=>row.user_id===owner),false);
});

test("the functions deployed ahead of the step answer as they did: no title is shown, none is saved, and the rest is as before",async()=>{
  const play=await player([usage(fromToday(-1),60000000)]);
  const owner=play.owner;
  await mine(owner);
  // What an instance has before the step: the two functions are not there,
  // and the board reads a user as step 17 wrote it.
  await instance.db.query("ALTER FUNCTION public.self_host_badge_profile(uuid) RENAME TO self_host_badge_profile_away");
  await instance.db.query("ALTER FUNCTION public.self_host_badge_profile_save(uuid,text,text[]) RENAME TO self_host_badge_profile_save_away");
  await instance.db.exec(manifest.steps().find(step=>step.id==="17-self-host-leaderboard").sql);
  try {
    const read=await worn(owner);
    assert.deepEqual(Object.keys(read).sort(),["anonymous","display_name","enabled","github_url","share_token","show_github_url","updated_at"]);
    assert.equal(read.enabled,true);
    const refused=await ask(owner,{badge_title:"big_day",showcase:["big_day"]});
    assert.deepEqual([refused.response.status,refused.data.code],[400,"unsupported"]);
    const plain=await ask(owner,{anonymous:true});
    assert.deepEqual([plain.response.status,plain.data.anonymous],[200,true]);
    assert.equal((await worn(owner)).anonymous,true);
    const mineBefore=await mine(owner);
    assert.equal(mineBefore.badge_title,null);
    const shown=await page(owner);
    assert.deepEqual([shown.response.status,shown.data.user.badge_title,shown.data.showcase],[200,null,[]]);
  } finally {
    // The step, run again as the installer would not: everything is back.
    await instance.db.exec(manifest.steps().find(step=>step.id===STEP).sql);
    await instance.db.query("DROP FUNCTION public.self_host_badge_profile_away(uuid)");
    await instance.db.query("DROP FUNCTION public.self_host_badge_profile_save_away(uuid,text,text[])");
    await ask(owner,{anonymous:false});
  }
  const title=await ask(owner,{badge_title:"big_day"});
  assert.deepEqual([title.response.status,title.data.badge_title],[200,{id:"big_day",tier:1}]);
  assert.deepEqual((await page(owner)).data.user.badge_title,{id:"big_day",tier:1});
  assert.deepEqual((await mine(owner)).badge_title,{id:"big_day",tier:1});
});

test("the switch is built from upstream's whole function and the bundle's handler around it, and the board's two read what is worn",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-badge-profile-build-"));
  try {
    const built=await buildFunctions(directory);
    assert.equal(built.functions.length,23);
    const [switcher,list,profile]=await Promise.all([SWITCH,BOARD,PAGE].map(slug=>fs.readFile(path.join(directory,slug+".js"),"utf8")));
    // Upstream's handler is in whole, once, under another name; the bundle's is the entry and calls it first.
    assert.match(switcher,/async function upstreamHandler\(req\) \{/);
    assert.equal(switcher.split("async function upstreamHandler(req)").length,2);
    assert.match(switcher,/Invalid GitHub URL\. Use https:\/\/github\.com/);
    assert.match(switcher,/verifiedUserIdFromJwt\(token\)/);
    // What the three read and write is by name, and nothing of it is a threshold.
    assert.match(switcher,/"self_host_badge_profile"/);
    assert.match(switcher,/"self_host_badge_profile_save"/);
    assert.match(switcher,/"self_host_badges_refresh"/);
    assert.match(list,/self_host_leaderboard_users/);
    assert.match(profile,/self_host_leaderboard_users/);
    assert.match(profile,/"self_host_badge_profile"/);
    for(const code of [switcher,list,profile]) {
      for(const literal of ["100000000000","10000000000","thresholds: [","tokentracker_leaderboard_snapshots"]) assert.ok(!code.includes(literal),"the built function carries "+literal);
    }
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
