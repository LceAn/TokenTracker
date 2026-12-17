const test=require("node:test");
const assert=require("node:assert/strict");
const {createHash,randomUUID}=require("node:crypto");
const {platform,fixture}=require("./helpers/self-host-fixture.cjs");
const {install}=require("../../server/self-host/install.cjs");
const manifest=require("../../server/self-host/manifest.cjs");
let instance;
test.before(async()=>{instance=await fixture();});
test.after(async()=>{await instance?.close();});

const MERGE="tokentracker-device-merge",TABLE="tokentracker_device_merges";
const call=(body,caller,init={})=>fetch(instance.base+"/functions/"+MERGE,{method:"POST",...init,
  headers:{...(caller?{Authorization:"Bearer "+instance.token(caller)}:{}),"Content-Type":"application/json",...init.headers},
  ...(body===undefined?{}:{body:JSON.stringify(body)})})
  .then(async response=>({response,data:await response.json()}));
// A device of the account, signed in as a client signs in: through the edge
// function, with the slot and the token that come back.
const issue=async(owner,name)=>{
  const result=await instance.request("tokentracker-device-token-issue",{device_name:name,platform:"test",machine_id:randomUUID()},owner);
  assert.equal(result.response.status,200,result.data.error);return result.data;
};
// Usage as it stands in the table: an hour, a source, a model and what went
// through them. All but one of the tokens are input, that one is output, the
// cost is a penny a thousand tokens, and it was one conversation.
const put=async(user,device,rows)=>{for(const [hour,source,model,tokens] of rows) await instance.db.query(
  `INSERT INTO tokentracker_hourly(user_id,device_id,hour_start,source,model,input_tokens,cached_input_tokens,
     cache_creation_input_tokens,output_tokens,reasoning_output_tokens,total_tokens,billable_total_tokens,total_cost_usd,conversations)
   VALUES($1,$2,$3::timestamptz,$4,$5,$6,0,0,1,0,$7,$7,$8,1)`,[user,device,hour,source,model,tokens-1,tokens,Number((tokens/1000).toFixed(6))]);};
const ofDevice=async(user,device)=>(await instance.db.query(
  "SELECT coalesce(sum(total_tokens),0)::int AS tokens,count(*)::int AS rows FROM tokentracker_hourly WHERE user_id=$1 AND device_id=$2",
  [user,device])).rows[0];
const at=async(user,device,hour,source,model)=>(await instance.db.query(
  "SELECT total_tokens::int,input_tokens::int,output_tokens::int,total_cost_usd::text AS cost,cost_coverage FROM tokentracker_hourly WHERE user_id=$1 AND device_id=$2 AND hour_start=$3::timestamptz AND source=$4 AND model=$5",
  [user,device,hour,source,model])).rows[0];
const daysOf=async(user,device)=>(await instance.db.query(
  "SELECT (hour_start AT TIME ZONE 'UTC')::date::text AS day,sum(total_tokens)::int AS tokens FROM tokentracker_hourly WHERE user_id=$1 AND device_id=$2 GROUP BY 1 ORDER BY 1",
  [user,device])).rows.map(row=>[String(row.day),row.tokens]);
const devices=async(user)=>(await instance.db.query(
  "SELECT id,revoked_at IS NOT NULL AS revoked,device_name,name_customized FROM tokentracker_devices WHERE user_id=$1 ORDER BY created_at,id",[user])).rows;
const records=async(user)=>(await instance.db.query(`SELECT source_device_id,target_device_id,source_rows::int AS source_rows,
  source_tokens::int AS source_tokens,target_tokens::int AS target_tokens,duplicate_rows::int AS duplicate_rows,
  duplicate_tokens::int AS duplicate_tokens,added_rows::int AS added_rows,added_tokens::int AS added_tokens,
  cardinality(affected_days) AS days,jsonb_array_length(dropped) AS kept FROM ${TABLE} WHERE user_id=$1`,[user])).rows;
