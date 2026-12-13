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
const fs=require("node:fs/promises");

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
    values[match[1]]=value;
  }
  return values;
}

// The answers here come bare, as the platform sends them on its auth routes.
function client(api,key,fetchImpl) {
  const headers={Authorization:"Bearer "+key,Accept:"application/json"};
  return async(method,route,body)=>{
    const response=await fetchImpl(api.replace(/\/+$/,"")+"/api"+route,{method,
      headers:{...headers,...(body===undefined?{}:{"Content-Type":"application/json"})},
      body:body===undefined?undefined:JSON.stringify(body)});
    const text=await response.text();
    let json=null;
    try{json=JSON.parse(text)}catch{ /* reported with the status below */ }
    return {status:response.status,json,text};
  };
}

async function listProviders(call,said) {
  const response=await call("GET","/auth/oauth/configs");
  if(response.status!==200||!Array.isArray(response.json?.data))throw Error("Listing the sign-in providers failed (HTTP "+response.status+"): "+said(response));
  return response.json.data.map(config=>String(config?.provider||"").toLowerCase()).filter(Boolean);
}

// The instance accepts any address to return to while its list is empty, and
// that is a way into an account: a sign-in started elsewhere could be made to
// end on someone else's page. So an empty list becomes these two, and a list
// with others in it keeps them.
async function allowRedirects(call,dashboardUrl,said) {
  const response=await call("GET","/auth/config");
  if(response.status!==200||!response.json||typeof response.json!=="object")throw Error("Reading the sign-in settings failed (HTTP "+response.status+"): "+said(response));
  const current=Array.isArray(response.json.allowedRedirectUrls)?response.json.allowedRedirectUrls.map(String):[];
  const wanted=[new URL(dashboardUrl).origin,APP_REDIRECT];
  const missing=wanted.filter(url=>!current.some(entry=>sameUrl(entry,url)));
  if(!missing.length)return {changed:false,wasOpen:current.length===0,now:current};
  const saved=await call("PUT","/auth/config",{allowedRedirectUrls:[...current,...missing]});
  if(saved.status!==200||!Array.isArray(saved.json?.allowedRedirectUrls))throw Error("Setting the addresses a sign-in may return to failed (HTTP "+saved.status+"): "+said(saved));
  return {changed:true,wasOpen:current.length===0,now:saved.json.allowedRedirectUrls.map(String)};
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
  return {ok:true,status:200,callback,detail:""};
}

async function configureSignin({api,key,providers={},dashboardUrl,log=()=>{},fetchImpl=fetch,challenge=crypto.randomBytes(32).toString("base64url")}) {
  const wanted={};
  for(const [provider,prefix] of PROVIDERS) {
    const clientId=providers[prefix+"_CLIENT_ID"],clientSecret=providers[prefix+"_CLIENT_SECRET"];
    if(!clientId&&!clientSecret)continue;
    if(typeof clientId!=="string"||!clientId.trim()||typeof clientSecret!=="string"||!clientSecret.trim())
      throw Error(prefix+"_CLIENT_ID and "+prefix+"_CLIENT_SECRET go together, and "+provider+" has only one of them: nothing was changed");
    wanted[provider]={clientId:clientId.trim(),clientSecret:clientSecret.trim()};
  }
  // What the instance says is repeated with a secret in it taken out, should
  // one ever come back in an answer.
  const secrets=Object.values(wanted).map(value=>value.clientSecret);
  const said=response=>secrets.reduce((text,secret)=>secret?text.split(secret).join("[hidden]"):text,response.text).replace(/\s+/g," ").slice(0,200);
  const call=client(api,key,fetchImpl);
  const web=new URL(api).origin;
  const page=dashboardUrl?new URL(dashboardUrl).origin:"";

  const before=await listProviders(call,said);
  log("sign-in providers on the instance: "+(before.length?before.join(", "):"none"));
  const results=[];
  for(const [provider,prefix] of PROVIDERS) {
    if(!wanted[provider]) {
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

  let redirects=null;
  if(page) {
    redirects=await allowRedirects(call,page,said);
    log(redirects.changed
      ?"addresses a sign-in may return to"+(redirects.wasOpen?", which was empty, so any address was accepted,":"")+" now: "+redirects.now.join(", ")
      :"addresses a sign-in may return to: both are allowed already");
  }

  const after=await listProviders(call,said);
  const checks=[];
  for(const provider of after) {
    // The address the instance sends the provider is the one to register there.
    const expected=web+"/api/auth/oauth/"+provider+"/callback";
    for(const [where,redirect] of [["web page",page],["desktop app",APP_REDIRECT]]) {
      if(!redirect)continue;
      const outcome=await checkRedirect(call,provider,redirect,challenge,said);
      checks.push({provider,where,...outcome});
      if(!outcome.ok) {
        log(provider+", "+where+": the instance does not start a sign-in (HTTP "+outcome.status+")"+(outcome.status===400?" — "+redirect+" is not among the addresses it may return to":""));
        continue;
      }
      log(provider+", "+where+": a sign-in starts; the callback it sends: "+outcome.callback);
      if(outcome.callback&&outcome.callback!==expected)
        log("  it differs from the address you reach the instance by: register "+outcome.callback+" with "+provider+", or set API_BASE_URL to "+web);
    }
  }
  const offered=await call("GET","/auth/public-config");
  const pageOffers=Array.isArray(offered.json?.oAuthProviders)?offered.json.oAuthProviders.map(String):[];
  log("the sign-in page offers: "+(pageOffers.length?pageOffers.join(", "):"no other account yet"));
  return {results,redirects,checks,providers:after,pageOffers};
}

if(require.main===module)(async()=>{
  const options={};const args=process.argv.slice(2);
  for(let i=0;i<args.length;i++) {
    const arg=args[i];
    if(["--api","--key-file","--providers-file","--dashboard-url"].includes(arg)) {
      if(!args[i+1]||args[i+1].startsWith("--"))throw Error(arg+" needs a value");
      options[arg.slice(2)]=args[++i];
    } else throw Error("Unknown option: "+arg);
  }
  if(!options.api)throw Error("Usage: node server/self-host/configure-signin.cjs --api <instance url> --key-file <file> [--providers-file <file>] [--dashboard-url <url>]");
  const key=options["key-file"]?(await fs.readFile(options["key-file"],"utf8")).trim():process.env.INSFORGE_ACCESS_API_KEY;
  if(!key)throw Error("Pass the admin key with --key-file or INSFORGE_ACCESS_API_KEY; it is ACCESS_API_KEY in the instance's .env");
  if(options["dashboard-url"]&&!/^https?:\/\//.test(options["dashboard-url"]))throw Error("--dashboard-url is the https address of the web dashboard");
  const providers=options["providers-file"]?providerValues(await fs.readFile(options["providers-file"],"utf8")):{};
  const outcome=await configureSignin({api:options.api,key,providers,dashboardUrl:options["dashboard-url"],log:console.log});
  if(outcome.checks.some(check=>!check.ok)) {
    console.error("A sign-in does not start for every provider; see above.");
    process.exitCode=1;
  }
})().catch(error=>{console.error(error.message);process.exit(1)});

module.exports={configureSignin,providerValues,PROVIDERS,APP_REDIRECT};
