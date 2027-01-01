#!/usr/bin/env node
// Puts the ways of signing in with another account — GitHub, Google, Microsoft —
// on an InsForge instance through its management API, and checks that a sign-in
// can start from the web page and from the desktop app. The platform keeps
// these in its database. Its .env is read once, when it starts and a way is not
// configured yet, so filling the file in later changes nothing: that is what
// this script is for. The admin key and the client secrets come from files, so
// none of them appears on a command line or in what the script prints.
//
//   node server/self-host/configure-signin.cjs --api https://api.example.com --key-file ./admin-key \
//        --providers-file ./signin.env --dashboard-url https://dashboard.example.com
//
// Without --providers-file no provider is changed; without --dashboard-url the
// addresses a sign-in may return to are left alone. With neither it only reports.
const crypto=require("node:crypto");
const { management:client, checkedOrigin, privateFile }=require("./admin-request.cjs");

// [the provider as the instance names it, the part its two variables share].
// The names are InsForge's own, so its .env can serve as the file once those
// lines are filled in: every other line is passed over without being read.
const PROVIDERS=[["github","GITHUB"],["google","GOOGLE"],["microsoft","MICROSOFT"]];
// Where the desktop apps return to once the provider is done. The web page
// returns to its own origin.
const APP_REDIRECT="tokentracker://auth/callback";

const sameUrl=(a,b)=>String(a).replace(/\/+$/,"")===String(b).replace(/\/+$/,"");

