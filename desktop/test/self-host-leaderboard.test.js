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

const SWITCH="tokentracker-public-visibility",BOARD="tokentracker-leaderboard",PAGE="tokentracker-leaderboard-profile";
// The board and its pages go by the clock. Every test that asks them gets a
// clock of its own, the Wednesday after the one before, so that a test's week
// holds the test's own users alone.
let today=new Date("2026-10-07T12:00:00Z");
const setClock=t=>{today=new Date(today.getTime()+7*24*60*60*1000);t.mock.timers.enable({apis:["Date"],now:today});};
// A day of the test's clock, as the functions take them: -2 is the Monday of its week.
const day=offset=>new Date(new Date(today.getTime()).setUTCDate(today.getUTCDate()+offset)).toISOString().slice(0,10);
const issue=async(owner,name)=>{
  const result=await instance.request("tokentracker-device-token-issue",{device_name:name,platform:"test",machine_id:randomUUID()},owner);
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
const usage=(tokens,over={})=>({hour_start:day(-2)+"T12:00:00Z",source:"codex",model:"gpt-6",input_tokens:tokens,
  output_tokens:0,cached_input_tokens:0,cache_creation_input_tokens:0,reasoning_output_tokens:0,total_tokens:tokens,
  billable_total_tokens:tokens,total_cost_usd:0,conversation_count:1,...over});
const upload=async(device,rows)=>{
  const result=await instance.request("tokentracker-ingest",{buckets:rows},device.token);
  assert.equal(result.response.status,200,result.data.error);
};
// An account with a device of its own and as many tokens on it, in the week.
const player=async(tokens,over={},account={})=>{
  const owner=await instance.user(account);const device=await issue(owner,account.name||"Player");
  await upload(device,[usage(tokens,over)]);return {owner,device};
};
const get=(slug,query,caller)=>instance.request(slug+(query?"?"+query:""),undefined,caller);
const board=(query="period=week",caller)=>get(BOARD,query,caller);
const listed=async query=>(await board(query)).data.entries.map(entry=>entry.user_id);
const page=(userId,query="",caller)=>get(PAGE,"user_id="+userId+(query?"&"+query:""),caller);
const turn=async(caller,body)=>{
  const result=await instance.request(SWITCH,body,caller);assert.equal(result.response.status,200,result.data.error);return result.data;
};
// How many a board must hold for the badge of places to be given (step 21): the catalog's lowest threshold for it, read as the database keeps it.
const placeNeeds=async()=>Number((await instance.db.query("SELECT bronze FROM tokentracker_badge_catalog WHERE badge_id='podium'")).rows[0].bronze);

test("the switch reads a user as on the board until they turn it off, and answers their own token alone",async()=>{
  const ada=await instance.user({name:"Ada Lovelace",email:"ada@analytical.example"});
  const grace=await instance.user({email:"grace.hopper@navy.example"});
  const read=caller=>instance.request(SWITCH,undefined,caller);
  // Nothing has been written for a new account. The board is public by default, so that reads as on.
  // What the user wears of their badges is in the answer too (step 21): nothing yet.
  const first=await read(ada);
  assert.equal(first.response.status,200,first.data.error);
  assert.deepEqual(Object.keys(first.data).sort(),["anonymous","badge_title","display_name","enabled","github_url","share_token","show_github_url","showcase","updated_at"]);
  assert.deepEqual(first.data,{enabled:true,anonymous:false,share_token:null,updated_at:null,display_name:"Ada Lovelace",github_url:null,show_github_url:false,badge_title:null,showcase:[]});
  // An account without a name of its own goes by the first part of its address.
  assert.equal((await read(grace)).data.display_name,"grace.hopper");
  // Only a token's own signed-in user gets an answer, or a change.
  assert.equal((await read()).response.status,401);
  assert.equal((await read("not-a-token")).response.status,401);
  assert.equal((await instance.request(SWITCH,{enabled:false},ada.slice(0,-3)+"xxx")).response.status,401);
  assert.equal((await instance.request(SWITCH,{enabled:false},instance.token(ada,"authenticated",1))).response.status,401);
  const put=await fetch(instance.base+"/functions/"+SWITCH,{method:"PUT",headers:{Authorization:"Bearer "+instance.token(ada)}});
  assert.equal(put.status,405);
  const stored=async user=>(await instance.db.query("SELECT leaderboard_public,leaderboard_anonymous FROM tokentracker_user_settings WHERE user_id=$1",[user])).rows[0];
  // Off: the one row that says so is the user's own.
  const off=await turn(ada,{enabled:false});
  assert.deepEqual(Object.keys(off).sort(),["enabled","updated_at"]);assert.equal(off.enabled,false);
  assert.equal((await read(ada)).data.enabled,false);
  assert.deepEqual(await stored(ada),{leaderboard_public:false,leaderboard_anonymous:false});
  assert.equal(await stored(grace),undefined,"nobody else's choice is written");
  // On again: the row stays, and says so.
  await turn(ada,{enabled:true});
  assert.equal((await read(ada)).data.enabled,true);
  // A name of one's own, a link to show with it, and going without a name.
  const saved=await turn(ada,{anonymous:true,display_name:"  Countess of Lovelace  ",github_url:"@ada",show_github_url:true});
  assert.deepEqual(saved,{updated_at:saved.updated_at,anonymous:true,display_name:"Countess of Lovelace",github_url:"https://github.com/ada",show_github_url:true});
  const shown=(await read(ada)).data;
  assert.deepEqual([shown.anonymous,shown.display_name,shown.github_url,shown.show_github_url,shown.enabled],
    [true,"Countess of Lovelace","https://github.com/ada",true,true]);
  // A link that is not a GitHub profile page is refused, and changes nothing.
  const refused=await instance.request(SWITCH,{github_url:"https://example.test/ada"},ada);
  assert.equal(refused.response.status,400);assert.match(refused.data.error,/Invalid GitHub URL/);
  assert.equal((await read(ada)).data.github_url,"https://github.com/ada");
  // An ask with nothing to save writes no row.
  const nothing=await turn(grace,{});
  assert.deepEqual(Object.keys(nothing),["updated_at"]);
  assert.equal(await stored(grace),undefined);
});

test("the board ranks an instance's users by their tokens, and has the public ones on it by default",async t=>{
  setClock(t);
  const gold=await player(300,{},{name:"Gold"});
  const silver=await player(200,{source:"claude",model:"claude-sonnet-4-5"},{name:"Silver"});
  const bronze=await player(100,{hour_start:day(-7)+"T12:00:00Z"},{name:"Bronze"});
  const lastMonth=await player(50,{hour_start:day(-20)+"T12:00:00Z"},{name:"Last month"});
  const result=await board();
  assert.equal(result.response.status,200,result.data.error);
  assert.equal(result.response.headers.get("cache-control"),"no-store, no-cache, must-revalidate, max-age=0");
  const [top,second]=result.data.entries;
  assert.deepEqual(result.data.entries.map(entry=>[entry.user_id,entry.rank,entry.total_tokens,entry.display_name]),
    [[gold.owner,1,300,"Gold"],[silver.owner,2,200,"Silver"]]);
  // Each source's tokens are under the column the dashboard reads it from.
  assert.deepEqual([top.gpt_tokens,top.claude_tokens,top.cursor_tokens,top.other_tokens,top.estimated_cost_usd],[300,0,0,0,0]);
  assert.deepEqual([second.gpt_tokens,second.claude_tokens],[0,200]);
  // Each entry also says what each source had under its own name, and the board names every source on it.
  assert.deepEqual(top.by_source,{codex:300});
  assert.deepEqual(second.by_source,{claude:200});
  assert.deepEqual(result.data.sources,[{source:"codex",total_tokens:300},{source:"claude",total_tokens:200}]);
  // An entry's badges are the instance's own. With this much usage none is
  // earned: the place on the board would be one — first of four — but the
  // badge of places is given on a board of as many users as its lowest
  // threshold names, and this one holds four (step 21).
  assert.deepEqual([top.avatar_url,top.github_url,top.is_anonymous,top.is_public,top.is_me,top.badges,top.badge_count,top.pro_active],
    [null,null,false,true,false,[],0,false]);
  assert.deepEqual([top.period,top.from_day,top.to_day],["week",day(-2),day(0)]);
  assert.deepEqual([result.data.total_entries,result.data.total_pages,result.data.me,result.data.from,result.data.to,result.data.generated_at],
    [2,1,null,day(-2),day(0),today.toISOString()]);
  // A month holds the week before as well, and everything holds the month before. A period that is none of them is a week.
  const month=await board("period=month");
  assert.deepEqual(month.data.entries.map(entry=>[entry.user_id,entry.total_tokens,entry.rank]),
    [[gold.owner,300,1],[silver.owner,200,2],[bronze.owner,100,3]]);
  assert.deepEqual([month.data.entries[0].period,month.data.entries[0].from_day],["month",day(0).slice(0,7)+"-01"]);
  const total=await board("period=total");
  assert.deepEqual(total.data.entries.map(entry=>[entry.user_id,entry.total_tokens,entry.rank,entry.period,entry.from_day]),
    [[gold.owner,300,1,"total","1970-01-01"],[silver.owner,200,2,"total","1970-01-01"],
     [bronze.owner,100,3,"total","1970-01-01"],[lastMonth.owner,50,4,"total","1970-01-01"]]);
  assert.deepEqual((await board("period=year")).data.entries.map(entry=>entry.user_id),[gold.owner,silver.owner]);
  // Nobody has to be signed in to read it, and it answers nothing but a read.
  assert.equal((await fetch(instance.base+"/functions/"+BOARD,{method:"POST"})).status,405);
});

test("a signed-in user's row comes from wherever they are on the board, whichever page is asked for",async t=>{
  setClock(t);
  const twinA=await player(100,{},{name:"Twin A"});
  const twinB=await player(100,{hour_start:day(-1)+"T12:00:00Z"},{name:"Twin B"});
  const third=await player(60,{},{name:"Third"});
  const fourth=await player(40,{},{name:"Fourth"});
  // Users with the same tokens keep one order from one ask to the next: by their id.
  const twins=[twinA.owner,twinB.owner];
  assert.deepEqual((await board()).data.entries.slice(0,2).map(entry=>entry.user_id),[...twins].sort());
  const all=(await board()).data;
  assert.equal(all.total_entries,4);
  const first=await board("limit=2");
  assert.deepEqual([first.data.entries,first.data.total_entries,first.data.total_pages],[all.entries.slice(0,2),4,2]);
  const rest=await board("limit=2&offset=2");
  assert.deepEqual(rest.data.entries,all.entries.slice(2));
  // `me` is found off the page asked for too, and marks its own row wherever that is.
  const leader=all.entries[0].user_id;const last=all.entries[3].user_id;
  const far=await board("limit=1&offset=3&user_id="+leader);
  assert.deepEqual([far.data.entries.length,far.data.me.user_id,far.data.me.rank,far.data.entries[0].is_me],[1,leader,1,false]);
  const own=await board("limit=1&user_id="+last);
  assert.deepEqual([own.data.me.is_me,own.data.me.rank,own.data.entries[0].is_me],[true,4,false]);
  assert.equal((await board("userId="+leader)).data.me.user_id,leader,"by the name the dashboard's older builds send");
  // A user that is not on the board has no row of their own, whoever asks for them.
  assert.equal((await board("user_id="+randomUUID())).data.me,null);
  // A size or an offset that cannot be used is the page's own: twenty from the first.
  assert.deepEqual((await board("limit=0&offset=-5")).data.entries,all.entries);
  assert.equal((await board("limit=9999")).data.total_pages,1);
});

test("a user that turns the board off leaves it at once — no row, no me, not counted — and keeps a page for themselves",async t=>{
  setClock(t);
  const shy=await player(400,{},{name:"Shy"});
  const open=await player(100,{},{name:"Open"});
  assert.deepEqual(await listed(),[shy.owner,open.owner]);
  await turn(shy.owner,{enabled:false});
  const after=await board();
  assert.deepEqual(after.data.entries.map(entry=>[entry.user_id,entry.rank]),[[open.owner,1]]);
  assert.equal(after.data.total_entries,1);
  assert.equal((await board("user_id="+shy.owner)).data.me,null);
  assert.ok(!(await listed("period=total")).includes(shy.owner),"not on the other boards either");
  // Their page is closed to everybody but themselves, and shows them no place while they are off.
  assert.equal((await page(shy.owner,"period=week",open.owner)).response.status,404);
  assert.equal((await page(shy.owner,"period=week")).response.status,404);
  const own=await page(shy.owner,"period=week",shy.owner);
  assert.equal(own.response.status,200,own.data.error);
  assert.deepEqual([own.data.user.rank,own.data.user.display_name,own.data.totals.total_tokens,own.data.totals.source],[null,"Shy",400,"activity_window"]);
  // Back on by the next ask, where their tokens put them.
  await turn(shy.owner,{enabled:true});
  assert.deepEqual(await listed(),[shy.owner,open.owner]);
  assert.equal((await page(shy.owner,"period=week",open.owner)).data.user.rank,1);
});

test("a user that goes without a name is listed as Anonymous, without picture or link, on the board and on their page",async t=>{
  setClock(t);
  const quiet=await instance.user({name:"Quiet Person",avatar:"https://avatars.example/quiet.png",email:"quiet@example.test"});
  await upload(await issue(quiet,"Quiet"),[usage(90)]);
  const entryOf=async user=>(await board("user_id="+user)).data.me;
  const userOf=async(user,caller)=>(await page(user,"period=week",caller)).data.user;
  // With a name and a link to show, going without a name hides both.
  await turn(quiet,{anonymous:true,display_name:"Quiet Person",github_url:"quiet",show_github_url:true});
  let me=await entryOf(quiet);
  assert.deepEqual([me.display_name,me.avatar_url,me.github_url,me.is_anonymous],["Anonymous",null,null,true]);
  const {user_id,...shown}=await userOf(quiet);
  assert.deepEqual([shown.display_name,shown.avatar_url,shown.github_url,shown.is_anonymous],["Anonymous",null,null,true]);
  // Named again, both are shown.
  await turn(quiet,{anonymous:false});
  me=await entryOf(quiet);
  assert.deepEqual([me.display_name,me.avatar_url,me.github_url,me.is_anonymous],["Quiet Person","https://avatars.example/quiet.png","https://github.com/quiet",false]);
  const named=await userOf(quiet);
  assert.deepEqual([named.display_name,named.avatar_url,named.github_url,named.is_anonymous],["Quiet Person","https://avatars.example/quiet.png","https://github.com/quiet",false]);
  // An account with no name to show at all is shown the same way, without having asked.
  const nameless=await instance.user();
  await upload(await issue(nameless,"Nameless"),[usage(10)]);
  me=await entryOf(nameless);
  assert.deepEqual([me.display_name,me.avatar_url,me.is_anonymous],["Anonymous",null,false]);
});

test("the board counts usage as the account page does: an account's own usage once, a machine once, live devices only",async t=>{
  setClock(t);
  const owner=await instance.user({name:"Many devices"});
  const laptop=await issue(owner,"Laptop");const again=await issue(owner,"Laptop again");
  const phone=await issue(owner,"Phone");const retired=await issue(owner,"Retired");
  // Usage read from a provider's account, not from a machine, is the same on every device that synced it.
  const account=usage(70,{source:"cursor",model:"grok-code"});
  await upload(laptop,[account,usage(30)]);
  await upload(again,[usage(25)]);
  await upload(phone,[account,usage(20,{source:"claude",model:"claude-sonnet-4-5"})]);
  // One machine registered as two devices keeps one row an hour, a source and a model: the larger.
  await instance.db.query("INSERT INTO tokentracker_device_machine(device_id,machine_cluster_id) VALUES($1,'one-machine'),($2,'one-machine')",
    [laptop.device_id,again.device_id]);
  const mine=async()=>(await board("user_id="+owner)).data.me;
  const accountPage=()=>instance.request(`tokentracker-account-summary?from=${day(-2)}&to=${day(0)}&tz=UTC`,undefined,owner)
    .then(result=>{assert.equal(result.response.status,200,result.data.error);return result.data.totals.total_tokens;});
  let me=await mine();
  assert.deepEqual([me.total_tokens,me.gpt_tokens,me.claude_tokens,me.cursor_tokens],[120,30,20,70]);
  assert.equal(await accountPage(),120);
  // A device counts while it is live, and stops once it is retired. (The
  // account page keeps its last answer for half a minute; the board does not.)
  await upload(retired,[usage(500)]);
  assert.deepEqual([(await mine()).total_tokens,await accountPage()],[620,620]);
  await instance.db.query("UPDATE tokentracker_devices SET revoked_at=clock_timestamp() WHERE id=$1",[retired.device_id]);
  assert.equal((await mine()).total_tokens,120);
  // A provider's sessions are an account's too, wherever they were read.
  await instance.db.query(`INSERT INTO tokentracker_account_session_states(user_id,source,session_id,model,bucket_start,
    input_tokens,output_tokens,cached_input_tokens,cache_creation_input_tokens,reasoning_output_tokens,total_tokens,snapshot_verified_at)
    VALUES($1,'trae-cn','session-1','trae-model',$2,40,0,0,0,0,40,now())`,[owner,day(-2)+"T12:00:00Z"]);
  me=await mine();
  assert.deepEqual([me.total_tokens,me.other_tokens],[160,40]);
  assert.deepEqual(me.by_source,{codex:30,claude:20,cursor:70,"trae-cn":40});
  assert.equal(await accountPage(),160);
});

test("the board is computed for every request, so usage that arrives is on it by the next ask",async t=>{
  setClock(t);
  const owner=await instance.user({name:"Later"});const device=await issue(owner,"Later");
  const mine=async()=>(await board("user_id="+owner)).data.me;
  await upload(device,[usage(10)]);
  assert.deepEqual([(await mine()).total_tokens,(await mine()).rank],[10,1]);
  // More usage, and another user passing them: both show at once.
  await upload(device,[usage(10,{hour_start:day(-1)+"T12:00:00Z"})]);
  assert.equal((await mine()).total_tokens,20);
  const ahead=await player(30,{},{name:"Ahead"});
  assert.deepEqual([(await mine()).rank,(await board("user_id="+ahead.owner)).data.me.rank],[2,1]);
  // An account that is deleted leaves the board with its usage, by the next ask.
  await instance.db.query("DELETE FROM auth.users WHERE id=$1",[ahead.owner]);
  assert.deepEqual([await listed(),(await mine()).rank],[[owner],1]);
});

test("a profile page shows a user's place and numbers as the board has them, and their days and models around them",async t=>{
  setClock(t);
  const owner=await instance.user({name:"Profiled",avatar:"https://avatars.example/profiled.png",email:"profiled@example.test"});
  await upload(await issue(owner,"Profiled"),[usage(300),usage(120,{hour_start:day(-1)+"T12:00:00Z",source:"claude",model:"claude-sonnet-4-5"}),
    // Three days in a row, three weeks back: a streak, and with it a badge the page shows — the place on the board is not one on a board of a few.
    usage(30,{hour_start:day(-20)+"T12:00:00Z"}),usage(30,{hour_start:day(-19)+"T12:00:00Z"}),usage(30,{hour_start:day(-18)+"T12:00:00Z"})]);
  const result=await page(owner,"tz=UTC");
  assert.equal(result.response.status,200,result.data.error);
  assert.deepEqual(Object.keys(result.data).sort(),["badges","badges_include_unearned","best_day","by_provider","daily_trend","heatmap","models","period","showcase","streak","totals","user","withheld"]);
  // The place and the two headline numbers are the board's row for the same days.
  const me=(await board("user_id="+owner)).data.me;
  // The user wears no title and shows no badge first (step 21): said so, as none and as an empty list.
  assert.deepEqual(result.data.user,{user_id:owner,display_name:"Profiled",avatar_url:"https://avatars.example/profiled.png",github_url:null,
    is_anonymous:false,pro_active:false,rank:me.rank,badge_title:null});
  assert.deepEqual(result.data.showcase,[]);
  assert.deepEqual(result.data.totals,{source:"activity_window",total_tokens:me.total_tokens,estimated_cost_usd:me.estimated_cost_usd,
    active_days:2,avg_per_day_usd:result.data.totals.avg_per_day_usd});
  assert.equal(typeof result.data.totals.avg_per_day_usd,"number");
  // The page's week is the whole one, Monday to Sunday, in the zone asked for.
  assert.deepEqual([result.data.period.kind,result.data.period.from,result.data.period.to,result.data.period.time_zone],["week",day(-2),day(4),"UTC"]);
  // Three weeks ago is outside the week: the page's days and models are the week's own.
  assert.deepEqual(result.data.streak,{current_days:2,longest_days:2});
  assert.deepEqual([result.data.best_day.date,result.data.best_day.total_tokens],[day(-2),300]);
  assert.deepEqual([result.data.models.count,result.data.models.favorite.model_name,result.data.models.favorite.total_tokens,
    result.data.models.breakdown.map(model=>[model.model_name,model.total_tokens])],[2,"gpt-6",300,[["gpt-6",300],["claude-sonnet-4-5",120]]]);
  assert.deepEqual(result.data.by_provider.map(provider=>[provider.source,provider.total_tokens,provider.percent]),[["codex",300,300/420],["claude",120,120/420]]);
  assert.deepEqual(result.data.daily_trend.map(day=>day.total_tokens),[300,120,0,0,0,0,0]);
  assert.equal(result.data.heatmap.length,365);
  // A profile shows the badges its user has earned and no other; their own view
  // of it has the rest too, as progress.
  assert.equal(result.data.badges_include_unearned,false);
  // Why a badge stays locked is said to the user alone: the badge of places, withheld on this board of a few (step 21), with what the board has to hold.
  assert.deepEqual(result.data.withheld,[]);
  const own=await page(owner,"tz=UTC",owner);
  assert.equal(own.response.status,200,own.data.error);
  assert.equal(own.data.badges_include_unearned,true);
  assert.deepEqual(own.data.withheld,[{id:"podium",minimum_users:await placeNeeds()}]);
  assert.ok(own.data.badges.length>result.data.badges.length);
  assert.ok(result.data.badges.length>0);
  assert.ok(result.data.badges.some(badge=>badge.id==="streak"&&badge.tier>=1));
  assert.ok(!own.data.badges.some(badge=>badge.id==="podium"));
  assert.deepEqual(result.data.badges,own.data.badges.filter(badge=>badge.tier>=1));
  // Over everything: the totals are the board's and say so, and the days are the last year's.
  const total=await page(owner,"period=total&tz=UTC");
  assert.deepEqual([total.data.totals.source,total.data.totals.total_tokens,total.data.totals.active_days,total.data.period.from,total.data.period.to,
    total.data.period.kind],["leaderboard_snapshot",510,5,day(-364),day(0),"total"]);
  const month=await page(owner,"period=month&tz=UTC");
  const monthBoard=(await board("period=month&user_id="+owner)).data.me;
  const monthDays=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,0)).getUTCDate();
  assert.deepEqual([month.data.period.from,month.data.daily_trend.length,month.data.totals.source,month.data.user.rank,month.data.totals.total_tokens],
    [day(0).slice(0,7)+"-01",monthDays,"activity_window",monthBoard.rank,monthBoard.total_tokens]);
  // The month holds the three days three weeks back as well: the same two models, on five days.
  assert.deepEqual([month.data.daily_trend.reduce((sum,point)=>sum+point.total_tokens,0),month.data.models.count,month.data.totals.active_days],[510,2,5]);
});

