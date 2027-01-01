// Included in the Server release. Materialize static files without a build toolchain.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const template = {
  site: "https://tt-site.example.invalid",
  api: "https://tt-api.example.invalid",
  key: "anon_" + "1234567890abcdef".repeat(4),
};

function origin(value) {
  // These values will occur in HTML, JS string literals, XML and plain text.
  if (!/^https:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?\/?$/.test(value || "")) {
    throw Error("Supply each HTTPS origin without paths, credentials or query parameters");
  }
  const url = new URL(value);
  if (url.hostname.endsWith(".invalid")) throw Error("Replace the example host");
  return url.origin;
}

async function configure(directory, output, env) {
  const { isPublicAnonKey } = fs.existsSync(path.join(__dirname,"insforge-deployment-config.mjs"))
    ? await import("./insforge-deployment-config.mjs")
    : await import("../../desktop/dashboard/src/lib/insforge-deployment-config.mjs");
  const site = origin(env.VITE_TOKENTRACKER_SITE_URL);
  const api = origin(env.VITE_INSFORGE_BASE_URL);
  const key = (env.VITE_INSFORGE_ANON_KEY || "").trim();
  if (key === template.key || !isPublicAnonKey(key)) throw Error("Expected a public InsForge anon key");
  const files = fs.readdirSync(directory, { recursive:true }).filter(name => {
    const stat = fs.lstatSync(path.join(directory, name));
    if (stat.isSymbolicLink()) throw Error("Unexpected link in web template");
    return stat.isFile();
  });
  const text = new Map();
  const renamed = new Map();
  const seen = new Set();
  const replacements = [[template.site, site], [template.api, api], [template.key, key]];
  const salt = createHash("sha256").update(JSON.stringify([site,api,key])).digest("hex").slice(0,12);
  for (const file of files) {
    if (!/\.(?:css|html|js|mjs|json|txt|xml|svg|webmanifest)$/.test(file)) continue;
    let body = fs.readFileSync(path.join(directory, file), "utf8");
    for (const [placeholder, value] of replacements) {
      if (body.includes(placeholder)) seen.add(placeholder);
      body = body.replaceAll(placeholder, value);
    }
    if (/tt-(site|api)\.example\.invalid/.test(body)) throw Error("Unresolved hostname in " + file);
    // Version all chunks as a group when a site changes its configuration
    // so cached imports never point at another API.
    if (file.startsWith("assets" + path.sep) && /\.(?:m?js|css)$/.test(file)) {
      const name = path.basename(file);
      renamed.set(name, salt + "-" + name);
    }
    text.set(file, body);
  }
  if (seen.size !== replacements.length) throw Error("Incomplete web template");
  const chunks = new RegExp("(?<![a-zA-Z0-9_-])(?:" + [...renamed.keys()].map(
    name => name.replace(/[^a-zA-Z0-9_-]/g, "\\$&")
  ).join("|") + ")(?![a-zA-Z0-9_-])", "g");
  fs.mkdirSync(output); // Refuse to overwrite an existing deployment.
  for (const file of files) {
    const target = path.join(output,path.dirname(file),renamed.get(path.basename(file)) || path.basename(file));
    fs.mkdirSync(path.dirname(target),{recursive:true});
    if (text.has(file)) fs.writeFileSync(target, text.get(file).replace(chunks, name => renamed.get(name)));
    else fs.copyFileSync(path.join(directory,file),target);
  }
  return files.length;
}

if (require.main === module) {
  const out = process.argv[2];
  if (!out) throw Error("Usage: node configure-web.cjs NEW_WEB_DIRECTORY");
  configure(path.join(__dirname,"web-template"),path.resolve(out),process.env)
    .then(n=>console.log("Configured " + n + " web files"))
    .catch(error=>{ console.error(error.message); process.exitCode=1; });
}
module.exports={template,configure};
