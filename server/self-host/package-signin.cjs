// A tiny, dependency-free npm tarball for operators who only need sign-in.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const server = path.dirname(__dirname);

function packageSignin(destination) {
  const release = fs.readFileSync(path.join(server, "VERSION"), "utf8").trim();
  const date = /^(\d{4})\.(\d{2})\.(\d{2})\.(\d+)$/.exec(release);
  if (!date) throw Error("Invalid server/VERSION");
  const version = [date[1], Number(date[2]+date[3]), Number(date[4])].join(".");
  const file = path.join(destination, "TokenTracker-Signin-"+release+".tgz");
  if (fs.existsSync(file) || fs.existsSync(file+".sha256")) throw Error("Sign-in output exists, use a new directory");
  fs.mkdirSync(destination,{recursive:true});
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "tt-signin-"));
  try {
    const folder = path.join(temp, "package");
    fs.mkdirSync(folder);
    for (const name of ["configure-signin.cjs","admin-request.cjs","signin.env.example"]) {
      fs.copyFileSync(path.join(__dirname,name),path.join(folder,name));
    }
    fs.chmodSync(path.join(folder,"configure-signin.cjs"),0o755);
    fs.copyFileSync(path.join(server,"SIGNIN.md"),path.join(folder,"README.md"));
    fs.copyFileSync(path.join(server,"../LICENSE"),path.join(folder,"LICENSE"));
    fs.writeFileSync(path.join(folder,"package.json"),JSON.stringify({
      name:"tokentracker-community-signin",version,serverVersion:release,private:true,
      description:"Configure OAuth on a Token Tracker community server",
      license:"MIT",engines:{node:">=20.11"},bin:{"tt-signin":"configure-signin.cjs"},
    },null,2)+"\n");
    execFileSync("tar",["-czf",file,"-C",temp,"package"]);
    const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    fs.writeFileSync(file+".sha256",digest+"  "+path.basename(file)+"\n",{flag:"wx"});
    console.log("Built",file);
    return file;
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
if (require.main===module) packageSignin(path.resolve(process.argv[2]||"dist-server"));
module.exports={packageSignin};