test("a profile page opens for whoever is on the board and for nobody else, and says which only to them",async t=>{
  setClock(t);
  const idle=await instance.user({name:"No usage"});const stranger=await instance.user();
  // An account with no usage in the window is on the board by default: no place, and nothing to show.
  const empty=await page(idle,"tz=UTC");
  assert.equal(empty.response.status,200,empty.data.error);
  assert.deepEqual([empty.data.user.rank,empty.data.user.display_name,empty.data.totals.total_tokens,empty.data.totals.source,
    empty.data.best_day,empty.data.daily_trend.reduce((sum,point)=>sum+point.total_tokens,0)],[null,"No usage",0,"activity_window",null,0]);
  // An account the database does not know has no page; neither has an ask without an id.
  assert.equal((await page(randomUUID())).response.status,404);
  assert.equal((await page("")).response.status,400);
  assert.equal((await get(PAGE)).response.status,400);
  // The dashboard asks a user's own page for their achievements. Nobody else may ask, and an account with no usage has none to show.
  const badges=await page(idle,"view=badges",idle);
  assert.deepEqual([badges.response.status,badges.data],[200,{badges:[],badges_include_unearned:true,withheld:[{id:"podium",minimum_users:await placeNeeds()}]}]);
  assert.equal((await page(idle,"view=badges",stranger)).response.status,403);
  assert.equal((await page(idle,"view=badges")).response.status,403);
  // It answers nothing but a read.
  assert.equal((await fetch(instance.base+"/functions/"+PAGE+"?user_id="+idle,{method:"POST"})).status,405);
});

