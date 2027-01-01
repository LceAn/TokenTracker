// A tiny, dependency-free npm tarball for operators who only need sign-in.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const server = path.dirname(__dirname);

function packageSignin(destination) {
  const { version } = require("./release.cjs").serverRelease();
  const file = path.join(destination, "DuneTally-Signin-"+version+".tgz");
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
      name:"dunetally-signin",version,serverVersion:version,private:true,
      description:"Configure OAuth for DuneTally Server",
      license:"MIT",engines:{node:">=20.11"},bin:{"dunetally-signin":"configure-signin.cjs","tt-signin":"configure-signin.cjs"},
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
