import type { ChangeSet, Text } from "@codemirror/state";

// Widgets edit a CodeMirror document with logical newlines. Keep the original
// separators alongside it, including notes with a mix of LF and CRLF.
export class MarkdownFile {
  private readonly defaultBreak: string;
  private breaks: string[] | null;

  constructor(source: string) {
    const breaks = source.match(/\r\n|\r|\n/g) ?? [];
    this.defaultBreak = breaks[0] ?? "\n";
    this.breaks = breaks.some((b) => b !== this.defaultBreak) ? breaks : null;
  }

  update(before: Text, after: Text, changes: ChangeSet) {
    if (!this.breaks) return;
    const next: string[] = [];
    let start = 0;
    changes.iterChangedRanges((fromA, toA, fromB, toB) => {
      const first = before.lineAt(fromA).number - 1;
      const last = before.lineAt(toA).number - 1;
      for (let i = start; i < first; i++) next.push(this.breaks![i]);
      const inserted = after.lineAt(toB).number - after.lineAt(fromB).number;
      for (let i = 0; i < inserted; i++)
        next.push(
          i < last - first ? this.breaks![first + i] : this.defaultBreak,
        );
      start = last;
    });
    this.breaks = next.concat(this.breaks.slice(start));
  }

  serialize(doc: Text) {
    if (!this.breaks) return doc.sliceString(0, doc.length, this.defaultBreak);
    let i = 0;
    return doc.toString().replace(/\n/g, () => this.breaks![i++]);
  }
}
