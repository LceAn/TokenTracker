const fs=require("node:fs/promises");
const path=require("node:path");
const {createRequire}=require("node:module");
const {builtinModules}=require("node:module");
const {root,privateFunctions,publicFunctions,handlerFunctions,leaderboardHelpersSource,leaderboardHandlersStart}=require("./manifest.cjs");
// esbuild belongs to the npm package in desktop/, so resolve it from there
// instead of from this folder.
const {build}=createRequire(path.join(root,"package.json"))("esbuild");
async function buildFunctions(directory) {
  await fs.mkdir(directory,{recursive:true});
  const lock=JSON.parse(await fs.readFile(path.join(root,"package-lock.json"),"utf8"));
  const alipayRoot=path.join(root,"node_modules/alipay-sdk");
  const waffoRoot=path.join(root,"node_modules/@waffo/pancake-ts");
  const urllibRoot=path.join(root,"node_modules/urllib");
  const urllib=JSON.parse(await fs.readFile(path.join(urllibRoot,"package.json"),"utf8"));
  const waffo=JSON.parse(await fs.readFile(path.join(waffoRoot,"package.json"),"utf8"));
  const alipay=JSON.parse(await fs.readFile(path.join(alipayRoot,"package.json"),"utf8"));
  if(alipay.version!=="4.14.0"||urllib.version!=="4.9.1"||lock.packages["node_modules/urllib"]?.version!=="4.9.1"||
    waffo.version!=="0.25.0"||lock.packages["node_modules/@waffo/pancake-ts"]?.version!=="0.25.0")throw Error("Self-host builds require Alipay SDK 4.14.0, urllib 4.9.1 and Waffo SDK 0.25.0");
  const licenses="/*! Alipay SDK 4.14.0\n"+(await fs.readFile(path.join(alipayRoot,"LICENSE.txt"),"utf8")).replace(/\*\//g,"* /")+"*/\n"+
    "/*! urllib 4.9.1\n"+(await fs.readFile(path.join(urllibRoot,"LICENSE"),"utf8")).replace(/\*\//g,"* /")+"*/\n"+
    "/*! Waffo SDK 0.25.0\n"+(await fs.readFile(path.join(waffoRoot,"LICENSE"),"utf8")).replace(/\*\//g,"* /")+"*/\n";
  const entries=[];
  for(const slug of privateFunctions) {
    const runtimeImports=new Set();
    const ownDashboard={name:"self-host-device-origin",setup(builder){
      builder.onResolve({filter:/^npm:/},args=>{
        const specifier=args.path==="npm:@insforge/sdk"?"npm:@insforge/sdk@1.4.5":args.path;
        if(specifier==="npm:alipay-sdk@4.14.0")return {path:path.join(alipayRoot,"dist/esm/index.js")};
        if(specifier==="npm:@waffo/pancake-ts@0.25.0")return {path:path.join(waffoRoot,"dist/index.js")};
        if(specifier!=="npm:@insforge/sdk@1.4.5")throw Error("Review the new self-host runtime dependency: "+specifier);
        runtimeImports.add(specifier);
        return {path:specifier,external:true};
      });
      builder.onResolve({filter:/^[^./]/},async args=>{
        const alipayImport=args.importer.startsWith(alipayRoot+path.sep);
        const urllibImport=args.importer.startsWith(urllibRoot+path.sep);
        if(!alipayImport&&!urllibImport&&!args.importer.startsWith(waffoRoot+path.sep))return;
        if(args.path.startsWith("node:")||builtinModules.includes(args.path)) {
          const specifier=args.path.startsWith("node:")?args.path:"node:"+args.path;
          runtimeImports.add(specifier);return {path:specifier,external:true};
        }
        const name=args.path.startsWith("@")?args.path.split("/").slice(0,2).join("/"):args.path.split("/")[0];
        if(alipayImport&&name==="urllib")return {path:path.join(urllibRoot,"dist/esm/index.js")};
        if(!(alipayImport?alipay.dependencies[name]:urllibImport?urllib.dependencies[name]:false))throw Error("Unreviewed payment runtime dependency: "+name);
        const resolve=createRequire(args.importer);
        let packageDirectory=path.dirname(resolve.resolve(name));let info;
        while(packageDirectory.startsWith(root+path.sep)) {
          try {const candidate=JSON.parse(await fs.readFile(path.join(packageDirectory,"package.json"),"utf8"));
            const candidatePath=path.relative(root,packageDirectory).split(path.sep).join("/");
            if(candidate.name===name&&lock.packages[candidatePath]){info=candidate;break;}}catch {}
          packageDirectory=path.dirname(packageDirectory);
        }
        const version=info?.version;
        const packagePath=path.relative(root,packageDirectory).split(path.sep).join("/");
        if(!version||lock.packages[packagePath]?.version!==version)throw Error("Installed payment dependency differs from the lockfile: "+name);
        const specifier="npm:"+name+"@"+version+args.path.slice(name.length);
        runtimeImports.add(specifier);return {path:specifier,external:true};
      });
      builder.onLoad({filter:/tokentracker-device-flow-authorize\.ts$/},async args=>{
        let contents=await fs.readFile(args.path,"utf8");
        const anchor="  const client = createClient({";
        const uri='verification_uri: "https://www.tokentracker.cc/device",';
        const complete='verification_uri_complete: `https://www.tokentracker.cc/device?user_code=${encodeURIComponent(user_code)}`,';
        if(!contents.includes(anchor)||!contents.includes(uri)||!contents.includes(complete))throw Error("Device authorization source changed; review its self-host origin adaptation");
        contents=contents.replace(anchor,`  let verificationUri: string;
  try {
    const dashboard = new URL(Deno.env.get("TOKENTRACKER_DASHBOARD_URL") || "");
    if (dashboard.username || dashboard.password ||
      (dashboard.protocol !== "https:" && !(dashboard.protocol === "http:" && ["localhost","127.0.0.1"].includes(dashboard.hostname)))) {
      return json({error:"self-host dashboard URL must use HTTPS"},500);
    }
    verificationUri = new URL("/device",dashboard).toString();
  } catch { return json({error:"self-host dashboard URL is required"},500); }
`+anchor).replaceAll(uri,"verification_uri: verificationUri,")
          .replaceAll(complete,'verification_uri_complete: verificationUri + "?user_code=" + encodeURIComponent(user_code),');
        return {contents,loader:"ts",resolveDir:path.dirname(args.path)};
      });
      // Five functions have a handler of the bundle's own, in functions/.
      // What each takes of upstream's file is said in the manifest: what it
      // defines before its handler, or all of it with the handler kept under
      // another name. The place where that handler starts is looked for
      // first: a source that moved where it starts is to be looked at, not
      // built.
      builder.onResolve({filter:/^self-host-handler:/},args=>({path:args.path,namespace:"self-host-handler"}));
      builder.onLoad({filter:/^self-host-handler:/,namespace:"self-host-handler"},async args=>{
        const slug=args.path.slice("self-host-handler:".length);
        const {before,whole,what}=handlerFunctions[slug];
        const handler=await fs.readFile(path.join(__dirname,"functions",slug+".ts"),"utf8");
        const upstream=await fs.readFile(path.join(root,before??whole),"utf8");
        if(upstream.split(leaderboardHandlersStart).length!==2)
          throw Error(what+" source changed; review where its handler starts");
        const contents=before
          ?upstream.slice(0,upstream.indexOf(leaderboardHandlersStart))+"\n"+handler
          :upstream.replace(leaderboardHandlersStart,"async function upstreamHandler(req: Request): Promise<Response> {")+"\n"+handler;
        return {contents,loader:"ts",resolveDir:path.join(root,"dashboard/edge-patches")};
      });
      builder.onResolve({filter:/^self-host-leaderboard-shared$/},()=>({path:path.join(__dirname,"functions/leaderboard.ts")}));
      // The two images price the rows of the board as the account pages price
      // a row, with what upstream's profile function defines before its
      // handler — the board's own two have it in front of them, and for these
      // it is a module of their own, reached by this name, that gives the
      // pricing and the client.
      builder.onResolve({filter:/^self-host-board-pricing$/},()=>({path:"self-host-board-pricing",namespace:"self-host-pricing"}));
      builder.onLoad({filter:/^self-host-board-pricing$/,namespace:"self-host-pricing"},async()=>{
        const upstream=await fs.readFile(path.join(root,leaderboardHelpersSource),"utf8");
        if(upstream.split(leaderboardHandlersStart).length!==2)throw Error("Leaderboard profile source changed; review where its handler starts");
        for(const name of ["function getClient()","function computeRowCost("])if(!upstream.includes(name))throw Error("Leaderboard profile source changed: "+name.slice(9)+" is not there; review what the images price with");
        return {contents:upstream.slice(0,upstream.indexOf(leaderboardHandlersStart))+"\nexport { computeRowCost, getClient };\n",loader:"ts",resolveDir:path.join(root,"dashboard/edge-patches")};
      });
    }};
    const entry=handlerFunctions[slug]?"self-host-handler:"+slug:path.join(root,"dashboard/edge-patches",slug+".ts");
    const output=await build({entryPoints:[entry],write:false,bundle:true,format:"iife",globalName:"__selfHostHandler",
      // The self-host worker serializes responses with text(), including binary gzip.
      define:slug==="tokentracker-account-model-breakdown"?{CompressionStream:"undefined"}:{},
      // The path comments esbuild writes follow the package root, so the output does not depend on the caller's working directory.
      absWorkingDir:root,
      platform:"neutral",target:"es2022",plugins:[ownDashboard],logLevel:"silent"});
    if(slug==="tokentracker-billing")runtimeImports.add("node:buffer");
    const imports=Array.from(runtimeImports).sort().map(specifier=>`${JSON.stringify(specifier)}: ${specifier==="node:buffer"
      ? '(mod => ({ __esModule: true, ...mod, File: mod.File || globalThis.File }))(await import("node:buffer"))'
      : `{ __esModule: true, ...await import(${JSON.stringify(specifier)}) }`}`).join(",\n");
    const code=`module.exports = async function(req) {
  return await (async (__selfHostPlatformDeno) => {
    const Deno = { env: { get(key) {
      if (key === "INSFORGE_BASE_URL") return __selfHostPlatformDeno.env.get("INSFORGE_INTERNAL_URL") || __selfHostPlatformDeno.env.get(key);
      if (key === "INSFORGE_SERVICE_ROLE_KEY") return __selfHostPlatformDeno.env.get(key) || __selfHostPlatformDeno.env.get("API_KEY");
      return __selfHostPlatformDeno.env.get(key);
    } } };
    const __selfHostModules = { ${imports} };
    const require = specifier => {
      if (!Object.hasOwn(__selfHostModules,specifier)) throw new Error("Unknown self-host runtime module: " + specifier);
      return __selfHostModules[specifier];
    };
    ${slug==="tokentracker-billing"?'const Buffer = __selfHostModules["node:buffer"].Buffer;\n'+licenses:""}
    ${output.outputFiles[0].text}
    return await __selfHostHandler.default(req);
  })(Deno);
};\n`;
    await fs.writeFile(path.join(directory,slug+".js"),code);
    entries.push({slug,file:slug+".js",public:publicFunctions.includes(slug)});
  }
  const manifest={schemaVersion:1,mode:"self_hosted",functions:entries,
    serverSecrets:["INSFORGE_BASE_URL","INSFORGE_SERVICE_ROLE_KEY","ANON_KEY","JWT_SECRET or JWT_PUBLIC_KEY","TOKENTRACKER_DASHBOARD_URL"],
    dashboardBuildVariables:["VITE_INSFORGE_BASE_URL","VITE_INSFORGE_ANON_KEY","VITE_TOKENTRACKER_SITE_URL"],
    excluded:["official community publishing","payment provider webhooks","billing merchant credentials"]};
  await fs.writeFile(path.join(directory,"functions.json"),JSON.stringify(manifest,null,2)+"\n");
  return manifest;
}
if(require.main===module) {
  const directory=path.resolve(process.argv[2]||path.join(root,".tmp/self-host-functions"));
  buildFunctions(directory).then(manifest=>console.log(`Built ${manifest.functions.length} private self-host functions in ${directory}`))
    .catch(error=>{console.error(error.message);process.exitCode=1});
}
module.exports={buildFunctions};
