import { test } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import app, { protect, blobSha, toBase64 } from "../worker/index.js";
import { allowed, resolvePath } from "../shared.js";
test("rejects unsigned requests before assets or GitHub", async () => {
  for (const path of [
    "/",
    "/api/tree",
    "/api/file?path=wiki/n.md",
    "/assets/script.js",
  ]) {
    const res = await app.request(path, {}, {});
    assert.equal(res.status, 403);
  }
});
test("requires same-origin writes and forbids caching", async () => {
  const api = new Hono()
    .use(
      "*",
      protect(async () => true),
    )
    .put("/", (c) => c.text("ok"));
  for (const [headers, status] of [
    [{}, 403],
    [{ Origin: "https://other.test", "X-Vault": "1" }, 403],
    [{ Origin: "https://notes.test" }, 403],
    [{ Origin: "https://notes.test", "X-Vault": "1" }, 200],
  ]) {
    const r = await api.request("https://notes.test/", {
      method: "PUT",
      headers,
    });
    assert.equal(r.status, status);
    if (status === 200)
      assert.match(r.headers.get("Cache-Control"), /no-store/);
  }
});
test("only vault markdown and assets", () => {
  for (const p of [
    "wiki/../key.md",
    "wiki/.hidden/a.md",
    "wiki/a\\b.md",
    "raw/a.md",
    "wiki/a.js",
    "/wiki/test.md",
    "wiki//a.md",
  ])
    assert.equal(allowed(p), false);
  assert.ok(allowed("wiki/笔记/一.md"));
  assert.ok(allowed("收藏/首页.md"));
  assert.ok(allowed("raw/assets/x.png", true));
  assert.ok(!allowed("raw/assets/x.html", true));
});
test("relative links, aliases and ambiguity", () => {
  const paths = ["wiki/a/x.md", "wiki/b/x.md", "wiki/b/y.md"];
  assert.equal(resolvePath(paths, "x#k|l", "wiki/a/n.md"), paths[0]);
  assert.equal(resolvePath(paths, "../b/y.md", "wiki/a/n.md"), paths[2]);
  assert.equal(resolvePath(paths, "x", "wiki/n.md"), undefined);
});
test("matches git blob IDs and preserves UTF-8", async () => {
  assert.equal(
    await blobSha(new ArrayBuffer(0)),
    "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391",
  );
  const text = "笔记".repeat(9000);
  assert.equal(
    Buffer.from(toBase64(new TextEncoder().encode(text)), "base64").toString(),
    text,
  );
});
test("stale demo edits cannot overwrite a newer revision", async (t) => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
  };
  t.after(() => delete globalThis.localStorage);
  const { default: store } = await import("../src/demo.js");
  const path = "wiki/test.md";
  const { sha } = await store.put({ path, text: "first" });
  await store.put({ path, text: "second", sha });
  await assert.rejects(store.put({ path, text: "old", sha }));
  assert.equal((await store.get(path)).text, "second");
});
