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
    for (let i = 1; i < 30; i++) {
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
