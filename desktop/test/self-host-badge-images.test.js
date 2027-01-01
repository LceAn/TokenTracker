const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {fixture}=require("./helpers/self-host-fixture.cjs");
const {buildFunctions}=require("../../server/self-host/build-functions.cjs");
const manifest=require("../../server/self-host/manifest.cjs");
let instance,ids;
test.before(async()=>{
  instance=await fixture();
  ids={};
  ids.ada=await player({name:"Ada Lovelace"},[usage(thisPeriod(),1500000),usage(thisPeriod(),500000,{source:"claude",model:"claude-sonnet-4-5"}),
    usage(fromToday(-40),9000000)]);
  ids.bo=await player({name:"Bo"},[usage(thisPeriod(),800000)]);
  ids.anon=await player({name:"No Name"},[usage(thisPeriod(),700000)]);
  await instance.request(SWITCH,{anonymous:true},ids.anon);
  ids.cy=await player({name:"Cy"},[usage(thisPeriod(),400000,{source:"gemini",model:"gemini-2.5-pro"})]);
  await instance.request(SWITCH,{enabled:false},ids.cy);
  // An account with nothing synced, and one whose only usage is older than a week.
  ids.dee=await instance.user({name:"Dee"});
  ids.earlier=await player({name:"Earlier"},[usage(fromToday(-40),200000)]);
});

const BADGE="tokentracker-badge-svg",CARD="tokentracker-embed-svg",BOARD="tokentracker-leaderboard",SWITCH="tokentracker-public-visibility";
const DAY=24*60*60*1000,HOUR=60*60*1000;
const fromToday=offset=>new Date(Date.now()+offset*DAY).toISOString().slice(0,10)+"T12:00:00Z";
// The instant of the rows that are to be on every board. A week on the board
// starts on a Monday and a month is the calendar month, so the rows are never
// dated before the later of this week's Monday and the first of the month: put
// one to three days back, they fell in the week before whenever the test ran
// on a Monday, nobody was on the week's board, and the badge said "not found".
// (2026-12-21 was a Monday.) The instant is an hour old at least where the day
// allows, and always in the past.
function thisPeriod(){
  const now=Date.now(),today=new Date(now),day=today.toISOString().slice(0,10);
  const midnight=Date.parse(day+"T00:00:00Z");
  const floor=Math.max(midnight-((today.getUTCDay()+6)%7)*DAY,Date.parse(day.slice(0,7)+"-01T00:00:00Z"));
  let at=midnight-3*DAY+12*HOUR;
  if(at<floor)at=floor;
  const latest=Math.floor((now-HOUR)/HOUR)*HOUR;
  if(at>latest)at=Math.max(latest,floor);
  return new Date(at).toISOString().replace(".000Z","Z");
}
const usage=(hour_start,tokens,over={})=>({hour_start,source:"codex",model:"gpt-5",input_tokens:tokens,
  output_tokens:0,cached_input_tokens:0,cache_creation_input_tokens:0,reasoning_output_tokens:0,total_tokens:tokens,
  billable_total_tokens:tokens,total_cost_usd:0,conversation_count:1,...over});