function providerValues(text) {
  const wanted=new Set(PROVIDERS.flatMap(([,prefix])=>[prefix+"_CLIENT_ID",prefix+"_CLIENT_SECRET"]));
  const values={};
  for(const raw of text.replace(/^\uFEFF/,"").split(/\r?\n/)) {
    const match=/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/.exec(raw);
    if(!match||!wanted.has(match[1]))continue;
    let value=match[2].trim();
    if(value.length>=2&&((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'"))))value=value.slice(1,-1);
    if (Object.hasOwn(values,match[1])) throw Error("Duplicate OAuth setting: "+match[1]);
    values[match[1]]=value;
  }
  return values;
}

function providerNames(values) {
  return [...new Set(values.map(v => String(v ?? "").toLowerCase())
    .filter(v => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(v)))];
}

async function listProviders(call,said) {
  const response=await call("GET","/auth/oauth/configs");
  if(response.status!==200||!Array.isArray(response.json?.data))throw Error("Listing the sign-in providers failed (HTTP "+response.status+"): "+said(response));
  return providerNames(response.json.data.map(config=>config?.provider));
}

// The instance accepts any address to return to while its list is empty, and
// an explicit list scopes the web entry, account recovery and native app.
// Keep existing destinations and stop for manual review of wildcards.
async function allowRedirects(call,dashboardUrl,said,checkOnly,minimum) {
  const response=await call("GET","/auth/config");
  if(response.status!==200||!response.json||typeof response.json!=="object")throw Error("Reading the sign-in settings failed (HTTP "+response.status+"): "+said(response));
  if (!Array.isArray(response.json.allowedRedirectUrls)) throw Error("Missing redirect settings");
  const current=response.json.allowedRedirectUrls.map(String);
  if(current.some(value=>value.includes("*"))) throw Error("Review wildcard redirects before enabling sign-in");
  const wanted=[dashboardUrl,APP_REDIRECT,dashboardUrl+"/reset-password",dashboardUrl+"/login"];
  const missing=wanted.filter(url=>!current.some(entry=>sameUrl(entry,url)));
  const currentLength=response.json.passwordMinLength;
  const raise = minimum && (!Number.isInteger(currentLength) || currentLength < minimum);
  if(checkOnly || (!missing.length&&!raise)) {
    return {changed:false,wasOpen:current.length===0,now:current,ready:!missing.length&&!raise,minimum:currentLength};
  }
  const patch={};
  if (missing.length) patch.allowedRedirectUrls=[...current,...missing];
  if (raise) patch.passwordMinLength=minimum;
  const saved=await call("PUT","/auth/config",patch);
  if(saved.status!==200||!Array.isArray(saved.json?.allowedRedirectUrls))throw Error("Setting the addresses a sign-in may return to failed (HTTP "+saved.status+"): "+said(saved));
  const now=saved.json.allowedRedirectUrls.map(String);
  if (![...current,...wanted].every(v=>now.some(x=>sameUrl(v,x))) || (minimum && !(saved.json.passwordMinLength>=minimum))) {
    throw Error("Updated sign-in settings did not pass verification");
  }
  return {changed:true,wasOpen:current.length===0,now,ready:true,minimum:saved.json.passwordMinLength};
}

// Asks the instance to start a sign-in the way the page and the app do, and
// stops there: nothing goes to the provider. InsForge answers 400 when it
// refuses the address to return to, and 500 when the way has no application.
async function checkRedirect(call,provider,redirect,challenge,said) {
  const query=new URLSearchParams({redirect_uri:redirect,code_challenge:challenge});
  const response=await call("GET","/auth/oauth/"+provider+"?"+query);
  if(response.status!==200||typeof response.json?.authUrl!=="string")return {ok:false,status:response.status,callback:"",detail:said(response)};
  let callback="";
  try{callback=new URL(response.json.authUrl).searchParams.get("redirect_uri")||""}catch{ /* said below as not given */ }
  return {ok:!!callback,status:200,callback,detail:""};
}

async function configureSignin({api,publicApi,key,providers={},dashboardUrl,checkOnly=false,plan=false,minimum,log=()=>{},fetchImpl=fetch,challenge=crypto.randomBytes(32).toString("base64url")}) {
  const wanted={};
  for(const [provider,prefix] of PROVIDERS) {
    const clientId=providers[prefix+"_CLIENT_ID"],clientSecret=providers[prefix+"_CLIENT_SECRET"];
    if(!clientId&&!clientSecret)continue;
    if(typeof clientId!=="string"||!clientId.trim()||typeof clientSecret!=="string"||!clientSecret.trim())
      throw Error(prefix+"_CLIENT_ID and "+prefix+"_CLIENT_SECRET go together, and "+provider+" has only one of them: nothing was changed");
    wanted[provider]={clientId:clientId.trim(),clientSecret:clientSecret.trim()};
  }
  const web=checkedOrigin(publicApi||api);
  const page=dashboardUrl?checkedOrigin(dashboardUrl,"Dashboard",true):"";
  if (minimum !== undefined && (!Number.isInteger(minimum) || minimum<8 || minimum>64 || !page)) {
    throw Error("Use --minimum 8..64 with --dashboard-url");
  }
  if (plan) {
    checkedOrigin(api);
    for (const [name] of PROVIDERS) log(name+" · "+web+"/api/auth/oauth/"+name+"/callback · "+(wanted[name]?"pair supplied":"unchanged"));
    if (page) log("Return destinations: "+page+", "+page+"/reset-password, "+page+"/login, "+APP_REDIRECT);
    if (minimum) log("Minimum password length: "+minimum+" (increase only)");
    return {results:[],checks:[],plan:true};
  }
  // Only describe status and operation. An error body may contain submitted credentials.
  const said=()=>"management request was not accepted";
  const call=client(api,key,fetchImpl);
  const before=await listProviders(call,said);
  log("sign-in providers on the instance: "+(before.length?before.join(", "):"none"));
  let redirects=null;
  if (page) {
    redirects=await allowRedirects(call,page,said,checkOnly,minimum);
    log("web and desktop returns: "+(redirects.ready?"verified":"incomplete")+", destinations: "+redirects.now.length);
    if (Number.isInteger(redirects.minimum)) log("Minimum password length: "+redirects.minimum);
  }
  const results=[];
  for(const [provider,prefix] of PROVIDERS) {
    if(checkOnly || !wanted[provider]) {
      if(!before.includes(provider))log(provider+": no application given, left as it is");
      continue;
    }
    const exists=before.includes(provider);
    const response=await call(exists?"PUT":"POST",exists?"/auth/oauth/"+provider+"/config":"/auth/oauth/configs",
      exists?wanted[provider]:{provider,...wanted[provider],useSharedKey:false});
    if(response.status!==200||String(response.json?.provider).toLowerCase()!==provider)
      throw Error((exists?"Updating ":"Adding ")+provider+" failed (HTTP "+response.status+"): "+said(response));
    results.push({provider,action:exists?"updated":"created"});
    log(provider+" "+(exists?"updated":"added"));
  }

  const after=await listProviders(call,said);
  const checks=[];
  for(const provider of after) {
    // The address the instance sends the provider is the one to register there.
    const expected=web+"/api/auth/oauth/"+provider+"/callback";
    for(const [where,redirect] of [["web page",page],["desktop app",APP_REDIRECT]]) {
      if(!redirect)continue;
      const outcome=await checkRedirect(call,provider,redirect,challenge,said);
      checks.push({provider,where,...outcome,ok:outcome.ok && outcome.callback===expected});
      if(!outcome.ok) {
        log(provider+", "+where+": the instance does not start a sign-in (HTTP "+outcome.status+")"+(outcome.status===400?" — "+redirect+" is not among the addresses it may return to":""));
        continue;
      }
      if (outcome.callback===expected) log(provider+", "+where+": callback verified");
      else log(provider+", "+where+": callback differs from "+expected+". Check API_BASE_URL.");
    }
  }
  const offered=await call("GET","/auth/public-config");
  if(offered.status!==200 || !Array.isArray(offered.json?.oAuthProviders)) throw Error("Public sign-in configuration unavailable");
  const pageOffers=providerNames(offered.json.oAuthProviders);
  log("the sign-in page offers: "+(pageOffers.length?pageOffers.join(", "):"no other account yet"));
  const consistent=after.every(name=>pageOffers.includes(name)) && Object.keys(wanted).every(name=>pageOffers.includes(name));
  return {results,redirects,checks,providers:after,pageOffers,consistent};
}

if(require.main===module)(async()=>{
  const options={};const args=process.argv.slice(2);
  if (args.length===1 && ["--help","-h"].includes(args[0])) {
    console.log("DuneTally Server · GitHub, Google, Microsoft");
    console.log("dunetally-signin --init PRIVATE_FILE");
    console.log("dunetally-signin --api URL [--public-api URL] --dashboard-url URL [--key-file PRIVATE_FILE]");
    console.log("                 [--providers-file PRIVATE_FILE] [--minimum 15] [--plan | --check]");
    console.log("--plan  离线显示回调地址  Offline preview, no key required");
    console.log("--check  只读检查现有配置  Inspect existing settings without updates");
    console.log("省略两项时写入所选设置。Omit both flags to apply the supplied settings.");
    return;
  }
  if (args[0]==="--init" && args.length===2 && !args[1].startsWith("-")) {
    const fs=require("node:fs/promises"),path=require("node:path");
    const sample=await fs.readFile(path.join(__dirname,"signin.env.example"),"utf8");
    try { await fs.writeFile(args[1],sample,{mode:0o600,flag:"wx"}); }
    catch { throw Error("Use a new file in a private writable directory"); }
    console.log("Created an empty sign-in template. Fill in one or more complete pairs.");
    return;
  }
  for(let i=0;i<args.length;i++) {
    const arg=args[i];
    if (arg==="--plan" || arg==="--check") options[arg.slice(2)]=true;
    else if(["--api","--public-api","--key-file","--providers-file","--dashboard-url","--minimum"].includes(arg)) {
      if(!args[i+1]||args[i+1].startsWith("--"))throw Error(arg+" needs a value");
      options[arg.slice(2)]=args[++i];
    } else throw Error("Unknown option");
  }
  if(!options.api || (options.plan && options.check))throw Error("Usage: node configure-signin.cjs --api <url> [--public-api <external url>] --dashboard-url <url> [--key-file <file>] [--providers-file <file>] [--minimum 15] [--check | --plan]");
  const key=options.plan?undefined:options["key-file"]?(await privateFile(options["key-file"])).trim():process.env.INSFORGE_ACCESS_API_KEY;
  if(!key&&!options.plan)throw Error("Pass the admin key with --key-file or INSFORGE_ACCESS_API_KEY");
  const providers=options["providers-file"]?providerValues(await privateFile(options["providers-file"])):{};
  if (options["providers-file"] && !options.plan && !options.check) {
    if(!options["dashboard-url"]) throw Error("Use --dashboard-url when setting up a provider");
    if(!Object.values(providers).some(Boolean)) throw Error("No provider values found");
  }
  const outcome=await configureSignin({
    api:options.api, publicApi:options["public-api"], key, providers, dashboardUrl:options["dashboard-url"],
    plan:options.plan,checkOnly:options.check,minimum:options.minimum!==undefined?Number(options.minimum):undefined,log:console.log,
  });
  if(outcome.checks.some(check=>!check.ok) || outcome.consistent===false || outcome.redirects?.ready===false) {
    console.error("Sign-in verification incomplete. Check the callback, public configuration and return destinations.");
    process.exitCode=1;
  }
})().catch(error=>{console.error(error.message);process.exitCode=1});

module.exports={configureSignin,providerValues,PROVIDERS,APP_REDIRECT};
