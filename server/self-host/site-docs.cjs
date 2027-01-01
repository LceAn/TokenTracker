// Render only the operator guides shipped with this release. The small
// Markdown subset is deliberately static. Raw HTML stays text, including
// in code blocks. No network, script, or runtime Markdown dependency.
const fs = require("node:fs");
const path = require("node:path");
const guides = [
  ["server", "安装与升级", "PACKAGE.md"],
  ["signin", "第三方登录", "SIGNIN.md"],
  ["design", "主题创作", "../docs/theme-packs.md"],
  ["security", "安全与运维", "SECURITY.md"],
  ["install-en", "Installation", "PACKAGE.en.md"],
];
const escapeHtml = str => str.replace(/[&<>"']/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
function inline(line) {
  return escapeHtml(line).replace(/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s()]+|[\w.\/-]+)\)/g,
    (raw, code, bold, label, link) => {
      if (code) return "<code>"+code+"</code>";
      if (bold) return "<strong>"+bold+"</strong>";
      const local = guides.find(([, , file]) => path.posix.basename(file) === path.posix.basename(link));
      const href = link.startsWith("https://") ? link : local ? "/docs/"+local[0]+".html" : "";
      return href ? '<a rel="noopener noreferrer" href="'+href+'">'+label+'</a>' : label;
    });
}
function render(source, active, version) {
  const body = [], headings = [];
  let fence = null, list = null, table = false, title;
  const closeList = () => { if (list) body.push("</"+list+">"); list = null; };
  const endTable = () => { if (table) body.push("</tbody></table></div>"); table = false; };
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      closeList(); endTable();
      if (fence) { body.push("<pre><code>"+escapeHtml(fence.join("\n"))+"</code></pre>"); fence = null; }
      else fence = [];
      continue;
    }
    if (fence) { fence.push(raw); continue; }
    const item = /^([-*]|\d+\.)\s+(.+)$/.exec(line);
    if (item) {
      endTable();
      const kind = item[1].endsWith(".") ? "ol" : "ul";
      if (list !== kind) { closeList(); list=kind; body.push("<"+kind+">"); }
      body.push("<li>"+inline(item[2])+"</li>");
      continue;
    }
    closeList();
    if (/^\|.+\|$/.test(line)) {
      const cells = line.slice(1,-1).split("|").map(s => s.trim());
      if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
      const tag = table ? "td" : "th";
      const row = "<tr>"+cells.map(c => "<"+tag+">"+inline(c)+"</"+tag+">").join("")+"</tr>";
      body.push(table ? row : '<div class="scroll"><table><thead>'+row+"</thead><tbody>");
      table=true;
      continue;
    }
    endTable();
    if (!line) continue;
    const head = /^(#{1,3}) (.+)$/.exec(line);
    if (!head) { body.push("<p>"+inline(line)+"</p>"); continue; }
    const level = head[1].length, text = inline(head[2]);
    if (level===1) title=escapeHtml(head[2]);
    const id="section-"+body.length;
    if (level===2) headings.push('<a href="#'+id+'">'+text+"</a>");
    body.push('<h'+level+' id="'+id+'">'+text+'</h'+level+'>');
  }
  closeList(); endTable();
  if (!title || fence) throw Error("Invalid or incomplete operator guide: "+active);
  const en=active.endsWith("-en");
  const links = guides.map(([id, name]) => '<a href="/docs/'+id+'.html"'+
    (active===id?' aria-current="page"':"")+'>'+name+'</a>').join("");
  return '<!doctype html><html lang="'+(en?"en":"zh-CN")+'"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+
    ' · DuneTally</title><link rel="icon" href="/brand-mark.svg"><link rel="stylesheet" href="/docs/guides.css"></head><body>'+
    '<header><a href="/"><img src="/brand-mark.svg" width="30" height="30" alt="">DuneTally</a><a href="/self-host">'+(en?"Self-host":"自部署")+
    '</a><span>Server '+escapeHtml(version)+'</span></header><nav>'+links+'</nav>'+
    '<div class="layout"><aside><strong>'+(en?"On this page":"本页目录")+'</strong>'+headings.join("")+
    '</aside><main>'+body.join("\n")+'</main></div><footer><a href="/community">'+
    (en?"Community":"社区")+'</a><a href="/themes">'+(en?"Themes":"主题市场")+'</a><a href="#">'+
    (en?"Back to top":"回到顶部")+'</a></footer></body></html>\n';
}
function prepareDocs(root, server, version) {
  const dir=path.join(root,"docs");
  fs.mkdirSync(dir,{recursive:true});
  for (const [id,,file] of guides) {
    const source=fs.readFileSync(path.resolve(server,file),"utf8");
    fs.writeFileSync(path.join(dir,id+".html"),render(source,id,version));
  }
  fs.copyFileSync(path.join(__dirname,"guides.css"),path.join(dir,"guides.css"));
}
module.exports={prepareDocs,render,guides};