const tokenDevice=async(token)=>(await instance.db.query(
  "SELECT t.device_id FROM tokentracker_device_tokens t WHERE t.token_hash=$1",[createHash("sha256").update(token).digest("hex")])).rows[0].device_id;
const machines=async(user)=>(await instance.db.query("SELECT cloud_list_machines($1,'live',NULL) AS r",[user])).rows[0].r.machine_count;
// One hour of a day, as the ingest takes it.
const ingestRow=(hour,tokens)=>({hour_start:hour,source:"codex",model:"gpt-6",input_tokens:tokens,output_tokens:0,cached_input_tokens:0,
  cache_creation_input_tokens:0,reasoning_output_tokens:0,total_tokens:tokens,billable_total_tokens:tokens,total_cost_usd:0,conversation_count:1});
const upload=(token,rows)=>instance.request("tokentracker-ingest",{buckets:rows},token);
const counted=answer=>({source_rows:answer.source_rows,source_tokens:answer.source_tokens,target_tokens:answer.target_tokens,
  duplicate_rows:answer.duplicate_rows,duplicate_tokens:answer.duplicate_tokens,added_rows:answer.added_rows,added_tokens:answer.added_tokens});

// An account with a machine's own history, hour by hour, and the record of the
// same machine as another server kept it: a total a day, filed under one hour.
// Four days, each a different case:
//   1: what the import has for the day is what the device has, at an hour the device has;
//   2: the import has less for the day than the device does;
//   3: the import has more for the day than the device does;
//   5: a day only the import knows.
const DAY1="2026-10-01",DAY2="2026-10-02",DAY3="2026-10-03",DAY5="2026-10-05";
async function importedBesideOwn(owner) {
  const own=await issue(owner,"E5-1080TI");const imported=await issue(owner,"Win-1080Ti");
  await put(owner,own.device_id,[[DAY1+"T10:00:00Z","codex","gpt-6",100],[DAY1+"T11:00:00Z","codex","gpt-6",150],
    [DAY1+"T12:00:00Z","codex","gpt-6",50],[DAY2+"T09:00:00Z","zcode","GLM-5.3",400],[DAY3+"T08:00:00Z","codex","gpt-6",10]]);
  await put(owner,imported.device_id,[[DAY1+"T12:00:00Z","codex","gpt-6",300],[DAY2+"T12:00:00Z","zcode","GLM-5.3",350],
    [DAY3+"T12:00:00Z","claude","fable",30],[DAY5+"T12:00:00Z","codex","gpt-6",70],[DAY5+"T12:00:00Z","zcode","GLM-5.3",30]]);
  return {own,imported};
}