test("an entry says what each source had under its own name, and the board names every source on it, whichever page is asked for",async t=>{
  setClock(t);
  const owner=await instance.user({name:"Many tools"});
  const device=await issue(owner,"Many tools");
  await upload(device,[
    usage(300,{source:"zcode",model:"glm-5"}),
    usage(120,{source:"workbuddy",model:"hy3-preview-agent"}),
    usage(40,{source:"zcode",model:"glm-5",hour_start:day(-1)+"T12:00:00Z"}),
    usage(7,{source:"unknown",model:"mystery",hour_start:day(-1)+"T12:00:00Z"}),
  ]);
  await player(50,{source:"antigravity",model:"gemini-3-pro"},{name:"Other tools"});
  const shy=await player(900,{source:"kimi",model:"kimi-k2"},{name:"Shy again"});
  await turn(shy.owner,{enabled:false});
  const all=(await board()).data;
  const [first,second]=all.entries;
  // The columns an entry has always carried are as they were: to them, zcode and workbuddy are "other".
  assert.deepEqual([first.user_id,first.total_tokens,first.other_tokens,first.gpt_tokens,first.kimi_tokens],[owner,467,467,0,0]);
  // Under its own name, and a tool that names none is other.
  assert.deepEqual(first.by_source,{other:7,workbuddy:120,zcode:340});
  assert.deepEqual(second.by_source,{antigravity:50});
  // The board's sources are the whole board's, every page and nobody off it: the largest first, ties by name.
  assert.deepEqual(all.sources,[{source:"zcode",total_tokens:340},{source:"workbuddy",total_tokens:120},
    {source:"antigravity",total_tokens:50},{source:"other",total_tokens:7}]);
  const secondPage=await board("limit=1&offset=1");
  assert.deepEqual([secondPage.data.entries.length,secondPage.data.sources],[1,all.sources]);
  // The signed-in user's own row carries it too, from wherever they are on the board.
  assert.deepEqual((await board("user_id="+owner)).data.me.by_source,first.by_source);
  // Their page lists each tool by name, where upstream's list of sources would have one "other".
  const providers=(await page(owner,"tz=UTC")).data.by_provider.map(provider=>[provider.source,provider.total_tokens]);
  assert.deepEqual(providers,[["zcode",340],["workbuddy",120],["other",7]]);
});

