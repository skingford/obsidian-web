import test from "node:test";
import assert from "node:assert/strict";
import { childrenOf, updatedAt } from "../src/toc.ts";
test("shared contents preserve order, nested and empty groups", () => {
  const paths = [
    "wiki/a/z.md",
    "wiki/a/one/b.md",
    "wiki/a/one/a.md",
    "wiki/a/empty/",
    "wiki/b/doc.md",
  ];
  assert.deepEqual(childrenOf(paths, "wiki/a/"), [
    "wiki/a/z.md",
    "wiki/a/one/",
    "wiki/a/empty/",
  ]);
  assert.deepEqual(childrenOf(paths, "wiki/a/one/"), [
    "wiki/a/one/b.md",
    "wiki/a/one/a.md",
  ]);
  assert.deepEqual(childrenOf(paths, "wiki/a/empty/"), []);
});
test("local dates across year and midnight boundaries", () => {
  const now = new Date(2026, 0, 1, 16, 0);
  assert.equal(
    updatedAt(new Date(2025, 11, 31, 8, 1).toISOString(), now),
    "昨天 08:01",
  );
  assert.equal(
    updatedAt(new Date(2024, 0, 1, 0, 2).toISOString(), now),
    "2024-01-01 00:02",
  );
  assert.equal(updatedAt(now.toISOString(), now), "今天 16:00");
  assert.equal(updatedAt("", now), "");
});