test("the day totals an import brought are known for the usage the device already has, and the merge counts them once",async()=>{
  const owner=await instance.user();const {own,imported}=await importedBesideOwn(owner);
  const before=await ofDevice(owner,own.device_id);assert.equal(before.tokens,710);
  const preview=await call({source_device_id:imported.device_id,target_device_id:own.device_id,preview:true},owner);
  assert.equal(preview.response.status,200,JSON.stringify(preview.data));
  assert.equal(preview.data.preview,true);
  assert.deepEqual(counted(preview.data),{source_rows:5,source_tokens:780,target_tokens:710,
    duplicate_rows:2,duplicate_tokens:650,added_rows:3,added_tokens:120});
  // A preview is a look: nothing of the account has moved.
  assert.deepEqual(await ofDevice(owner,own.device_id),before);
  assert.equal((await ofDevice(owner,imported.device_id)).tokens,780);
  assert.ok((await devices(owner)).every(device=>!device.revoked));
  assert.deepEqual(await records(owner),[]);
  const merged=await call({source_device_id:imported.device_id,target_device_id:own.device_id},owner);
  assert.equal(merged.response.status,200,JSON.stringify(merged.data));
  assert.equal(merged.data.preview,false);assert.deepEqual(counted(merged.data),counted(preview.data));
  // The days both had keep what the device reported for them, hour by hour:
  // the day total filed under one hour did not stand in for that hour.
  assert.equal((await at(owner,own.device_id,DAY1+"T12:00:00Z","codex","gpt-6")).total_tokens,50);
  assert.equal((await at(owner,own.device_id,DAY1+"T11:00:00Z","codex","gpt-6")).total_tokens,150);
  // The day the import had more of gains the difference, under its own source and model.
  const difference=await at(owner,own.device_id,DAY3+"T12:00:00Z","claude","fable");
  assert.deepEqual([difference.total_tokens,difference.input_tokens,difference.output_tokens],[20,19,1]);
  // The day only the import knew is moved as it was.
  assert.equal((await at(owner,own.device_id,DAY5+"T12:00:00Z","codex","gpt-6")).total_tokens,70);
  const moved=await at(owner,own.device_id,DAY5+"T12:00:00Z","zcode","GLM-5.3");
  assert.deepEqual([moved.total_tokens,moved.input_tokens,moved.output_tokens,Number(moved.cost)],[30,29,1,0.03]);
  // 710 of its own, 20 of the difference, 100 of the day it lacked.
  assert.deepEqual(await ofDevice(owner,own.device_id),{tokens:830,rows:8});
  assert.deepEqual(await ofDevice(owner,imported.device_id),{tokens:0,rows:0});
  const list=await devices(owner);
  assert.equal(list.find(device=>device.id===imported.device_id).revoked,true);
  assert.equal(list.find(device=>device.id===own.device_id).revoked,false);
  // What was not counted again is kept whole with the record of the merge.
  const [record]=await records(owner);
  assert.deepEqual([record.source_rows,record.source_tokens,record.target_tokens,record.duplicate_rows,record.duplicate_tokens,
    record.added_rows,record.added_tokens,record.days,record.kept],[5,780,710,2,650,3,120,4,2]);
});

test("a day the old record has more of adds exactly the difference, split as that day's rows were",async()=>{
  const owner=await instance.user();const own=await issue(owner,"Own");const imported=await issue(owner,"Old");
  await put(owner,own.device_id,[[DAY1+"T10:00:00Z","codex","gpt-6",100],[DAY2+"T10:00:00Z","codex","gpt-6",7],
    [DAY3+"T10:00:00Z","codex","gpt-6",100],[DAY3+"T12:00:00Z","codex","gpt-6",50]]);
  await put(owner,imported.device_id,[[DAY1+"T13:00:00Z","codex","gpt-6",90],[DAY1+"T14:00:00Z","zcode","GLM-5.3",60],
    // A third of two rows of 5 rounds to two tokens apiece: one gives its extra back.
    [DAY2+"T13:00:00Z","codex","gpt-6",5],[DAY2+"T14:00:00Z","codex","gpt-6",5],
    // An hour the device has too: the share lands on that row.
    [DAY3+"T12:00:00Z","codex","gpt-6",200]]);
  const merged=await call({source_device_id:imported.device_id,target_device_id:own.device_id},owner);
  assert.equal(merged.response.status,200,JSON.stringify(merged.data));
  // 150 against 100, then 10 against 7, then 200 against 150: 103 in all, on the five rows of the three days.
  assert.deepEqual([merged.data.added_rows,merged.data.added_tokens],[5,103]);
  assert.deepEqual([(await at(owner,own.device_id,DAY1+"T13:00:00Z","codex","gpt-6")).total_tokens,
    (await at(owner,own.device_id,DAY1+"T14:00:00Z","zcode","GLM-5.3")).total_tokens],[30,20]);
  assert.deepEqual(await daysOf(owner,own.device_id),[[DAY1,150],[DAY2,10],[DAY3,200]]);
  // The share of a row is that row's own proportion, cost included. Each
  // count is rounded on its own: a third of one output token is none.
  const share=await at(owner,own.device_id,DAY1+"T13:00:00Z","codex","gpt-6");
  assert.deepEqual([share.total_tokens,share.input_tokens,share.output_tokens,Number(share.cost)],[30,30,0,0.03]);
  assert.equal((await at(owner,own.device_id,DAY3+"T12:00:00Z","codex","gpt-6")).total_tokens,100);
});

