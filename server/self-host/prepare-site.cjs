// Server-only metadata. Do not rewrite the desktop app's entry documents.
const fs=require("node:fs");
const path=require("node:path");

const pages = [
  ["index","DuneTally · 砂记","跨工具分析 AI 编程用量和费用。桌面端从本机记录开始，支持按需同步、自部署和开放的主题市场。"],
  ["features","产品与功能","按项目、模型和时间分析用量。比较本地使用、社区服务与其他部署方式。"],
  ["themes","主题市场","自由搭配界面、小组件、菜单栏和像素桌宠。无需登录就能预览、改作和分享设计链接。"],
  ["community","开源社区","浏览本站发布的设计，了解如何参与主题创作、测试、翻译和开发。"],
  ["about","关于 DuneTally","了解项目来源、开源许可、维护方向以及桌面端和服务端版本。"],
  ["self-host","自部署","独立安装 DuneTally Server，配置数据库、函数、网页、账号和第三方登录。"],
  ["service-status","服务状态","查看各家 AI 服务的公开运行状态。"],
  ["reset-radar","额度重置雷达","选择是否从上游的公开服务加载额度重置信息。"],
  ["ip-check","IP 检测","了解网络检测使用的外部服务，选择是否开始检测。"],
  ["leaderboard","社区排行榜","浏览本站用户选择公开的用量排名。"],
  ["achievements/index","成就","浏览可获得的用量成就。"],
  ["login","登录","登录你的实例账号，访问个人用量。",true],
  ["reset-password","重置密码","管理本站登录凭据。",true],
  ["device","设备授权","核对请求并确认设备登录。",true],
];

function prepareSite(web,origin,version,releaseDate) {
  // Domain validation files belong only to the instance that owns the domain.
  for (const file of ["indexnow-key.txt","tt6a1c9e2f4b8d.txt",
    ".well-known/submitby-ai/6e2fa70e-9eb2-4c97-a9a9-fed567a3d4a9.txt"]) {
    fs.rmSync(path.join(web,file),{force:true});
  }
  if (version && require("./release.cjs").semver.test(version)) {
    const date = new Date((releaseDate || require("./release.cjs").serverRelease().date) + "T00:00:00Z").toUTCString();
    const file=path.join(web,"feed.xml");
    const feed=fs.readFileSync(file,"utf8").replace(/<lastBuildDate>.*?<\/lastBuildDate>/,
      "<lastBuildDate>"+date+"</lastBuildDate>\n    <item><title>DuneTally Server "+version+"</title>"+
      "<link>"+origin+"/about</link><guid isPermaLink=\"false\">server-"+version+"</guid><pubDate>"+date+"</pubDate>"+
      "<description>DuneTally Server 支持跨设备同步、个人主页、排行榜和主题工坊。</description></item>");
    fs.writeFileSync(file,feed);
  }
  const doc=fs.readFileSync(path.join(web,"index.html"),"utf8");
  const sitemap=new Set();
  for(const [file,label,description,privatePage] of pages) {
    const slug=file==="index"?"":file.replace(/\/index$/,"");
    const url=origin+"/"+slug;
    const title=slug ? label+" · DuneTally" : label+" · AI 编程用量与费用分析";
    const schema={"@context":"https://schema.org","@type":slug?"WebPage":"WebSite",url,name:title,description,
      inLanguage:["zh-CN","en"],isAccessibleForFree:true};
    const links=pages.filter(([name,,,privateEntry])=>!privateEntry && !name.includes("/") && name!==file)
      .map(([name,caption])=>'<a href="/'+(name==="index"?"":name)+'">'+caption+'</a>').join(" · ");
    const html=doc
      .replace('<html lang="en">','<html lang="zh-CN">')
      .replace(/(<link rel="canonical" href=")[^"]*(")/, '$1'+url+'$2')
      .replace(/(<meta property="og:url" content=")[^"]*(")/,'$1'+url+'$2')
      .replace(/<title>[^<]*<\/title>/,'<title>'+title+'</title>'+(privatePage?'\n    <meta name="robots" content="noindex,nofollow">':''))
      .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")/g,'$1'+title+'$2')
      .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*(")/g,'$1'+description+'$2')
      .replace(/<main class="aeo-seed-content"[\s\S]*?<\/main>/, () =>
        '<noscript><main class="aeo-seed-content"><h1>'+title+'</h1><p>'+description+'</p><nav>'+links+
        '</nav><p>启用 JavaScript 即可使用交互功能。</p></main></noscript>')
      .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () =>
        '<script type="application/ld+json">'+JSON.stringify(schema)+'</script>');
    if(!html.includes('rel="canonical" href="'+url+'"') || !html.includes("<noscript><main")) {
      throw Error("Review changed site metadata template");
    }
    fs.writeFileSync(path.join(web,file+".html"),html);
    if (!privatePage) sitemap.add(url);
  }
  for(const file of ["terms.html","privacy.html","pricing.html",...require("./site-docs.cjs").guides.map(([id])=>"docs/"+id+".html")]) sitemap.add(origin+"/"+file);
  fs.writeFileSync(path.join(web,"sitemap.xml"),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [...sitemap].map(url=>"  <url><loc>"+url+"</loc></url>").join("\n")+"\n</urlset>\n");
  fs.writeFileSync(path.join(web,"llms.txt"),"# DuneTally\n\nOpen-source, local-first usage and cost analysis for AI coding tools. Optional device sync, independent hosting and a design market.\n\n"+
    pages.filter(([, , ,restricted])=>!restricted).map(([file,name,about])=>
      "- ["+name+"]("+origin+"/"+(file==="index"?"":file.replace(/\/index$/,""))+") "+about).join("\n")+"\n");
}
module.exports={prepareSite,pages};