// An account with a device of its own and the rows given on it.
async function player(account,rows){
  const owner=await instance.user(account);
  const device=await instance.request("tokentracker-device-token-issue",{device_name:"Player",platform:"test",machine_id:randomUUID()},owner);
  assert.equal(device.response.status,200,device.data.error);
  const uploaded=await instance.request("tokentracker-ingest",{buckets:rows},device.data.token);
  assert.equal(uploaded.response.status,200,uploaded.data.error);
  return owner;
}
// An image asked for: its status, what it is, and the words it shows. Asked
// as an <img> asks, with no token, unless a test says otherwise.
async function image(slug,query="",headers={}){
  const response=await fetch(instance.base+"/functions/"+slug+(query?"?"+query:""),{headers});
  const svg=await response.text();
  return {status:response.status,svg,
    type:response.headers.get("content-type"),cache:response.headers.get("cache-control"),origin:response.headers.get("access-control-allow-origin"),
    title:(svg.match(/<title>([^<]*)<\/title>/)||[])[1]};
}
const words=async(slug,query)=>{const answer=await image(slug,query);return [answer.status,answer.title];};
const board=async period=>{
  const result=await instance.request(BOARD+"?period="+period+"&limit=50");
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
// The forms of the figures, as upstream's badge and card write them.
function compactNumber(n){
  const abs=Math.abs(n);
  for(const [size,suffix] of [[1e12,"T"],[1e9,"B"],[1e6,"M"],[1e3,"K"]])if(abs>=size)return (n/size).toFixed(2).replace(/\.?0+$/,"")+suffix;
  return String(Math.round(n));
}
const formatCost=n=>n>=1000?"$"+Math.round(n).toLocaleString("en-US"):n>=100?"$"+n.toFixed(0):"$"+n.toFixed(2);

test("the badge shows what the board shows of a user: tokens, cost and place, over each period",async()=>{
  for(const period of ["week","month","total"]) {
    const ada=(await board(period)).entries.find(entry=>entry.user_id===ids.ada);
    assert.ok(ada,"on the board for the "+period);
    const tokens=await image(BADGE,`user_id=${ids.ada}&metric=tokens&period=${period}`);
    assert.equal(tokens.title,`tokens: ${compactNumber(ada.total_tokens)} tokens`);
    const cost=await image(BADGE,`user_id=${ids.ada}&metric=cost&period=${period}`);
    assert.equal(cost.title,`cost: ${formatCost(ada.estimated_cost_usd)}`);
    const rank=await image(BADGE,`user_id=${ids.ada}&metric=rank&period=${period}`);
    assert.equal(rank.title,`${ada.display_name} rank: #${ada.rank}`);
    for(const answer of [tokens,cost,rank]) {
      assert.equal(answer.status,200);
      assert.match(answer.type,/^image\/svg\+xml/);
      assert.match(answer.cache,/max-age=60/);
    }
  }
  // Over everything ever, the figures are those of the rows the test wrote.
  assert.equal((await image(BADGE,`user_id=${ids.ada}&metric=tokens`)).title,"tokens: 11M tokens");
  assert.equal((await image(BADGE,`user_id=${ids.ada}&metric=tokens&compact=0`)).title,"tokens: 11,000,000 tokens");
  assert.equal((await image(BADGE,`user_id=${ids.ada}&metric=rank`)).title,"Ada Lovelace rank: #1");
  assert.equal((await image(BADGE,`user_id=${ids.bo}&metric=rank`)).title,"Bo rank: #2");
  // A label and a colour of the asker's own, and square corners.
  const own=await image(BADGE,`user_id=${ids.ada}&label=My%20tokens&color=0a7&style=flat-square`);
  assert.equal(own.title,"My tokens: 11M tokens");
  assert.match(own.svg,/<rect x="\d+" width="\d+" height="20" fill="#0a7"\/>/);
  assert.match(own.svg,/<rect width="\d+" height="20" rx="0" fill="#fff"\/>/);
  // A colour that is not one is not used: the badge keeps its own.
  assert.match((await image(BADGE,`user_id=${ids.ada}&color=red;fill`)).svg,/<rect x="\d+" width="\d+" height="20" fill="#059669"\/>/);
});

test("the card shows the same figures with the tools the board counts, and names the instance's own site",async()=>{
  const ada=(await board("total")).entries.find(entry=>entry.user_id===ids.ada);
  const dark=await image(CARD,`user_id=${ids.ada}&theme=dark`);
  assert.equal(dark.status,200);
  assert.match(dark.type,/^image\/svg\+xml/);
  assert.equal(dark.title,`${ada.display_name} — ${compactNumber(ada.total_tokens)} tokens, ${formatCost(ada.estimated_cost_usd)}, rank #${ada.rank}`);
  assert.match(dark.svg,/Total usage/);
  assert.match(dark.svg,/aria-label="Ada Lovelace on TokenTracker"/);
  // Codex for the Codex rows and Claude for Claude's, as the board counts them; nothing of a tool not used.
  assert.match(dark.svg,/>\s*Codex\s*<\/text>/);
  assert.match(dark.svg,/>\s*Claude\s*<\/text>/);
  assert.ok(!dark.svg.includes("Gemini"));
  // Under the name, the instance's address where upstream's card has upstream's own.
  assert.match(dark.svg,/>private\.example\.test<\/text>/);
  assert.ok(!dark.svg.includes("tokentracker.cc"));
  const light=await image(CARD,`user_id=${ids.ada}&theme=light&period=week`);
  assert.match(light.svg,/Week usage/);
  assert.notEqual(light.svg,dark.svg);
  // Where the instance has not said its address, the card keeps upstream's word for its site.
  const configured=instance.env.TOKENTRACKER_DASHBOARD_URL;
  try {
    for(const [address,expected] of [["",/>tokentracker\.cc<\/text>/],["not an address",/>tokentracker\.cc<\/text>/],
      ["https://tools.example.com/tokentracker/",/>tools\.example\.com\/tokentracker<\/text>/]]) {
      instance.env.TOKENTRACKER_DASHBOARD_URL=address;
      assert.match((await image(CARD,`user_id=${ids.ada}`)).svg,expected);
    }
  } finally {instance.env.TOKENTRACKER_DASHBOARD_URL=configured;}
});

test("who gets an image follows from who is on the board",async()=>{
  // A user that goes without a name is shown as the board shows them.
  const anon=(await board("total")).entries.find(entry=>entry.user_id===ids.anon);
  assert.equal(anon.display_name,"Anonymous");
  assert.equal((await image(BADGE,`user_id=${ids.anon}&metric=rank`)).title,`Anonymous rank: #${anon.rank}`);
  assert.match((await image(CARD,`user_id=${ids.anon}`)).title,/^Anonymous — /);
  // One that turned the board off has an image for nobody, and it says so, as upstream's does of a private profile.
  assert.deepEqual(await words(BADGE,`user_id=${ids.cy}`),[403,"tokentracker: private"]);
  assert.deepEqual(await words(CARD,`user_id=${ids.cy}`),[403,"profile is private"]);
  // An account with nothing in the period, and one that is no account, have none at all.
  assert.deepEqual(await words(BADGE,`user_id=${ids.dee}`),[404,"tokentracker: not found"]);
  assert.deepEqual(await words(CARD,`user_id=${ids.dee}`),[404,"not found"]);
  assert.deepEqual(await words(BADGE,"user_id="+randomUUID()),[404,"tokentracker: not found"]);
  assert.deepEqual(await words(CARD,"user_id="+randomUUID()),[404,"not found"]);
  // Usage from before the week is no row on the week's board, and is on the board of everything.
  assert.deepEqual(await words(BADGE,`user_id=${ids.earlier}&period=week`),[404,"tokentracker: not found"]);
  assert.equal((await image(BADGE,`user_id=${ids.earlier}&period=total`)).status,200);
  // Back on the board, the image is back by the next ask.
  assert.equal((await instance.request(SWITCH,{enabled:true},ids.cy)).response.status,200);
  assert.equal((await image(BADGE,`user_id=${ids.cy}`)).status,200);
  assert.equal((await image(CARD,`user_id=${ids.cy}`)).status,200);
  await instance.request(SWITCH,{enabled:false},ids.cy);
});

test("an ask that upstream's images refuse is refused in the same words, and a token is not read",async()=>{
  assert.deepEqual(await words(BADGE,""),[400,"tokentracker: bad user_id"]);
  assert.deepEqual(await words(BADGE,"user_id=abc"),[400,"tokentracker: bad user_id"]);
  assert.deepEqual(await words(BADGE,`user_id=${ids.ada}&metric=likes`),[400,"tokentracker: bad metric"]);
  assert.deepEqual(await words(BADGE,`user_id=${ids.ada}&period=year`),[400,"tokentracker: bad period"]);
  assert.deepEqual(await words(CARD,""),[400,"bad user_id"]);
  assert.deepEqual(await words(CARD,`user_id=${ids.ada}&period=day`),[400,"bad period"]);
  // What the card does not ask for it does not read: a `metric` is the badge's.
  assert.equal((await image(CARD,`user_id=${ids.ada}&metric=likes`)).status,200);
  // A refusal is an image too, and is not kept.
  for(const slug of [BADGE,CARD]) {
    const refused=await image(slug,"user_id=abc");
    assert.match(refused.type,/^image\/svg\+xml/);
    assert.match(refused.cache,/max-age=0/);
    const posted=await fetch(instance.base+"/functions/"+slug+`?user_id=${ids.ada}`,{method:"POST"});
    assert.equal(posted.status,405);
    assert.equal((await posted.text()).match(/<title>([^<]*)<\/title>/)[1],slug===BADGE?"tokentracker: method":"method not allowed");
  }
  // Anybody's page may read either.
  assert.equal((await image(BADGE,`user_id=${ids.ada}`)).origin,"*");
  const preflight=await fetch(instance.base+"/functions/"+BADGE+`?user_id=${ids.ada}`,{method:"OPTIONS"});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("access-control-allow-origin"),"*");
  // An <img> sends no token. One sent anyway, the owner's or a stale one, changes nothing.
  const bare=await image(BADGE,`user_id=${ids.ada}&metric=rank`);
  const own=await image(BADGE,`user_id=${ids.ada}&metric=rank`,{authorization:"Bearer "+instance.token(ids.ada)});
  const stale=await image(BADGE,`user_id=${ids.ada}&metric=rank`,{authorization:"Bearer not-a-token"});
  assert.equal(own.svg,bare.svg);
  assert.equal(stale.status,200);
  assert.equal(stale.svg,bare.svg);
  // The owner's card, asked with their token, is the card anybody gets, and their badge stays off while they are off.
  const ownCard=await image(CARD,`user_id=${ids.cy}`,{authorization:"Bearer "+instance.token(ids.cy)});
  assert.deepEqual([ownCard.status,ownCard.title],[403,"profile is private"]);
});

