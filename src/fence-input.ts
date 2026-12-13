import { ensureSyntaxTree } from "@codemirror/language";
import {
  Text,
  type EditorState,
  type TransactionSpec,
} from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";

// YAML properties can contain literal Markdown examples.
export function propertiesEnd(doc: Text) {
  if (!/^\uFEFF?---$/.test(doc.line(1).text)) return 0;
  const lines = doc.iterLines(2);
  let end = doc.line(1).to;
  for (const line of lines) {
    end += 1 + line.length;
    if (line === "---") return end;
  }
  return 0;
}

export function enterFence(state: EditorState): TransactionSpec | null {
  const { doc, selection } = state;
  const { head, empty } = selection.main;
  const line = doc.lineAt(head);
  const match = /^( {0,3})(`{3,}|~{3,})/.exec(line.text);
  if (!match || !empty || selection.ranges.length !== 1 || head !== line.to)
    return null;
  if (head <= propertiesEnd(doc)) return null;
  const marker = line.from + match[1].length;
  const tree = ensureSyntaxTree(state, doc.length);
  const mark = tree?.resolve(marker, 1);
  const fence = mark?.parent;
  if (
    mark?.name !== "CodeMark" ||
    fence?.name !== "FencedCode" ||
    fence.from !== marker ||
    fence.parent?.name !== "Document"
  )
    return null;

  // Reuse an imported closing fence, even when the block already has content.
  const closed = fence.getChildren("CodeMark").length === 2;
  return {
    changes: {
      from: head,
      insert: Text.of(closed ? ["", ""] : ["", "", match[1] + match[2]]),
    },
    selection: { anchor: head + 1 },
    annotations: isolateHistory.of("full"),
    scrollIntoView: true,
    userEvent: "input",
  };
}
