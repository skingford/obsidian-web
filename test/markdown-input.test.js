import assert from "node:assert/strict";
import { test } from "node:test";
import { EditorState } from "@codemirror/state";
import { markdown } from "@codemirror/lang-markdown";
import { enterFence } from "../src/fence-input.ts";
import { MarkdownFile } from "../src/markdown-file.ts";

function enter(doc, pos) {
  const state = EditorState.create({
    doc,
    selection: { anchor: pos },
    extensions: [markdown()],
  });
  const spec = enterFence(state);
  return spec && state.update(spec).state;
}

test("Enter creates a matching fence around the caret before the next paragraph", () => {
  const opening = "  ~~~~js";
  const result = enter(opening + "\nparagraph", opening.length);
  assert.equal(result.sliceDoc(), opening + "\n\n  ~~~~\nparagraph");
  assert.equal(result.selection.main.head, opening.length + 1);
});

test("Enter reuses existing fences and leaves literal input to the editor", () => {
  assert.equal(enter("```js\nbody\n```", 5).sliceDoc(), "```js\n\nbody\n```");
  for (const [doc, pos] of [
    ["~~~md\n```\n~~~", 9],
    ["---\nexample: |\n  ```\n---", 20],
    ["    ```", 7],
    ["a ```", 5],
  ])
    assert.equal(enter(doc, pos), null);
});

test("preserves Markdown line endings through table formatting and typing", () => {
  for (const end of ["\n", "\r\n", "\r"]) {
    const original =
      "---" + end + "tags: []" + end + "---\n\n|A|\r\n|---|\r\n|B|\n";
    const file = new MarkdownFile(original);
    const state = EditorState.create({ doc: original });
    assert.equal(file.serialize(state.doc), original);
    const table = state.sliceDoc().indexOf("|A|");
    const tr = state.update({
      changes: [
        { from: table, to: table + 13, insert: "| A |\n| --- |\n| B |" },
        { from: state.doc.length, insert: "**正文**" },
      ],
    });
    file.update(state.doc, tr.newDoc, tr.changes);
    assert.equal(
      file.serialize(tr.newDoc),
      original.replace("|A|\r\n|---|\r\n|B|", "| A |\r\n| --- |\r\n| B |") +
        "**正文**",
    );
  }
});
