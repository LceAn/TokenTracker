const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./helpers/self-host-fixture.cjs");

test("theme gallery publishes a validated pack, pages anonymously and restricts removal to its owner", async () => {
  const host = await fixture();
  try {
    const slug = "tokentracker-themes";
    assert.equal(host.manifest.functions.at(-1).slug, slug);
    assert.equal(host.manifest.functions.at(-1).public, true);
    const a = await host.user(), b = await host.user();
    const pack = { schema: "tt-pack/v1", name: "Pond", widget: { accent: "#008899", bar: "slim", x: 33 },
      pet: { character: "sprout", size: "small", botColor: "auto", visible: true } };
    const publish = { action: "publish", pack };
    for (const caller of [undefined, "bad", host.token(a, "anon"), host.token(a, "authenticated", 1)]) {
      assert.equal((await host.request(slug, publish, caller)).response.status, 401);
    }
    for (const bad of [{ ...pack, pet: {} }, { ...pack, name: "x".repeat(17000) },
      { ...pack, dashboard: { theme: null, font: "mono", scale: 100, cards: "raised",
        look: { backdrop: { kind: "image", image: "https://example.org/private.png" } } } }]) {
      assert.equal((await host.request(slug, { ...publish, pack: bad }, a)).response.status, 400);
    }
    const result = await host.request(slug, publish, a);
    assert.equal(result.response.status, 201, JSON.stringify(result.data));
    const id = result.data.id;
    const { data } = await host.request(slug);
    assert.equal(data.items[0].id, id);
    assert.equal(data.items[0].mine, false);
    assert.ok(!JSON.stringify(data).includes(a));
    assert.deepEqual(data.items[0].pack.widget, { accent: "#008899", bar: "slim" });
    assert.equal(data.items[0].pack.pet.visible, undefined);
    assert.equal((await host.request(slug, undefined, a)).data.items[0].mine, true);
    const remove = { action: "remove", id };
    assert.equal((await host.request(slug, remove, b)).response.status, 404);
    // Advance only the isolated fixture clock between batches.
    for (let i = 1; i < 30; i++) {
      if (i % 8 === 0) {
        assert.equal((await host.request(slug, publish, a)).data.error, "rate");
        await host.db.exec("UPDATE public.tokentracker_theme_activity SET started_at=started_at-interval '2 hours'");
      }
      assert.equal((await host.request(slug, publish, a)).response.status, 201);
    }
    assert.equal((await host.request(slug, publish, a)).response.status, 429);
    const page = (await host.request(slug)).data;
    assert.equal(page.items.length, 12);
    assert.equal(page.more, true);
    const cursor = page.items.at(-1).id;
    const next = (await host.request(slug + "?before=" + cursor)).data;
    assert.equal(next.items[0].id, cursor - 1);
    assert.equal((await host.request(slug, remove, a)).data.ok, true);
    assert.equal((await host.request(slug, remove, a)).response.status, 404);
    await assert.rejects(host.db.exec("BEGIN; SET LOCAL ROLE anon; SELECT * FROM public.tokentracker_themes"), /permission denied/);
    await host.db.exec("ROLLBACK");
  } finally {
    await host.close();
  }
});

