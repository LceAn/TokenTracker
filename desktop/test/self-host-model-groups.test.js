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

const SLUG="tokentracker-model-groups",TABLE="tokentracker_model_groups";
const STEP="22-self-host-model-groups";
// The endpoint, asked as the browser asks it: GET reads, POST (or PUT) replaces the list.
const call=(method,body,caller)=>fetch(instance.base+"/functions/"+SLUG,{method,
  headers:{...(caller?{Authorization:"Bearer "+(/^[0-9a-f-]{36}$/i.test(caller)?instance.token(caller):caller)}:{}),"Content-Type":"application/json"},
  ...(body===undefined?{}:{body:typeof body==="string"?body:JSON.stringify(body)})})
  .then(async response=>({response,data:await response.json()}));
const read=(caller)=>call("GET",undefined,caller);
const save=(groups,caller,method="POST")=>call(method,{groups},caller);
const rows=async db=>(await db.query(`SELECT groups,updated_at FROM ${TABLE}`)).rows;

test("the step is appended after the badge profile's, and an instance that had the twenty-one gains it without touching the rest",async()=>{
  const db=await platform();
  try {
    const all=manifest.steps();
    const at=all.findIndex(step=>step.id===STEP);
    assert.equal(all[at-1].id,"21-self-host-badge-profile");
    // What the earlier installer left: its twenty-one steps, each run once and
    // recorded by its checksum.
    await db.exec(`CREATE TABLE public.tokentracker_self_host_installations(
      step text PRIMARY KEY,checksum text NOT NULL,installed_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    for(const step of all.slice(0,at)) {
      await db.exec(step.sql);
      await db.query("INSERT INTO tokentracker_self_host_installations(step,checksum) VALUES($1,$2)",
        [step.id,createHash("sha256").update(step.sql).digest("hex")]);
    }
    assert.equal((await db.query("SELECT to_regclass('tokentracker_model_groups') AS name")).rows[0].name,null);
    // The next run of the installer adds the step it lacks and touches none of the others.
    await install(db);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
    assert.equal((await db.query("SELECT checksum FROM tokentracker_self_host_installations WHERE step='01-private-baseline'")).rows[0].checksum,
      createHash("sha256").update(all[0].sql).digest("hex"));
    // Running it again changes nothing.
    const before=await rows(db);
    await install(db);
    assert.deepEqual(await rows(db),before);
    assert.equal((await db.query("SELECT count(*)::int n FROM tokentracker_self_host_installations")).rows[0].n,all.length);
    assert.equal((await db.query("SELECT to_regclass('tokentracker_model_groups') AS name")).rows[0].name,"tokentracker_model_groups");
  } finally {await db.close();}
});

test("the table is private to the server role, one row per account, and holds a list of groups",async()=>{
  const owner=await instance.user();
  // A direct client role reaches nothing: no grant, and row security is on.
  for(const sql of [`SELECT * FROM ${TABLE}`,`INSERT INTO ${TABLE}(user_id,groups) VALUES('`+owner+`','[]')`]) {
    await assert.rejects(instance.db.transaction(async tx=>{await tx.exec("SET LOCAL ROLE authenticated");await tx.query(sql);}),/permission denied/i);
  }
  const flags=(await instance.db.query(`SELECT relrowsecurity FROM pg_class WHERE oid='${TABLE}'::regclass`)).rows[0].relrowsecurity;
  assert.equal(flags,true);
  // The groups column holds a JSON array only.
  await assert.rejects(instance.db.query(`INSERT INTO ${TABLE}(user_id,groups) VALUES($1,'{}')`,[owner]),/check constraint/i);
  // A row goes with its account, and a second row for the same account is refused.
  const gone=await instance.user();
  await instance.db.query(`INSERT INTO ${TABLE}(user_id,groups) VALUES($1,'[]')`,[gone]);
  await assert.rejects(instance.db.query(`INSERT INTO ${TABLE}(user_id,groups) VALUES($1,'[]')`,[gone]),/duplicate key/i);
  await instance.db.query("DELETE FROM auth.users WHERE id=$1",[gone]);
  assert.equal((await instance.db.query(`SELECT count(*)::int n FROM ${TABLE} WHERE user_id=$1`,[gone])).rows[0].n,0);
});

test("reading needs a signed-in account: no token, a forged one or an expired one is refused",async()=>{
  const owner=await instance.user();
  assert.equal((await read(undefined)).response.status,401);
  assert.equal((await read("not-a-jwt")).response.status,401);
  // Signed with another secret.
  const forged=["{\"alg\":\"HS256\"}","{\"sub\":\""+owner+"\",\"role\":\"authenticated\"}"].map(part=>Buffer.from(part).toString("base64url"));
  forged.push(createHash("sha256").update(forged.join(".")+"other").digest("base64url"));
  assert.equal((await read(forged.join("."))).response.status,401);
  assert.equal((await read(instance.token(owner,"authenticated",Math.floor(Date.now()/1000)-60))).response.status,401);
  assert.equal((await save([{name:"claude-sonnet-4",members:["anthropic/claude-sonnet-4"]}],undefined)).response.status,401);
  // An account that never saved anything reads an empty list.
  const answer=await read(owner);
  assert.deepEqual([answer.response.status,answer.data],[200,{ok:true,groups:[],updatedAt:null}]);
});

test("a list is saved whole, read back as saved, and only ever under the user who sent it",async()=>{
  const owner=await instance.user();
  const other=await instance.user();
  const groups=[
    {name:"claude-sonnet-4",members:["anthropic/claude-sonnet-4","claude-sonnet-4-20250514","ANTHROPIC/Claude-Sonnet-4"]},
    {name:"gpt-5.4",members:["openai/gpt-5.4"]},
  ];
  const saved=await save(groups,owner);
  assert.equal(saved.response.status,200);
  // Case is kept as written; a spelling listed twice or the name again is written once.
  assert.deepEqual(saved.data.groups,[
    {name:"claude-sonnet-4",members:["anthropic/claude-sonnet-4","claude-sonnet-4-20250514"]},
    {name:"gpt-5.4",members:["openai/gpt-5.4"]},
  ]);
  assert.equal(typeof saved.data.updatedAt,"string");
  assert.deepEqual((await read(owner)).data.groups,saved.data.groups);
  // The other account sees none of it, and its own save leaves this one alone.
  assert.deepEqual((await read(other)).data.groups,[]);
  assert.equal((await save([{name:"gemini-3-pro",members:["google/gemini-3-pro"]}],other,"PUT")).response.status,200);
  assert.deepEqual((await read(owner)).data.groups,saved.data.groups);
  // Replacing is a whole replace: what was left out is gone, and the row stays one row.
  const replaced=await save([{name:"gpt-5.4",members:["openai/gpt-5.4","gpt-5.4-2026-01-01"]}],owner);
  assert.equal(replaced.response.status,200);
  assert.deepEqual((await read(owner)).data.groups,[{name:"gpt-5.4",members:["openai/gpt-5.4","gpt-5.4-2026-01-01"]}]);
  assert.equal((await rows(instance.db)).length,2);
  // An empty list is a valid save: it clears the account's merges.
  assert.equal((await save([],owner)).response.status,200);
  assert.deepEqual((await read(owner)).data.groups,[]);
  assert.equal((await rows(instance.db)).length,2);
});

test("what the dashboard's own rules refuse is refused, with the reason and where",async()=>{
  const owner=await instance.user();
  const refused=async(groups,expected,status=400)=>{
    const answer=await save(groups,owner);
    assert.equal(answer.response.status,status,JSON.stringify(answer.data));
    assert.deepEqual(answer.data,{ok:false,...expected});
  };
  await refused("nope",{error:"not_a_list"});
  await refused({groups:"nope"},{error:"not_a_list"});
  await refused([null],{error:"not_an_object",index:0});
  await refused([{name:"  ",members:["a"]}],{error:"name",field:"name",index:0});
  await refused([{name:"a".repeat(201),members:["b"]}],{error:"name",field:"name",index:0});
  await refused([{name:"bad\u0001name",members:["b"]}],{error:"name",field:"name",index:0});
  await refused([{name:"m",members:"b"}],{error:"members",field:"members",index:0});
  await refused([{name:"m",members:Array.from({length:51},(_,i)=>"v"+i)}],{error:"too_many_members",field:"members",index:0});
  // A group of one: only the name itself, or nothing.
  await refused([{name:"m",members:[]}],{error:"member",field:"members",index:0});
  await refused([{name:"m",members:["M"]}],{error:"member",field:"members",index:0});
  // A spelling that is empty, or has a control character in it.
  await refused([{name:"m",members:["ok",""]}],{error:"member",field:"members",index:0});
  await refused([{name:"m",members:[7]}],{error:"member",field:"members",index:0});
  // A spelling in two groups, or as the name of a second group: the later one is named.
  await refused([{name:"m",members:["x"]},{name:"n",members:["X"]}],{error:"duplicate_model",field:"name",model:"X",index:1});
  await refused([{name:"m",members:["x"]},{name:"x",members:["y"]}],{error:"duplicate_model",field:"name",model:"x",index:1});
  // Two groups with the same name.
  await refused([{name:"m",members:["x"]},{name:"M",members:["y"]}],{error:"duplicate_model",field:"name",model:"M",index:1});
  // The same spelling twice inside one group's members is written once, not refused.
  assert.deepEqual((await save([{name:"m",members:["x","X"]}],owner)).data.groups,[{name:"m",members:["x"]}]);
  // More groups than there may be.
  const many=Array.from({length:201},(_,i)=>({name:"g"+i,members:["h"+i]}));
  await refused(many,{error:"too_many_groups"});
  // A body that is not JSON at all.
  const bad=await call("POST","{nope",owner);
  assert.deepEqual([bad.response.status,bad.data],[400,{ok:false,error:"invalid_json"}]);
  // A body over the limit.
  const huge=await call("POST",JSON.stringify({groups:[{name:"big",members:Array.from({length:30},(_,i)=>"x".repeat(190*1024)+i)}]}),owner);
  assert.equal(huge.response.status,413);
  // Nothing of the refused saves was written.
  assert.deepEqual((await read(owner)).data.groups,[{name:"m",members:["x"]}]);
});

test("the function is built with the bundle, private, and read through the table the step made",async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"self-host-model-groups-build-"));
  try {
    const built=await buildFunctions(directory);
    assert.equal(built.functions.length,23);
    assert.deepEqual(built.functions.at(-1),{slug:SLUG,file:SLUG+".js",public:false});
    assert.ok(!manifest.publicFunctions.includes(SLUG));
    const code=await fs.readFile(path.join(directory,SLUG+".js"),"utf8");
    assert.match(code,/"tokentracker_model_groups"/);
    assert.match(code,/verifiedUserIdFromJwt/);
    assert.match(code,/Method not allowed/);
    // The SQL step carries the table and closes it to every client role.
    const step=manifest.steps().find(s=>s.id===STEP);
    assert.match(step.sql,/CREATE TABLE IF NOT EXISTS public\.tokentracker_model_groups/);
    assert.match(step.sql,/ENABLE ROW LEVEL SECURITY/);
    assert.match(step.sql,/GRANT ALL ON public\.tokentracker_model_groups TO project_admin/);
    assert.equal(createHash("sha256").update(step.sql).digest("hex").length,64);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