// The tools of the tests below: one user on each of the tools upstream had
// columns for, one on a tool it goes by another name, and one across three —
// the same tool under the name it is uploaded as, with an account after an
// "@"; a tool that is known under another name; and one that names no tool.
const toolsOfTheWeek=async()=>{
  const gold=await player(300,{},{name:"Gold"});
  const silver=await player(200,{source:"claude",model:"claude-sonnet-4-5"},{name:"Silver"});
  const mixed=await instance.user({name:"Mixed"});
  const device=await issue(mixed,"Mixed");
  await upload(device,[
    usage(120,{source:"kilocode",model:"kilo"}),
    usage(30,{source:"claude@work",model:"claude-sonnet-4-5"}),
    usage(5,{source:"unknown",model:"mystery"}),
  ]);
  const kilo=await player(80,{source:"kilocode",model:"kilo"},{name:"Kilo"});
  const lastMonth=await player(50,{source:"claude",model:"claude-sonnet-4-5",hour_start:day(-20)+"T12:00:00Z"},{name:"Last month"});
  // Like player(), the account under its own key: an id, and its device.
  return {gold,silver,mixed:{owner:mixed,device},kilo,lastMonth};
};

test("asked for the tools, each entry says its tokens by tool and the board names every tool on it; unasked, the list is as it was",async t=>{
  setClock(t);
  const {mixed,kilo}=await toolsOfTheWeek();
  // A dashboard from before upstream v1.5.56 asks for neither: it has the list it had.
  const before=(await board()).data;
  assert.equal("tools" in before,false);
  assert.equal("tool_tokens" in before.entries[0],false);
  assert.equal(before.me,null);
  assert.deepEqual(before.sources,[{source:"codex",total_tokens:300},{source:"claude",total_tokens:230},
    {source:"kilo-code",total_tokens:200},{source:"other",total_tokens:5}]);
  // The catalog: every tool of the whole board, its tokens and how many used it, the largest first.
  const withTools=(await board("tools=1")).data;
  assert.deepEqual(withTools.tools,[{source:"codex",tokens:300,users:1},{source:"claude",tokens:230,users:2},
    {source:"kilo-code",tokens:200,users:2}]);
  const byName=Object.fromEntries(withTools.entries.map(entry=>[entry.display_name,entry]));
  // A tool is keyed by the name it goes by, both uploads of it together; what names no tool is not one of them.
  assert.deepEqual(byName.Mixed.tool_tokens,{"kilo-code":120,claude:30});
  assert.deepEqual(byName.Kilo.tool_tokens,{"kilo-code":80});
  assert.deepEqual(byName.Gold.tool_tokens,{codex:300});
  // The entry is the one it was, the tokens by tool added. A tool with no column of its own is on "other"'s, as ever.
  assert.deepEqual([byName.Mixed.total_tokens,byName.Mixed.other_tokens,byName.Mixed.claude_tokens,byName.Mixed.rank,byName.Mixed.all_tokens],
    [155,125,30,3,undefined]);
  assert.deepEqual([byName.Kilo.total_tokens,byName.Kilo.other_tokens],[80,80]);
  assert.deepEqual(byName.Mixed.by_source,{"kilo-code":120,claude:30,other:5});
  // And the signed-in user's own row, from wherever it is.
  const mine=(await board("tools=1&user_id="+mixed.owner)).data.me;
  assert.deepEqual([mine.user_id,mine.rank,mine.is_me,mine.tool_tokens],[mixed.owner,3,true,{"kilo-code":120,claude:30}]);
  // The catalog is the whole board's, whichever page is asked for.
  assert.deepEqual((await board("tools=1&limit=1&offset=3")).data.tools,withTools.tools);
});