test("which record is merged into which makes no difference to the totals",async()=>{
  const owner=await instance.user();const {own,imported}=await importedBesideOwn(owner);
  const merged=await call({source_device_id:own.device_id,target_device_id:imported.device_id},owner);
  assert.equal(merged.response.status,200,JSON.stringify(merged.data));
  assert.equal((await ofDevice(owner,imported.device_id)).tokens,830);
  // The record that remains holds the larger of the two for every day.
  assert.deepEqual(await daysOf(owner,imported.device_id),[[DAY1,300],[DAY2,400],[DAY3,30],[DAY5,100]]);
});

test("a share that lands on a row carrying a cost report keeps the report valid",async()=>{
  const owner=await instance.user();const own=await issue(owner,"Own");const imported=await issue(owner,"Old");
  const report=JSON.stringify({version:1,reported_usd:0.5,reported_events:2,missing_events:0,allocated_events:0,origins:["grok_ticks"],
    unreported_tokens:{input_tokens:0,cached_input_tokens:0,cache_creation_input_tokens:0,output_tokens:0,reasoning_output_tokens:0}});
  for(const [device,tokens] of [[own.device_id,100],[imported.device_id,150]]) await instance.db.query(
    `INSERT INTO tokentracker_hourly(user_id,device_id,hour_start,source,model,input_tokens,cached_input_tokens,cache_creation_input_tokens,
       output_tokens,reasoning_output_tokens,total_tokens,total_cost_usd,conversations,cost_coverage)
     VALUES($1,$2,$3::timestamptz,'grok','grok-4',$4,0,0,1,0,$5,0.5,1,$6::jsonb)`,[owner,device,DAY1+"T12:00:00Z",tokens-1,tokens,report]);
  const merged=await call({source_device_id:imported.device_id,target_device_id:own.device_id},owner);
  assert.equal(merged.response.status,200,JSON.stringify(merged.data));
  const row=await at(owner,own.device_id,DAY1+"T12:00:00Z","grok","grok-4");
  assert.equal(row.total_tokens,150);
  // What was added brings no cost of its own, and counts as tokens the report does not cover.
  assert.equal(Number(row.cost),0.5);
  assert.deepEqual([row.cost_coverage.reported_usd,row.cost_coverage.missing_events,row.cost_coverage.unreported_tokens.input_tokens],[0.5,1,50]);
});

test("the old record's tokens go on uploading into the record that remains, and the two count as one machine",async()=>{
  const owner=await instance.user();const {own,imported}=await importedBesideOwn(owner);
  assert.equal(await machines(owner),2);
  assert.equal((await upload(imported.token,[ingestRow("2026-10-20T10:00:00Z",40)])).response.status,200);
  const merged=await call({source_device_id:imported.device_id,target_device_id:own.device_id},owner);
  assert.equal(merged.response.status,200,JSON.stringify(merged.data));
  assert.equal(await tokenDevice(imported.token),own.device_id);
  assert.equal(await machines(owner),1);
  assert.equal((await upload(imported.token,[ingestRow("2026-10-20T11:00:00Z",40)])).response.status,200);
  assert.equal((await at(owner,own.device_id,"2026-10-20T11:00:00Z","codex","gpt-6")).total_tokens,40);
  // The device that remains uploads as before.
  assert.equal((await upload(own.token,[ingestRow("2026-10-21T11:00:00Z",15)])).response.status,200);
  assert.equal(await machines(owner),1);
  // A record merged away is gone from the account's devices: a second merge names none.
  const again=await call({source_device_id:imported.device_id,target_device_id:own.device_id},owner);
  assert.deepEqual([again.response.status,again.data.code,again.data.ok],[404,"cloud_device_not_found",false]);
});