test("where the board cannot be asked who is on it, nobody gets an image",async()=>{
  await instance.db.query("ALTER FUNCTION public.self_host_leaderboard_users(uuid[]) RENAME TO self_host_leaderboard_users_away");
  try {
    assert.deepEqual(await words(BADGE,`user_id=${ids.ada}&metric=rank`),[502,"tokentracker: lookup failed"]);
    assert.deepEqual(await words(CARD,`user_id=${ids.ada}`),[502,"lookup failed"]);
  } finally {await instance.db.query("ALTER FUNCTION public.self_host_leaderboard_users_away(uuid[]) RENAME TO self_host_leaderboard_users");}
  assert.equal((await image(BADGE,`user_id=${ids.ada}&metric=rank`)).status,200);
});

test("the two are built from upstream's drawings and the bundle's handlers, last among the functions and public",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-badge-images-build-"));
  try {
    const built=await buildFunctions(directory);
    // The model groups step is added after the two images; the images stay
    // the last two public functions, and the last two built for a public call.
    assert.deepEqual(built.functions.slice(20,23).map(func=>[func.slug,func.public]),[[BADGE,true],[CARD,true],["tokentracker-model-groups",false]]);
    assert.deepEqual(manifest.publicFunctions.slice(5,7),[BADGE,CARD]);
    const [badge,card]=await Promise.all([BADGE,CARD].map(slug=>fs.readFile(path.join(directory,slug+".js"),"utf8")));
    for(const code of [badge,card]) {
      assert.ok(code.startsWith("module.exports = async function(req)"));
      // Upstream's drawing is in front of each, and its handler — the one that
      // reads the snapshot a job refreshes — is not the entry, and is not there.
      assert.ok(!code.includes("export default async function"));
      for(const literal of ["tokentracker_leaderboard_snapshots","thresholds: [","100000000000"]) assert.ok(!code.includes(literal),"the built function carries "+literal);
      // The bundle's reads the board, and prices a row as the account pages price it.
      assert.match(code,/self_host_leaderboard_rows/);
      assert.match(code,/self_host_leaderboard_users/);
      assert.match(code,/"claude-fable-5-2":\s*\{\s*input:\s*8,\s*output:\s*40,\s*cache_read:\s*0\.2,\s*cache_write:\s*10\s*\}/);
    }
    assert.match(badge,/text-rendering="geometricPrecision"/);
    assert.match(card,/TOP PROVIDERS/);
    // The site upstream's card names, which the handler gives the instance's own in its place.
    assert.match(card,/>tokentracker\.cc<\/text>/);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
test.after(async()=>{await instance?.close();});
