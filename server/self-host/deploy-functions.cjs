// Puts the built self-host functions, and the secrets they read, on an InsForge
// instance through its management API, so the twenty-two uploads do not have to
// be done by hand. The admin key comes from a file or from the environment, so
// it never appears on a command line or in a shell history.
//
//   node server/self-host/deploy-functions.cjs --api https://api.example.com --key-file ./admin-key \
//        --env-file ./tokentracker.env /absolute/path/tokentracker-functions
const fs=require("node:fs/promises");
const path=require("node:path");

function parseEnvFile(text) {
  const secrets={};
  for(const raw of text.split(/\r?\n/)) {
    const line=raw.trim();
    if(!line||line.startsWith("#"))continue;
    const at=line.indexOf("=");
    if(at<1)throw Error("Not a KEY=value line: "+line.slice(0,40));
    let value=line.slice(at+1).trim();
    if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);
    secrets[line.slice(0,at).trim()]=value;
  }
  return secrets;
}

// Some answers are wrapped as {success, data}; list answers come bare, as
// {functions: [...]} or {secrets: [...]}.
const data=response=>response.json&&response.json.data!==undefined?response.json.data:response.json;
const listed=(response,field)=>{const body=data(response);return Array.isArray(body)?body:body?.[field]||[]};

function client(api,key,fetchImpl) {
  const headers={Authorization:"Bearer "+key,"Content-Type":"application/json",Accept:"application/json"};
  return async(method,route,body)=>{
    const response=await fetchImpl(api.replace(/\/+$/,"")+"/api"+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    const text=await response.text();
    let json=null;
    try{json=JSON.parse(text)}catch{ /* reported with the status below */ }
    // How long a 429 asks to wait, in seconds: InsForge's limiter says it in
    // Retry-After, and again in RateLimit-Reset.
    const seconds=name=>{const value=Number(response.headers.get(name));return Number.isFinite(value)&&value>0?value:null};
    const retryAfter=seconds("retry-after")||seconds("ratelimit-reset");
    return {status:response.status,json,text,retryAfter};
  };
}

// InsForge allows 15 function writes in five minutes — a default an instance
// can raise — and answers one more with a 429 that says how long the window
// still has to run. Nineteen functions fill a window and reach into the next,
// so the script waits for as long as a window can last rather than for a
// number of tries: as long as the answer asks, and half a minute when it asks
// for nothing.
const WRITE_WINDOW_S=5*60;
async function write(call,sleep,log,method,route,body,what) {
  for(let waited=0;;) {
    const response=await call(method,route,body);
    if(response.status!==429)return response;
    const seconds=response.retryAfter||30;
    // Half a minute more than a window, for one that began just before the answer.
    if(waited+seconds>WRITE_WINDOW_S+30)return response;
    log(what+": rate limited, waiting "+seconds+" s before trying again");
    await sleep(seconds*1000);
    waited+=seconds;
  }
}

async function listFunctions(call) {
  const response=await call("GET","/functions");
  const functions=listed(response,"functions");
  if(response.status!==200||!functions.length&&response.json?.success!==true&&response.json?.functions===undefined)
    throw Error("Listing functions failed (HTTP "+response.status+"): "+response.text.slice(0,200));
  return functions;
}

const realSleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function deployFunctions({api,key,directory,log=()=>{},fetchImpl=fetch,sleep=realSleep}) {
  const manifest=JSON.parse(await fs.readFile(path.join(directory,"functions.json"),"utf8"));
  if(manifest.mode!=="self_hosted"||!Array.isArray(manifest.functions)||!manifest.functions.length)throw Error("Not a self-host build directory: "+directory);
  const call=client(api,key,fetchImpl);
  const before=new Set((await listFunctions(call)).map(func=>func.slug));
  const results=[];
  // The code goes in the request body, not on a command line: a bundled
  // function is up to 300 KB, past what a shell will pass.
  for(const entry of manifest.functions) {
    if(!/^[a-zA-Z0-9_-]+$/.test(entry.slug))throw Error("Invalid function slug: "+entry.slug);
    const code=await fs.readFile(path.join(directory,entry.file),"utf8");
    const create=!before.has(entry.slug);
    const response=await write(call,sleep,log,create?"POST":"PUT",create?"/functions":"/functions/"+entry.slug,create?{name:entry.slug,slug:entry.slug,code}:{code},entry.slug);
    if(response.status!==(create?201:200)||response.json?.success===false||(response.json?.deployment&&response.json.deployment.status!=="success"))
      throw Error("Deploying "+entry.slug+" failed (HTTP "+response.status+"): "+response.text.slice(0,300));
    // Read it back: what matters is the code the instance now serves.
    const stored=await call("GET","/functions/"+entry.slug);
    if(stored.status!==200||data(stored)?.code!==code)throw Error("The code the instance holds for "+entry.slug+" differs from "+entry.file);
    results.push({slug:entry.slug,action:create?"created":"updated",bytes:Buffer.byteLength(code)});
    log(results.length+" of "+manifest.functions.length+": "+entry.slug+" "+results[results.length-1].action);
  }
  const after=await listFunctions(call);
  for(const entry of manifest.functions)
    if(!after.some(func=>func.slug===entry.slug&&func.status==="active"))throw Error(entry.slug+" is not active on the instance after deployment");
  return results;
}

async function upsertSecrets({api,key,secrets,log=()=>{},fetchImpl=fetch,sleep=realSleep}) {
  const call=client(api,key,fetchImpl);
  const response=await call("GET","/secrets");
  const known=listed(response,"secrets");
  if(response.status!==200||!known.length&&response.json?.success!==true&&response.json?.secrets===undefined)
    throw Error("Listing secrets failed (HTTP "+response.status+"): "+response.text.slice(0,200));
  const existing=new Map(known.map(secret=>[secret.key,secret]));
  const results=[];
  for(const [name,value] of Object.entries(secrets)) {
    if(!/^[A-Z0-9_]+$/.test(name))throw Error("Secret names are uppercase letters, digits and underscores: "+name);
    if(typeof value!=="string"||!value)throw Error("Secret "+name+" has an empty value");
    // ANON_KEY, JWT_SECRET and the like are seeded by the platform and cannot
    // be written through this API; they are already there for the functions.
    const known=existing.get(name);
    if(known&&known.isReserved) {
      results.push({key:name,action:"kept"});
      log(name+": managed by the platform, left alone");
      continue;
    }
    const create=!known;
    const saved=await write(call,sleep,log,create?"POST":"PUT",create?"/secrets":"/secrets/"+name,create?{key:name,value}:{value},name);
    if(![200,201].includes(saved.status)||saved.json?.success===false)throw Error("Saving "+name+" failed (HTTP "+saved.status+"): "+saved.text.slice(0,300));
    results.push({key:name,action:create?"created":"updated"});
    log(name+" "+(create?"created":"updated"));
  }
  return results;
}

if(require.main===module)(async()=>{
  const options={};const positional=[];const args=process.argv.slice(2);
  for(let i=0;i<args.length;i++) {
    const arg=args[i];
    if(["--api","--key-file","--env-file"].includes(arg)) {
      if(!args[i+1]||args[i+1].startsWith("--"))throw Error(arg+" needs a value");
      options[arg.slice(2)]=args[++i];
    } else if(arg.startsWith("--"))throw Error("Unknown option: "+arg);
    else positional.push(arg);
  }
  if(!options.api)throw Error("Usage: node server/self-host/deploy-functions.cjs --api <instance url> --key-file <file> [--env-file <file>] <functions directory>");
  // A key file keeps the key off the command line; the environment variable is the alternative.
  const key=options["key-file"]?(await fs.readFile(options["key-file"],"utf8")).trim():process.env.INSFORGE_ACCESS_API_KEY;
  if(!key)throw Error("Pass the admin key with --key-file or INSFORGE_ACCESS_API_KEY; it is ACCESS_API_KEY in the instance's .env");
  const directory=positional[0];
  if(!directory)throw Error("Pass the directory build-functions.cjs wrote to");
  if(options["env-file"])await upsertSecrets({api:options.api,key,secrets:parseEnvFile(await fs.readFile(options["env-file"],"utf8")),log:console.log});
  const results=await deployFunctions({api:options.api,key,directory,log:console.log});
  console.log(results.length+" functions deployed to "+options.api);
})().catch(error=>{console.error(error.message);process.exit(1)});

module.exports={deployFunctions,upsertSecrets,parseEnvFile};