test("a board of one tool ranks the users by what they spent on it, and comes short by default and in full with the tools",async t=>{
  setClock(t);
  const {silver,mixed,kilo,lastMonth}=await toolsOfTheWeek();
  const claude=(await board("agent=claude")).data;
  assert.equal(claude.agent,"claude");
  assert.deepEqual(claude.entries.map(entry=>[entry.user_id,entry.rank,entry.total_tokens,entry.display_name]),
    [[silver.owner,1,200,"Silver"],[mixed.owner,2,30,"Mixed"]]);
  // The short form, as upstream keeps it for the clients that had it: no cost, and nothing but the board — and the title (step 21).
  const [first,second]=claude.entries;
  assert.deepEqual(Object.keys(first).sort(),["avatar_url","badge_count","badge_title","badges","display_name","estimated_cost_usd","is_anonymous",
    "is_me","is_public","pro_active","rank","total_tokens","user_id"]);
  assert.equal(first.badge_title,null);
  assert.deepEqual([first.is_public,first.is_anonymous,first.avatar_url,first.estimated_cost_usd,first.is_me,first.total_tokens],
    [true,false,null,null,false,200]);
  assert.deepEqual([claude.total_entries,claude.total_pages,claude.me,claude.sources,claude.from,claude.to],
    [2,1,null,[{source:"codex",total_tokens:300},{source:"claude",total_tokens:230},{source:"kilo-code",total_tokens:200},{source:"other",total_tokens:5}],
      day(-2),day(0)]);
  // In full: the tool's tokens are the entry's, all the user's tokens follow, and the catalog comes with it.
  const full=(await board("agent=claude&tools=1")).data;
  assert.deepEqual(full.tools,[{source:"codex",tokens:300,users:1},{source:"claude",tokens:230,users:2},{source:"kilo-code",tokens:200,users:2}]);
  assert.deepEqual(full.entries.map(entry=>[entry.rank,entry.total_tokens,entry.all_tokens,entry.estimated_cost_usd,entry.tool_tokens,entry.period]),
    [[1,200,200,null,{claude:200},"week"],[2,30,155,null,{"kilo-code":120,claude:30},"week"]]);
  // The signed-in user's row comes from wherever it is on that board, whichever page is asked for.
  const pageTwo=await board("agent=claude&tools=1&limit=1&offset=1&user_id="+silver.owner);
  assert.deepEqual(pageTwo.data.entries.map(entry=>[entry.user_id,entry.rank]),[[mixed.owner,2]]);
  assert.deepEqual([pageTwo.data.me.user_id,pageTwo.data.me.rank,pageTwo.data.me.is_me,pageTwo.data.me.total_tokens],[silver.owner,1,true,200]);
  // A tool's board holds the week only, and what names no tool is a board of its own.
  // Everything holds the weeks of the tests before as well, so only this week's users are looked for, in the board's order.
  const all=(await board("agent=claude&period=total")).data.entries;
  const byId=Object.fromEntries(all.map(entry=>[entry.user_id,entry.total_tokens]));
  assert.deepEqual([byId[silver.owner],byId[mixed.owner],byId[lastMonth.owner]],[200,30,50]);
  assert.ok(all.every((entry,index)=>index===0||all[index-1].total_tokens>=entry.total_tokens));
  assert.ok(all.map(entry=>entry.rank).every((rank,index)=>rank===index+1));
  assert.deepEqual((await board("agent=other")).data.entries.map(entry=>[entry.user_id,entry.total_tokens]),[[mixed.owner,5]]);
  assert.deepEqual((await board("agent=kilo-code")).data.entries.map(entry=>[entry.user_id,entry.total_tokens]),[[mixed.owner,120],[kilo.owner,80]]);
});