test("permalinks, search, personal shelves and a private abuse queue", async () => {
  const host = await fixture();
  try {
    const slug = "tokentracker-themes";
    const view = (query, who) => host.request(slug + "?" + query, undefined, who);
    const owner = await host.user(), guest = await host.user();
    const pack = { schema: "tt-pack/v1", name:"Quiet Rain", author:"Hills", widget:{accent:"auto",bar:"round"} };
    const request = { action:"publish", pack };
    const {data:{id}} = await host.request(slug,request,owner);
    assert.ok(Number.isInteger(id));
    for (const query of ["part=widget&q=RaIN", "q=hills", "id="+id]) {
      const {data} = await view(query);
      assert.equal(data.items[0].id,id);
      assert.equal(data.items[0].stars,0);
    }
    for (const query of ["part=pet", "q=none", "q=%25", "q=_"]) assert.deepEqual((await view(query)).data.items,[]);
    assert.equal((await view("scope=mine")).response.status,401);
    assert.equal((await view("scope=mine",owner)).data.items[0].mine,true);
    assert.deepEqual((await view("scope=mine",guest)).data.items,[]);
    for (const query of ["part=invalid", "id=0", "id=1&before=3","q="+"x".repeat(65)]) {
      assert.equal((await view(query)).response.status,400);
    }
    const act = (action, who, reason) => host.request(slug, {action,id,reason},who);
    for (const action of ["report","star","unstar"]) assert.equal((await act(action)).response.status,401);
    for (let n=0;n<2;n++) assert.deepEqual((await act("star",guest)).data,{starred:true,stars:1});
    assert.equal((await view("scope=starred",guest)).data.items[0].id,id);
    assert.equal((await view("scope=starred",owner)).data.items.length,0);
    assert.equal((await act("report",guest,"invalid")).response.status,400);
    for (let n=0;n<2;n++) assert.equal((await act("report",guest,"rights")).data.ok,true);
    const publicItem = (await view("id="+id)).data.items[0];
    assert.equal(publicItem.starred,false);
    assert.equal(publicItem.stars,1);
    for (const privateValue of [owner,guest,"rights","report"]) assert.ok(!JSON.stringify(publicItem).includes(privateValue));
    assert.equal((await act("unstar",guest)).data.stars,0);
    const rows = (await host.db.query("SELECT * FROM public.tokentracker_theme_reports")).rows;
    assert.equal(rows.length,1);
    assert.equal(rows[0].user_id,guest);
    await host.db.exec("UPDATE public.tokentracker_themes SET hidden_at=now()");
    assert.equal((await view("id="+id)).response.status,404);
    assert.equal((await view("q=Rain")).data.items.length,0);
    assert.equal((await act("star",owner)).response.status,404);
    for (const role of ["anon","authenticated"]) {
      for (const table of ["stars","reports","activity"]) {
        await assert.rejects(host.db.exec("BEGIN; SET LOCAL ROLE "+role+"; SELECT * FROM public.tokentracker_theme_"+table),/permission denied/);
        await host.db.exec("ROLLBACK");
      }
    }
    assert.equal((await act("remove",owner)).data.ok,true);
    assert.equal((await host.db.query("SELECT * FROM public.tokentracker_theme_reports")).rows.length,0);
  } finally { await host.close(); }
});
test("menu bars are independently publishable, discoverable and safe to remix alongside new widget styles", async () => {
  const host = await fixture();
  try {
    const owner = await host.user(), viewer = await host.user();
    const slug = "tokentracker-themes";
    const menu = {items:["todayTokens","todayCost"], icon:"cat", layout:"stack", skin:"glass",
      shape:"tile", divider:"dot", accent:"#147250", shortcuts:["community","themes"]};
    const widget = {kind:"calendar", layout:"square", skin:"ink", accent:"auto", bar:"round"};
    const make = pack => ({action:"publish",pack:{schema:"tt-pack/v1",name:"Mint study",...pack}});
    const post = pack => host.request(slug,make(pack),owner);
    for (const invalid of [{items:["none","none"],icon:"none"},{items:["date","date"]},{items:["clock"]},
      {shortcuts:["https://example.com"]},{shortcuts:["themes","themes"]},{skin:"custom"},{accent:"red"}]) {
      assert.equal((await post({menubar:{...menu,...invalid}})).response.status,400);
    }
    assert.equal((await post({widget:{...widget,layout:"desktop"}})).response.status,400);
    const first = await post({menubar:{...menu,account:"hidden",css:"anything"}});
    assert.equal(first.response.status,201);
    const second = await post({menubar:menu,widget});
    assert.equal(second.response.status,201);
    const read = async (query,account) => (await host.request(slug+"?"+query,undefined,account)).data.items;
    const bars = await read("part=menubar&q=mint");
    assert.deepEqual(bars.map(b=>b.id),[second.data.id,first.data.id]);
    assert.deepEqual(bars[1].pack.menubar,menu);
    assert.equal(bars[1].pack.widget,undefined);
    assert.deepEqual(bars[0].pack.widget,widget);
    assert.equal((await read("part=widget")).length,1);
    assert.equal((await read("part=menubar&scope=mine",viewer)).length,0);
    await host.request(slug,{action:"star",id:first.data.id},viewer);
    assert.equal((await read("part=menubar&scope=starred",viewer))[0].id,first.data.id);
    assert.equal((await host.request(slug,{action:"remove",id:first.data.id},viewer)).response.status,404);
    assert.equal((await host.request(slug,{action:"remove",id:first.data.id},owner)).response.status,200);
    assert.equal((await read("part=menubar&scope=starred",viewer)).length,0);
  } finally { await host.close(); }
});
