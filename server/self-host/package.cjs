// Build the independently versioned self-host package from an explicit allowlist.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { root, steps } = require("./manifest.cjs");
const { buildFunctions } = require("./build-functions.cjs");
const { buildSql, buildThemeUpgradeSql } = require("./install.cjs");
const { template } = require("./configure-web.cjs");
const sha = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const server = path.dirname(__dirname);
const dashboard = path.join(root, "dashboard");

async function pack(destination) {
  const version = fs.readFileSync(path.join(server,"VERSION"),"utf8").trim();
  if (!/^\d{4}\.\d{2}\.\d{2}\.\d+$/.test(version)) throw Error("Invalid server/VERSION");
  const name = "TokenTracker-Server-" + version;
  const archive = path.join(destination, name + ".tar.gz");
  if (fs.existsSync(archive) || fs.existsSync(archive+".sha256")) throw Error("Output exists, use a new directory");
  for (const file of [".env",".env.local",".env.production",".env.production.local"]) {
    if (fs.existsSync(path.join(dashboard,file))) throw Error("Use a clean checkout without dashboard environment files");
  }
  fs.mkdirSync(destination,{recursive:true});
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(),"tt-server-"));
  const pkg = path.join(scratch,name);
  try {
    const web = path.join(pkg,"web-template");
    const env = Object.fromEntries(Object.entries(process.env).filter(([k])=>! /^(VITE_|VERCEL|TOKENTRACKER_)/i.test(k)));
    Object.assign(env, {
      VITE_INSFORGE_BASE_URL:template.api, VITE_INSFORGE_ANON_KEY:template.key,
      VITE_TOKENTRACKER_SITE_URL:template.site, VITE_RELEASE_REPO:"LceAn/TokenTracker",
      VITE_APP_VERSION:fs.readFileSync(path.join(root,"FORK_VERSION"),"utf8").trim(),
    });
    for (const args of [["scripts/gen-model-prices.cjs"],["node_modules/vite/bin/vite.js","build","--outDir",web]]) {
      execFileSync(process.execPath,args,{cwd:dashboard,env,stdio:"inherit"});
    }
    const copy = (src, out) => fs.copyFileSync(src,path.join(pkg,out));
    const write = (file,text) => fs.writeFileSync(path.join(pkg,file),text+"\n");
    const json = (file,value) => write(file,JSON.stringify(value,null,2));
    const manifest = await buildFunctions(path.join(pkg,"functions"));
    const theme = manifest.functions.filter(f=>f.slug==="tokentracker-themes");
    if (theme.length!==1) throw Error("Missing theme function");
    fs.mkdirSync(path.join(pkg,"themes"));
    copy(path.join(pkg,"functions",theme[0].file),"themes/"+theme[0].file);
    json("themes/functions.json",{...manifest,functions:theme});
    write("themes/upgrade.sql",buildThemeUpgradeSql());
    write("install.sql",buildSql());
    for (const file of ["deploy-functions.cjs","configure-web.cjs"]) copy(path.join(__dirname,file),file);
    copy(path.join(dashboard,"src/lib/insforge-deployment-config.mjs"),"insforge-deployment-config.mjs");
    copy(path.join(server,"PACKAGE.md"),"README.md");
    copy(path.join(server,"README.md"),"platform.md");
    copy(path.join(server,"README.en.md"),"platform.en.md");
    copy(path.join(server,"../docs/theme-packs.md"),"theme-packs.md");
    const revision=execFileSync("git",["rev-parse","HEAD"],{cwd:server,encoding:"utf8"}).trim();
    json("server.json",{version,revision,webVersion:env.VITE_APP_VERSION,
      schema:steps().at(-1).id,functions:manifest.functions.map(f=>f.slug),themes:"tt-pack/v1"});
    const sums=[];
    for (const file of fs.readdirSync(pkg,{recursive:true}).sort()) {
      const target=path.join(pkg,file), st=fs.lstatSync(target);
      if (st.isDirectory()) continue;
      if (!st.isFile() || /(^|[\\/])(\.env|node_modules)|\.map$/.test(file)) throw Error("Unexpected entry "+file);
      sums.push(sha(target)+"  "+file.split(path.sep).join("/"));
    }
    write("SHA256SUMS",sums.join("\n"));
    execFileSync("tar",["-czf",archive,"-C",scratch,name]);
    fs.writeFileSync(archive+".sha256",sha(archive)+"  "+path.basename(archive)+"\n");
    console.log("Built",archive,"with",manifest.functions.length,"functions");
  } finally {
    fs.rmSync(scratch,{recursive:true,force:true});
  }
}
if (require.main===module) pack(path.resolve(process.argv[2]||"dist-server"))
  .catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={pack};
