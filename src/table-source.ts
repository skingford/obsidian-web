import { parser, GFM } from "@lezer/markdown";
import type { Text } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import type { EditorState, TransactionSpec } from "@codemirror/state";

export function tableBounds(state: EditorState, position: number) {
  const { doc } = state;
  let node = markdown.parse(doc.toString()).resolveInner(position, 1);
  while (node.name !== "Table" && node.parent) node = node.parent;
  if (node.name !== "Table" || node.parent?.name !== "Document") return null;
  const first = doc.lineAt(node.from),
    last = doc.lineAt(node.to);
  return { from: first.from, to: Math.min(last.to + 1, doc.length) };
}
export function removeTable(
  state: EditorState,
  position: number,
): TransactionSpec | null {
  const range = tableBounds(state, position);
  if (!range) return null;
  return {
    changes: range,
    selection: { anchor: range.from },
    annotations: isolateHistory.of("full"),
    userEvent: "delete.selection",
    scrollIntoView: true,
  };
}

const markdown = parser.configure(GFM);
function tables(doc: Text) {
  const text = doc.toString();
  const found: { from: number; to: number; key: string; raw: string }[] = [];
  if (!text.includes("|")) return found;
  markdown.parse(text).iterate({
    enter({ name, from, to }) {
      if (name !== "Table") return;
      const raw = text.slice(from, to);
      // Ignore padding and separator width only. Keep escaped pipes and alignment.
      const rows = raw.split("\n").map((line, i) =>
        line
          .trim()
          .replace(/^\|/, "")
          .replace(/(?<!\\)\|$/, "")
          .split(/(?<!\\)\|/)
          .map((cell) =>
            i === 1 ? cell.trim().replace(/-+/g, "-") : cell.trim(),
          ),
      );
      found.push({ from, to, key: JSON.stringify(rows), raw });
      return false;
    },
  });
  return found;
}

export class TableSource {
  private original: ReturnType<typeof tables> = [];
  remember(doc: Text) {
    this.original = tables(doc);
  }
  restore(doc: Text) {
    if (!this.original.length) return [];
    const byContent = new Map<string, string[]>();
    for (const { key, raw } of this.original) {
      const items = byContent.get(key) ?? [];
      items.push(raw);
      byContent.set(key, items);
    }
    return tables(doc).flatMap(({ from, to, key, raw }) => {
      const original = byContent.get(key)?.shift();
      return original && original !== raw
        ? [{ from, to, insert: original }]
        : [];
    });
  }
}