test("a tool nobody on the board used is refused when asked for by itself, and is an empty board with the tools",async t=>{
  setClock(t);
  await player(200,{source:"claude",model:"claude-sonnet-4-5"},{name:"Silver"});
  // A name that cannot be one, or a period that is none of the three, is refused outright.
  for(const query of ["agent=Other","agent=claude&period=year","agent=claude%20code","agent=pi-","agent="+"a".repeat(66)]) {
    const refused=await board(query);
    assert.equal(refused.response.status,400,query);
    assert.deepEqual(refused.data,{error:"Unknown leaderboard agent or period"});
  }
  // A tool with a column of its own is known though nobody used it this week: an empty board.
  const empty=(await board("agent=codex")).data;
  assert.deepEqual([empty.agent,empty.entries,empty.total_entries,empty.total_pages,empty.me],["codex",[],0,0,null]);
  // A tool with neither is not known: refused by itself, as upstream does, and empty with the tools.
  for(const agent of ["nobody","constructor","prototype","unknown"]) {
    const alone=await board("agent="+agent);
    assert.deepEqual([alone.response.status,alone.data],[400,{error:"Unknown leaderboard agent or period"}],agent);
    const withTools=await board("agent="+agent+"&tools=1");
    assert.equal(withTools.response.status,200,agent);
    assert.deepEqual([withTools.data.agent,withTools.data.entries,withTools.data.total_entries,withTools.data.tools],
      [agent,[],0,[{source:"claude",tokens:200,users:1}]]);
  }
});

