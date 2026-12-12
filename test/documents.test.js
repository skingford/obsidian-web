import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeHeading,
  checkTransfer,
  filename,
  parseDesk,
  relocate,
} from "../src/documents.ts";
import { catalogPath } from "../src/libraries.ts";
const from = "wiki/notes/one.md",
  to = "wiki/travel/two.md";
test("document targets reject traversal, cross-root injections and duplicate names", () => {
  assert.equal(
    filename("wiki/notes/", "wiki/notes/team/", "post", []),
    "wiki/notes/team/post.md",
  );
  for (const name of ["../escape", "bad/slash", ".hidden", "ONE.md", " "])
    assert.throws(() => filename("wiki/notes/", "wiki/notes/", name, [from]));
  assert.throws(() => filename("wiki/notes/", "wiki/travel/", "a", []));
});
test("moves preserve aliases, frontmatter and custom headings", () => {
  const text = "---\r\ntags: [one]\r\n---\r\n# one\r\n[[one|alias]]";
  assert.equal(changeHeading(text, from, to), text.replace("# one", "# two"));
  assert.equal(changeHeading("# custom", from, to), "# custom");
  const desk = parseDesk();
  desk.order = [from];
  desk.pins = [from];
  desk.stars = [from];
  const next = relocate(desk, from, to);
  assert.deepEqual(next.order, [to]);
  assert.deepEqual(next.pins, [to]);
  assert.deepEqual(next.stars, [to]);
  assert.deepEqual(desk.order, [from]);
});
test("moves reject concurrent changes to the document, destination or metadata", () => {
  const files = new Map([
    [from, "rev1"],
    [catalogPath, "rev2"],
  ]);
  const req = { from, to, sha: "rev1", revision: "rev2", catalog: "" };
  checkTransfer(req, files, catalogPath);
  for (const edit of [
    { sha: "old" },
    { revision: "old" },
    { to: from },
    { to: ".env" },
  ])
    assert.throws(() => checkTransfer({ ...req, ...edit }, files, catalogPath));
  files.set(to, "taken");
  assert.throws(() => checkTransfer(req, files, catalogPath));
});
test("demo stores history, moves notes atomically and restores a previous version", async (t) => {
  const local = new Map();
  globalThis.localStorage = {
    getItem: (k) => local.get(k),
    setItem: (k, v) => local.set(k, v),
  };
  t.after(() => delete globalThis.localStorage);
  const { default: db } = await import("../src/demo.ts");
  const first = await db.put({ path: from, text: "# one" });
  const second = await db.put({
    path: from,
    text: "# one\n\nhello",
    sha: first.sha,
  });
  const transfer = { from, to, sha: first.sha, catalog: "{}" };
  await assert.rejects(db.transfer(transfer));
  assert.equal((await db.get(from)).text, "# one\n\nhello");
  await db.transfer({ ...transfer, sha: second.sha });
  assert.ok(!(await db.tree()).includes(from));
  const moved = await db.get(to);
  assert.equal(moved.text, "# two\n\nhello");
  const previous = await db.previous(to, first.sha);
  await db.put({ path: to, text: previous.text, sha: moved.sha });
  assert.equal((await db.get(to)).text, "# one");
});