test("a name the account chose for the old record is kept by the record that remains",async()=>{
  const owner=await instance.user();const own=await issue(owner,"E5-1080TI");const imported=await issue(owner,"Win-1080Ti");
  const renamed=await instance.request("tokentracker-device-rename",{device_id:imported.device_id,device_name:"主机"},owner);
  assert.equal(renamed.response.status,200,renamed.data.error);
  await put(owner,imported.device_id,[[DAY1+"T12:00:00Z","codex","gpt-6",70]]);
  const merged=await call({source_device_id:imported.device_id,target_device_id:own.device_id},owner);
  assert.equal(merged.response.status,200,JSON.stringify(merged.data));
  const kept=(await devices(owner)).find(device=>device.id===own.device_id);
  assert.deepEqual([kept.device_name,kept.name_customized],["主机",true]);
});

test("the merge is asked for by the owner of both records, with two different records, and says so otherwise",async()=>{
  const owner=await instance.user();const stranger=await instance.user();
  const own=await issue(owner,"Own");const imported=await issue(owner,"Old");const foreign=await issue(stranger,"Theirs");
  const ids={source_device_id:imported.device_id,target_device_id:own.device_id};
  const refused=async(body,caller,status,code)=>{const answer=await call(body,caller);
    assert.deepEqual([answer.response.status,answer.data.code,answer.data.ok],[status,code,false],JSON.stringify(answer.data));};
  await refused(ids,undefined,401,"sign_in_required");
  await refused({...ids,source_device_id:own.device_id},owner,400,"cloud_device_merge_invalid_request");
  await refused({target_device_id:own.device_id},owner,400,"cloud_device_merge_invalid_request");
  await refused({...ids,preview:"yes"},owner,400,"cloud_device_merge_invalid_request");
  // Another account's record is not found, whichever side of the merge it is named on.
  await refused({source_device_id:foreign.device_id,target_device_id:own.device_id},owner,404,"cloud_device_not_found");
  await refused({source_device_id:imported.device_id,target_device_id:foreign.device_id},owner,404,"cloud_device_not_found");
  await refused(ids,stranger,404,"cloud_device_not_found");
  assert.ok((await devices(owner)).every(device=>!device.revoked));
  assert.deepEqual(await records(owner),[]);
  const method=await call(undefined,owner,{method:"GET"});
  assert.deepEqual([method.response.status,method.data.code],[405,"method_not_allowed"]);
});

test("the step is appended, an instance that had the eighteen gains it, and neither the function nor the table is open to a client role",async()=>{
  const db=await platform();
  try {
    const all=manifest.steps();
    // The step comes where it was appended, after the eighteen before it;
    // what was appended after it is not this test's.
    const merge=all.findIndex(step=>step.id==="19-self-host-device-merge");
    assert.equal(all[merge-1].id,"18-self-host-device-badges");
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,merge)) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",
        [step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    assert.equal((await db.query("SELECT to_regclass('public.tokentracker_device_merges') AS name")).rows[0].name,null);
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations WHERE step='19-self-host-device-merge'")).rows[0].n,1);
    const rights=(await db.query(`SELECT has_function_privilege('anon','public.cloud_merge_device_usage(uuid,text,uuid,uuid,boolean)','EXECUTE') AS anon_call,
      has_function_privilege('authenticated','public.cloud_merge_device_usage(uuid,text,uuid,uuid,boolean)','EXECUTE') AS user_call,
      has_function_privilege('project_admin','public.cloud_merge_device_usage(uuid,text,uuid,uuid,boolean)','EXECUTE') AS server_call,
      has_table_privilege('authenticated','public.tokentracker_device_merges','SELECT') AS user_read`)).rows[0];
    assert.deepEqual(rights,{anon_call:false,user_call:false,server_call:true,user_read:false});
    // The request the edge function makes of a record merged into itself.
    await db.exec("SET ROLE project_admin");
    const same=(await db.query("SELECT cloud_merge_device_usage($1,'live',$2,$2,false) AS r",[randomUUID(),randomUUID()])).rows[0].r;
    assert.deepEqual([same.ok,same.code,same.status],[false,"cloud_device_merge_invalid_request",400]);
  } finally {await db.close();}
});
