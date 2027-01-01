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
