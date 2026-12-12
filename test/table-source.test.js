import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { TableSource, removeTable } from "../src/table-source.ts";

test("delete only the chosen table, preserving adjacent Markdown", () => {
  const first = "| A | B |\n| --- | --- |\n| x | y |";
  const second = "| C | D |\n| --- | --- |\n| z | w |";
  const doc = first + "\n\n" + second + "\n\nAfter";
  const state = EditorState.create({ doc });
  assert.equal(
    state.update(removeTable(state, doc.indexOf(second))).state.sliceDoc(),
    first + "\n\n\nAfter",
  );
  assert.equal(
    state.update(removeTable(state, 0)).state.sliceDoc(),
    "\n" + second + "\n\nAfter",
  );
  assert.equal(removeTable(state, doc.indexOf("After")), null);
  const code = EditorState.create({ doc: "~~~md\n" + first + "\n~~~" });
  assert.equal(removeTable(code, 6), null);
});

const original =
  "|文档|附件|\n|:---|---:|\n|[[项目\\|别名]]|![[raw/assets/x.png]]|";
const formatted =
  "| 文档 | 附件 |\n| :----- | -----: |\n| [[项目\\|别名]] | ![[raw/assets/x.png]] |";
function roundtrip(before, after) {
  const source = new TableSource();
  source.remember(EditorState.create({ doc: before }).doc);
  const current = EditorState.create({ doc: after });
  return current
    .changes(source.restore(current.doc))
    .apply(current.doc)
    .toString();
}
test("leaves unchanged Obsidian tables byte-identical after live formatting", () => {
  const prefix = "---\ntags: [books]\n---\n\n# 笔记\n\n";
  const suffix = "\n\n- [x] 完成\n\n~~~md\n" + formatted + "\n~~~";
  assert.equal(
    roundtrip(prefix + original + suffix, prefix + formatted + suffix),
    prefix + original + suffix,
  );
});
test("retains cell edits, alignment and edits outside the table", () => {
  for (const changed of [
    formatted.replace("项目", "清单"),
    formatted.replace(":-----", "-----"),
  ]) {
    assert.equal(
      roundtrip(original + "\n\nOld", changed + "\n\nNew"),
      changed + "\n\nNew",
    );
  }
  assert.equal(
    roundtrip(original + "\n\nOld", formatted + "\n\nNew"),
    original + "\n\nNew",
  );
});
