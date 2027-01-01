// Emit a site-scoped Nginx include for ONE configured build.
// Generate this before switching the website, outside its document root.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const statusOrigins = [
  "api.tokentracker.cc/functions/tokentracker-reset-radar", "status.claude.com", "status.openai.com", "status.cursor.com", "www.githubstatus.com",
  "www.google.com", "status.moonshot.cn", "status.minimaxi.com", "status.zed.dev",
  "www.devinstatus.com", "status.factory.ai", "status.deepseek.com", "status.opencode.ai",
];
const networkTool = ["ip.net.coffee","1.1.1.1","claude.ai","www.anthropic.com","2026.ip138.com","my.ip.cn"];
const resources = ["api.github.com","github.com","raw.githubusercontent.com",...statusOrigins,...networkTool];

function inlineHashes(html) {
  const hashes = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=|application\/ld\+json/i.test(match[1]) || !match[2].trim()) continue;
    const script=match[2].replace(/\r\n?/g,"\n");
    hashes.push("'sha256-" + crypto.createHash("sha256").update(script).digest("base64") + "'");
  }
  return hashes;
}

function headers(root, api, previousRoot) {
  if (!/^https:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?\/?$/.test(api || "")) throw Error("Supply the HTTPS API origin");
  const origin=new URL(api).origin;
  // Only the two reviewed bootstraps run inline. Never trust every HTML file
  // a theme, operator or other process might have placed in the directory.
  const hashes=new Set();
  for(const directory of [root,previousRoot].filter(Boolean)) {
    for (const entry of ["index.html","share.html"]) {
      const got=inlineHashes(fs.readFileSync(path.join(directory,entry),"utf8"));
      if(got.length!==1) throw Error("Review changed inline scripts in "+entry);
      hashes.add(got[0]);
    }
  }
  const policy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "frame-src 'self'",
    "script-src 'self' " + [...hashes].join(" "),
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    "connect-src 'self' blob: data: " + origin + " " + origin.replace("https:", "wss:") + " " +
      resources.map(host => "https://" + host).join(" "),
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
  return [
    ["Content-Security-Policy",policy],
    ["X-Content-Type-Options","nosniff"],
    ["X-Frame-Options","SAMEORIGIN"],
    ["Referrer-Policy","no-referrer"],
    ["Permissions-Policy","camera=(), microphone=(), geolocation=(), payment=(), usb=()"],
  ].map(([name,value]) => 'add_header '+name+' "'+value+'" always;').join("\n") + "\n";
}
if(require.main===module) {
  try {
    const [root,out,old]=process.argv.slice(2);
    if(!root||!out) throw Error("Usage: node security-headers.cjs WEB_DIRECTORY NEW_INCLUDE_FILE [PREVIOUS_WEB_DIRECTORY]");
    const rel=path.relative(path.resolve(root),path.resolve(out));
    if(!path.isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+path.sep)) throw Error("Keep the include outside the web root");
    fs.writeFileSync(out,headers(root,process.env.VITE_INSFORGE_BASE_URL,old),{flag:"wx"});
    console.log("Wrote site headers for this build");
  } catch(error) { console.error(error.message);process.exitCode=1; }
}
module.exports={headers,inlineHashes};