test("the leaderboard's tables and functions are reached through the server role alone",async()=>{
  const privileges=(await instance.db.query(`SELECT
    has_table_privilege('anon','tokentracker_user_settings','SELECT') AS anon_settings,
    has_table_privilege('authenticated','tokentracker_user_settings','INSERT') AS user_write,
    has_table_privilege('anon','tokentracker_public_views','SELECT') AS anon_views,
    has_table_privilege('authenticated','tokentracker_user_profiles','SELECT') AS user_profiles,
    has_function_privilege('anon','self_host_leaderboard_rows(timestamptz,timestamptz)','EXECUTE') AS anon_rows,
    has_function_privilege('authenticated','self_host_leaderboard_users(uuid[])','EXECUTE') AS user_users,
    has_table_privilege('project_admin','tokentracker_user_settings','SELECT,INSERT,UPDATE') AS server_write,
    has_function_privilege('project_admin','self_host_leaderboard_rows(timestamptz,timestamptz)','EXECUTE') AS server_read,
    (SELECT relrowsecurity FROM pg_class WHERE oid='public.tokentracker_user_settings'::regclass) AS settings_rls,
    (SELECT relrowsecurity FROM pg_class WHERE oid='public.tokentracker_public_views'::regclass) AS views_rls`)).rows[0];
  assert.deepEqual(privileges,{anon_settings:false,user_write:false,anon_views:false,user_profiles:false,anon_rows:false,user_users:false,
    server_write:true,server_read:true,settings_rls:true,views_rls:true});
  for(const role of ["anon","authenticated"]) {
    await assert.rejects(instance.db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE "+role);await tx.query("SELECT * FROM tokentracker_user_profiles");
    }),/permission denied/);
    await assert.rejects(instance.db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE "+role);await tx.query("SELECT self_host_leaderboard_users(ARRAY[$1::uuid])",[randomUUID()]);
    }),/permission denied/);
  }
  // An account that is deleted takes its choice with it.
  const gone=await instance.user();
  await turn(gone,{enabled:false,display_name:"Gone"});
  await instance.db.query("DELETE FROM auth.users WHERE id=$1",[gone]);
  assert.equal((await instance.db.query("SELECT count(*)::int n FROM tokentracker_user_settings WHERE user_id=$1",[gone])).rows[0].n,0);
});

