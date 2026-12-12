import { test } from "node:test";
import assert from "node:assert/strict";
import {
  discover,
  updateLibrary,
  parseCatalog,
  rootOf,
  catalogPath,
} from "../src/libraries.ts";
const paths = [
  "wiki/a/one.md",
  "wiki/a/nested/two.md",
  "wiki/b/one.md",
  "wiki/index.md",
  "收藏/项目/one.md",
  "raw/assets/test.png",
  catalogPath,
];
const roundtrip = (items) =>
  parseCatalog(JSON.stringify({ version: 1, items }));
test("groups notes by root, keeping attachments and metadata out", () => {
  const libs = discover(paths, []);
  assert.deepEqual(
    libs.map((l) => l.root),
    ["wiki/a/", "wiki/b/", "wiki/", "收藏/"],
  );
  assert.equal(paths.filter((p) => rootOf(p) === "wiki/a/").length, 2);
});
test("renaming, deleting and restoring do not move files", () => {
  const initial = discover(paths, []);
  const edit = updateLibrary(initial, {
    ...initial[0],
    name: "A new name",
    description: "Notes",
    pinned: false,
  });
  const removed = updateLibrary(edit, { ...edit[0], deleted: true });
  const refreshed = discover(paths, roundtrip(removed));
  assert.equal(refreshed.length, 4);
  assert.equal(refreshed[0].deleted, true);
  assert.equal(refreshed[0].root, "wiki/a/");
  assert.deepEqual(
    updateLibrary(refreshed, { ...refreshed[0], deleted: false }),
    edit,
  );
});
test("empty libraries persist and collisions are rejected", () => {
  const blank = {
    name: "books",
    root: "",
    description: "",
    pinned: true,
    deleted: false,
  };
  const libs = discover([], roundtrip(updateLibrary([], blank)));
  assert.equal(libs[0].root, "wiki/books/");
  for (const name of ["", "../skip", "two/parts", "BOOKS", "books", ".hidden"])
    assert.throws(() => updateLibrary(libs, { ...blank, name }));
  assert.throws(() =>
    parseCatalog(
      JSON.stringify({ version: 1, items: [{ ...blank, root: "raw/" }] }),
    ),
  );
});
