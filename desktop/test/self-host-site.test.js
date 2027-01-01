const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { buildSync } = require("esbuild");
const { inlineHashes, headers } = require("../../server/self-host/security-headers.cjs");
const { prepareSite, pages } = require("../../server/self-host/prepare-site.cjs");
const { prepareDocs, guides, render } = require("../../server/self-host/site-docs.cjs");

const server = path.resolve(__dirname,"../../server");
const fixture = t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tt-site-"));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  return dir;
};

test("every published example passes the exact public theme pack parser", t => {
  const dir=fixture(t);
  const outfile=path.join(dir,"parse.cjs");
  buildSync({entryPoints:[path.resolve(__dirname,"../dashboard/src/lib/theme/pack.ts")],outfile,
    bundle:true,platform:"node",format:"cjs"});
  const { parsePack }=require(outfile);
  const markdown=fs.readFileSync(path.join(server,"../docs/theme-packs.md"),"utf8");
  const examples=[...markdown.matchAll(/```json([\s\S]+?)```/g)].map(match=>JSON.parse(match[1]));
  assert.equal(examples.length,5);
  const [bar,timer,calendar,pet,paper]=examples.map(input=>parsePack(input,true));
  assert.deepEqual(bar.menubar.shortcuts,["themes","community","dashboard"]);
  assert.equal(calendar.widget.kind,"calendar");
  assert.equal(timer.widget.minutes,35);
  assert.equal(pet.pet.sprite.rows.length,12);
  assert.equal(paper.dashboard.edge,"outline");
  for (const value of [bar,timer,calendar,pet,paper]) assert.deepEqual(value,parsePack(JSON.parse(JSON.stringify(value)),true));
});

test("site metadata, sitemap, guides and script hashes survive direct navigation", t => {
  const dir=fixture(t);
  const api="https://api.example.net", origin="https://web.example.net";
  const inline="<script>boot()\r\n</script>";
  const html='<html lang="en"><head><title>Old</title><link rel="canonical" href="x"><script type="application/ld+json">{}</script></head><body>'+
    '<main class="aeo-seed-content">OLD LANDING</main>'+inline+'<script type="module" src="/assets/boot.js"></script></body></html>';
  fs.writeFileSync(path.join(dir,"index.html"),html);
  fs.writeFileSync(path.join(dir,"share.html"),"<script>share()</script>");
  fs.mkdirSync(path.join(dir,"achievements"));
  prepareSite(dir,origin);
  prepareDocs(dir,server,"2027.01.01.1");
  const read=file=>fs.readFileSync(path.join(dir,file),"utf8");
  const sitemap=read("sitemap.xml");
  for (const [file,label,,privatePage] of pages) {
    const slug=file==="index" ? "" : file.replace(/\/index$/,"");
    const page=read(file+".html");
    assert.ok(page.includes(label) && page.includes('rel="canonical" href="'+origin+'/'+slug+'"'));
    assert.equal(page.includes("OLD LANDING"),false);
    assert.equal(page.includes("noindex"),!!privatePage);
    assert.equal(sitemap.includes("<loc>"+origin+"/"+slug+"</loc>"),!privatePage);
    assert.deepEqual(inlineHashes(page),inlineHashes(inline));
  }
  for(const [id] of guides) {
    const url="/docs/"+id+".html";
    const page=read(url);
    assert.ok(sitemap.includes(url));
    assert.ok(page.includes("aria-current") && page.includes("<h1"));
    assert.doesNotMatch(page,/<script|href="javascript:|<iframe/i);
    for (const [,link] of page.matchAll(/href="(\/docs\/[^"]+)"/g)) assert.ok(fs.existsSync(path.join(dir,link)),link);
  }
  const escaped=render("# <strong>x</strong>\n\n[o](javascript:foo)\n\n```html\n<b>bad</b>\n```","signin","1");
  assert.doesNotMatch(escaped,/<strong>x<|<b>|href="javascript:/);
  assert.ok(escaped.includes("&lt;b&gt;"));
  assert.throws(()=>render("# title\n```","x","1"),/incomplete/);
  const policy=headers(dir,api);
  assert.ok(policy.includes("script-src 'self' "+inlineHashes(inline)[0]));
  assert.ok(policy.includes("wss://api.example.net") && policy.includes("no-referrer"));
  assert.doesNotMatch(policy,/unsafe-eval|script-src [^;]*unsafe-inline/);
  assert.throws(()=>headers(dir,api+'"; bad'),/HTTPS/);
  fs.writeFileSync(path.join(dir,"index.html"),html+"<script>unreviewed()</script>");
  assert.throws(()=>headers(dir,api),/Review changed/);
});

test("sign-in tool creates a private blank template once and supports a no-key preview", t => {
  const dir=fixture(t), file=path.join(dir,"signin.env");
  const cli=path.join(server,"self-host/configure-signin.cjs");
  const options={encoding:"utf8",env:{...process.env,INSFORGE_ACCESS_API_KEY:""}};
  execFileSync(process.execPath,[cli,"--init",file],options);
  assert.equal(fs.readFileSync(file,"utf8"),fs.readFileSync(path.join(server,"self-host/signin.env.example"),"utf8"));
  if(process.platform!=="win32")assert.equal(fs.statSync(file).mode&0o077,0);
  fs.writeFileSync(file,"GITHUB_CLIENT_ID=test\nGITHUB_CLIENT_SECRET=private_example_value\n");
  const retry=spawnSync(process.execPath,[cli,"--init",file],options);
  assert.equal(retry.status,1);
  assert.ok(fs.readFileSync(file,"utf8").includes("private_example_value"));
  const result=execFileSync(process.execPath,[cli,"--plan","--api","http://127.0.0.1:7130",
    "--public-api","https://api.example.net","--dashboard-url","https://site.example.net","--providers-file",file],options);
  assert.match(result,/github\/callback · pair supplied/);
  assert.doesNotMatch(result,/private_example_value|http:\/\/127.0.0.1/);
});