test("an instance installed up to the account links gains the leaderboard on its next run, with its users on the board at once",async()=>{
  const db=await platform();
  try {
    // What the earlier installer left: every step up to the account links,
    // each run once and recorded by its checksum.
    const all=manifest.steps();
    const board=all.findIndex(step=>step.id==="17-self-host-leaderboard");
    assert.ok(board>0);
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,board)) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",[step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    // An account of that instance, with usage of its own and no say in a board that did not exist.
    const owner=randomUUID();const device=randomUUID();
    await db.query("INSERT INTO auth.users(id,email,profile) VALUES($1,'ada@older.example','{\"name\":\"\"}')",[owner]);
    await db.query("INSERT INTO tokentracker_devices(id,user_id,device_name,machine_id) VALUES($1,$2,'Old host','machine-1')",[device,owner]);
    await db.query("INSERT INTO tokentracker_hourly(user_id,device_id,hour_start,source,model,input_tokens,cached_input_tokens,cache_creation_input_tokens,output_tokens,reasoning_output_tokens,total_tokens,conversations) VALUES($1,$2,'2026-09-01T00:00:00Z','codex','gpt-6',80,0,0,0,0,80,1)",[owner,device]);
    // The next run of the installer adds the steps after them, and touches none of the others.
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
    assert.equal((await db.query("SELECT total_tokens FROM tokentracker_hourly WHERE user_id=$1",[owner])).rows[0].total_tokens,80);
    // The server role reads both, and finds the account on the board by default.
    const asServer=(name,args)=>db.transaction(async tx=>{
      await tx.exec("SET LOCAL ROLE project_admin");
      return (await tx.query(`SELECT ${name}(${args.map((_,index)=>"$"+(index+1)).join(",")}) AS r`,args)).rows[0].r;
    });
    const rows=await asServer("self_host_leaderboard_rows",["1970-01-01T00:00:00Z","2027-01-01T00:00:00Z"]);
    assert.deepEqual(rows.map(row=>[row.user_id,row.source,row.model,row.total_tokens]),[[owner,"codex","gpt-6",80]]);
    assert.deepEqual(await asServer("self_host_leaderboard_users",[[owner]]),
      [{user_id:owner,leaderboard_public:true,leaderboard_anonymous:false,github_url:null,show_github_url:false,display_name:"ada",avatar_url:null}]);
    assert.deepEqual(await asServer("self_host_leaderboard_users",[[owner,randomUUID()]]).then(users=>users.map(user=>user.user_id)),[owner],
      "an id that is no account's is not on the board");
    // Nothing was written for them to be on it: they are, until they say otherwise.
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_user_settings")).rows[0].n,0);
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
  } finally {await db.close();}
});

test("the board's two functions are built from upstream's profile function and the bundle's own handlers",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-leaderboard-build-"));
  try {
    const built=await buildFunctions(directory);
    const [list,profile,switcher]=await Promise.all(["tokentracker-leaderboard","tokentracker-leaderboard-profile","tokentracker-public-visibility"]
      .map(slug=>fs.readFile(path.join(directory,slug+".js"),"utf8")));
    for(const code of [list,profile,switcher])assert.ok(code.startsWith("module.exports = async function(req)"));
    // The three follow the fifteen, so an instance that had those keeps their
    // order; the device badges and the device merge, which are private, follow the three.
    assert.deepEqual(built.functions.slice(15,23).map(func=>[func.slug,func.public]),
      [["tokentracker-public-visibility",true],["tokentracker-leaderboard",true],["tokentracker-leaderboard-profile",true],
       ["tokentracker-device-badges",false],["tokentracker-device-merge",false],
       ["tokentracker-badge-svg",true],["tokentracker-embed-svg",true],
       ["tokentracker-model-groups",false]]);
    assert.equal(built.functions.length,24);
    assert.equal(built.functions.filter(func=>func.public).length,8);
    // Everything upstream's profile function defines before its handler is in front of both: the pricing above all.
    const upstream=await fs.readFile(path.join(manifest.root,manifest.leaderboardHelpersSource),"utf8");
    assert.equal(upstream.split(manifest.leaderboardHandlersStart).length,2,"the handler starts exactly once");
    const priced=/"claude-fable-5-2":\s*\{\s*input:\s*8,\s*output:\s*40,\s*cache_read:\s*0\.2,\s*cache_write:\s*10\s*\}/;
    for(const code of [list,profile])assert.match(code,priced);
    // Each has its own handler, and neither reads the snapshot table upstream's do.
    assert.match(list,/self_host_leaderboard_rows/);assert.match(list,/Failed to fetch leaderboard/);
    assert.match(profile,/self_host_leaderboard_users/);assert.match(profile,/user_id is required/);assert.match(profile,/Failed to fetch profile/);
    for(const code of [list,profile])assert.ok(!code.includes("tokentracker_leaderboard_snapshots"));
    // The switch is upstream's whole handler under another name, with the bundle's own around it.
    // The bundle's calls it first, and reads a missing row as on — on this instance the board is public by default.
    const start=switcher.indexOf("async function upstreamHandler(req)");
    assert.ok(start>0,"upstream's handler is kept under another name");
    assert.ok(!switcher.includes("export default async function"),"and is no longer the entry");
    assert.match(switcher,/await upstreamHandler\(req\)/);
    assert.match(switcher,/data\.updated_at == null\) data\.enabled = await onTheBoard\(/);
    assert.match(switcher,/Invalid GitHub URL\. Use https:\/\/github\.com/);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
