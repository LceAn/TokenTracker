const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { platform } = require("./helpers/self-host-fixture.cjs");
const { buildSql, buildThemeUpgradeSql } = require("../../server/self-host/install.cjs");

test("the theme upgrade accepts step 22, is idempotent and agrees with a later full install", async () => {
  const db = await platform();
  try {
    const all = buildSql();
    const upgrade = buildThemeUpgradeSql();
    const start = all.indexOf("DO $install$", all.indexOf("22-self-host-model-groups"));
    assert.ok(start>0 && all.slice(start).includes("23-self-host-themes"));
    await db.exec(all.slice(0,start)+"COMMIT;");
    const read = async () => (await db.query("SELECT to_regclass('public.tokentracker_themes')::text AS name")).rows[0].name;
    assert.equal(await read(),null);
    await db.exec("UPDATE public.tokentracker_self_host_installations SET checksum='drift' WHERE step='22-self-host-model-groups'");
    await assert.rejects(db.exec(upgrade),/Expected self-host step 22/);
    await db.exec("ROLLBACK;");
    assert.equal(await read(),null);
    const prev = require("../../server/self-host/manifest.cjs").steps().find(step=>step.id==="22-self-host-model-groups");
    const hash = require("node:crypto").createHash("sha256").update(prev.sql).digest("hex");
    await db.query("UPDATE public.tokentracker_self_host_installations SET checksum=$1 WHERE step=$2",[hash,prev.id]);
    await db.exec(upgrade);
    await db.exec(upgrade);
    assert.equal(await read(),"tokentracker_themes");
    await db.exec(all);
  } finally { await db.close(); }
});

test("portable web config validates public keys, rewrites imports and refuses to overwrite a site", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),"tt-config-"));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  fs.copyFileSync(path.resolve(__dirname,"../../server/self-host/configure-web.cjs"),path.join(tmp,"configure-web.cjs"));
  fs.copyFileSync(path.resolve(__dirname,"../dashboard/src/lib/insforge-deployment-config.mjs"),path.join(tmp,"insforge-deployment-config.mjs"));
  const {configure,template}=require(path.join(tmp,"configure-web.cjs"));
  const src=path.join(tmp,"template"), dest=path.join(tmp,"web");
  fs.mkdirSync(path.join(src,"assets"),{recursive:true});
  fs.writeFileSync(path.join(src,"index.html"),template.site+"/assets/a-test.js");
  fs.writeFileSync(path.join(src,"assets/a-test.js"),template.api+" "+template.key+" import('./b-test.js')");
  fs.writeFileSync(path.join(src,"assets/b-test.js"),"export const ok=true");
  const env={VITE_TOKENTRACKER_SITE_URL:"https://demo.example.org",VITE_INSFORGE_BASE_URL:"https://api.example.org",
    VITE_INSFORGE_ANON_KEY:"anon_"+"a".repeat(40)};
  await assert.rejects(configure(src,dest,{...env,VITE_INSFORGE_ANON_KEY:"ik_private"}),/public/);
  await assert.rejects(configure(src,dest,{...env,VITE_TOKENTRACKER_SITE_URL:"https://foo.example/x"}),/HTTPS/);
  await configure(src,dest,env);
  const srcUrl=new URL(fs.readFileSync(path.join(dest,"index.html"),"utf8"));
  assert.equal(srcUrl.origin,env.VITE_TOKENTRACKER_SITE_URL);
  const js=fs.readFileSync(path.join(dest,srcUrl.pathname),"utf8");
  assert.ok(js.includes(env.VITE_INSFORGE_BASE_URL+" "+env.VITE_INSFORGE_ANON_KEY));
  const other=js.match(/\.\/([a-f0-9]{12}-b-test\.js)/)[1];
  assert.ok(fs.existsSync(path.join(dest,"assets",other)));
  await assert.rejects(configure(src,dest,env),/EEXIST/);
});

test("upgrade from the existing theme service retains identities, original works and old client reads", async () => {
  const db = await platform();
  try {
    const all = buildSql();
    const start = all.indexOf("DO $install$", all.indexOf("23-self-host-themes"));
    assert.ok(start>0 && all.slice(start).includes("25-self-host-community"));
    await db.exec(all.slice(0,start)+"COMMIT;");
    const owner = "3e6d5628-be63-4ba0-8d85-64ab6b0c72aa";
    const original = {schema:"tt-pack/v1",name:"Snow",widget:{accent:"auto",bar:"round"}};
    await db.query("INSERT INTO auth.users(id) VALUES ($1)",[owner]);
    const call = async (user,action,id,pack) => (await db.query(
      "SELECT public.self_host_themes($1,$2,$3,$4) AS payload",[user,action,id,pack])).rows[0].payload;
    const {id} = await call(owner,"publish",null,original);
    const prior = (await call(null,"list",null,null)).items;
    assert.equal(prior.length,1);
    await db.exec("BEGIN; UPDATE public.tokentracker_self_host_installations SET checksum='drift' WHERE step='23-self-host-themes'; COMMIT;");
    const upgrade=buildThemeUpgradeSql();
    await assert.rejects(db.exec(upgrade),/Installed step has changed.*23-self-host-themes/);
    await db.exec("ROLLBACK;");
    const step = require("../../server/self-host/manifest.cjs").steps().find(s=>s.id==="23-self-host-themes");
    const hash = require("node:crypto").createHash("sha256").update(step.sql).digest("hex");
    await db.query("UPDATE public.tokentracker_self_host_installations SET checksum=$1 WHERE step=$2",[hash,step.id]);
    await db.exec(upgrade);
    await db.exec(upgrade);
    const current=(await call(null,"list",null,null)).items;
    assert.deepEqual(current,[{...prior[0],stars:0,starred:false}]);
    assert.equal((await call(owner,"get",id,null)).items[0].mine,true);
    assert.deepEqual((await call(null,"get",id,null)).items[0].pack,original);
    await db.exec(all);
    assert.deepEqual((await call(null,"list",null,null)).items,current);
  } finally { await db.close(); }
});
