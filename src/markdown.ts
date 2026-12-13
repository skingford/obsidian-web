import type { EditorState, Range } from "@codemirror/state";
import { StateField, StateEffect, Facet } from "@codemirror/state";
import { EditorView, Decoration, WidgetType } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { allowed, resolvePath } from "../shared";
import { storage } from "./storage";
import { propertiesEnd } from "./fence-input";

export const toggleSource = StateEffect.define<boolean>();
export const sourceMode = StateField.define({
  create: () => false,
  update(value, tr) {
    for (const effect of tr.effects)
      if (effect.is(toggleSource)) return effect.value;
    return value;
  },
});

class Card extends WidgetType {
  constructor(
    readonly label: string,
    readonly url: string,
    readonly description: string,
  ) {
    super();
  }
  eq(other: Card) {
    return (
      this.label === other.label &&
      this.url === other.url &&
      this.description === other.description
    );
  }
  get estimatedHeight() {
    return 104;
  }
  toDOM(view: EditorView) {
    const el = document.createElement("span");
    el.className = "bookmark editor-card";
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    const learner =
      process.env.NODE_ENV === "development" &&
      this.url === "https://qwerty.kaiyi.cool/";
    if (learner) {
      const image = new Image();
      image.src = storage.thumbnail!;
      image.alt = "";
      el.append(image);
    }
    const info = document.createElement("span");
    for (const [tag, text] of [
      ["strong", this.label],
      ["span", this.description],
      ["small", learner ? "Qwerty Learner" : new URL(this.url).hostname],
    ]) {
      const child = document.createElement(tag);
      child.textContent = text;
      info.append(child);
    }
    el.append(info);
    const select = () => {
      const line = view.state.doc.lineAt(view.posAtDOM(el));
      view.dom.dispatchEvent(
        new CustomEvent("card-select", {
          bubbles: true,
          detail: {
            el,
            from: line.from,
            to: line.to,
            url: this.url,
            label: this.label,
          },
        }),
      );
    };
    el.onclick = select;
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select();
      }
    };
    return el;
  }
}

const vault = Facet.define<(target: string) => string | undefined>();
class Picture extends WidgetType {
  constructor(readonly path: string) {
    super();
  }
  eq(other: Picture) {
    return this.path === other.path;
  }
  toDOM(view: EditorView) {
    const img = new Image();
    img.src = storage.img(this.path)!;
    img.className = "md-picture";
    img.alt = this.path.split("/").pop()!;
    img.onload = () => view.requestMeasure();
    img.onclick = () => {
      view.dispatch({ selection: { anchor: view.posAtDOM(img) } });
      view.focus();
    };
    return img;
  }
}
class Task extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: Task) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("aria-label", "任务完成状态");
    input.checked = this.checked;
    input.onchange = () => {
      const from = view.posAtDOM(input) + 1;
      if (/^\[[ xX]\]$/.test(view.state.doc.sliceString(from - 1, from + 2)))
        view.dispatch({
          changes: { from, to: from + 1, insert: input.checked ? "x" : " " },
          userEvent: "input.toggle",
        });
    };
    return input;
  }
}
function decorate(state: EditorState) {
  if (state.field(sourceMode)) return Decoration.none;
  const ranges: Range<Decoration>[] = [];
  const { doc } = state;
  const { from: start, to: end } = state.selection.main;
  const mark = (from: number, to: number, cls: string, tagName = "span") => {
    if (from < to)
      ranges.push(Decoration.mark({ class: cls, tagName }).range(from, to));
  };
  const hide = (from: number, to: number) => {
    if (from < to) ranges.push(Decoration.replace({}).range(from, to));
  };
  const focus = state.field(editing);
  const front = propertiesEnd(doc);
  const hideMarker = (from: number, to: number) => {
    // Reveal a delimiter when the caret moves inside it to edit the syntax.
    if (!(focus && start === end && from < start && start < to)) hide(from, to);
  };
  const first = doc.lineAt(start),
    last = doc.lineAt(end);
  syntaxTree(state).iterate({
    enter(ref) {
      const { from, to, name } = ref;
      if (name !== "Document" && from < front) return false;
      const active = focus && from <= last.to && to >= first.from;
      const line = doc.lineAt(from);
      if (name === "Table") return false;
      if (name === "TaskMarker") {
        ranges.push(
          Decoration.replace({
            widget: new Task(doc.sliceString(from, to).toLowerCase() === "[x]"),
          }).range(from, to),
        );
      }
      if (!active && name === "Image") {
        const raw = doc.sliceString(from, to);
        const target =
          raw.match(/^!\[\[(.+?)\]\]$/)?.[1] ??
          raw.match(/^!\[[^\]]*\]\((.+?)\)$/)?.[1];
        const path = target && state.facet(vault)[0](target);
        if (path && allowed(path, true) && storage.img(path)) {
          ranges.push(
            Decoration.replace({ widget: new Picture(path) }).range(from, to),
          );
          return false;
        }
      }
      if (
        !active &&
        name === "Link" &&
        doc.sliceString(from, to).startsWith("[[") &&
        from > 0 &&
        doc.sliceString(from - 1, from) === "["
      ) {
        return false;
      }
      if (
        !active &&
        name === "Link" &&
        from > 0 &&
        doc.sliceString(from - 1, from) === "[" &&
        doc.sliceString(to, to + 1) === "]" &&
        doc.sliceString(Math.max(0, from - 2), from - 1) !== "!"
      ) {
        const alias = doc.sliceString(from, to).lastIndexOf("|");
        hide(from - 1, from + Math.max(1, alias + 1));
        hide(to - 1, to + 1);
      }
      if (name === "FencedCode") {
        const lastLine = doc.lineAt(to).number;
        for (let i = line.number; i <= lastLine; i++)
          ranges.push(
            Decoration.line({ class: "md-fence" }).range(doc.line(i).from),
          );
        for (const marker of ref.node.getChildren("CodeMark")) {
          const boundary = doc.lineAt(marker.from);
          if (!focus || boundary.to < start || boundary.from > end)
            hide(marker.from, marker.to);
        }
        return false;
      }
      if (name.startsWith("ATXHeading")) {
        const depth = name.at(-1)!;
        const prefixEnd = from + Number(depth);
        if (active && prefixEnd === to) return false;
        ranges.push(
          Decoration.line({
            class: "md-heading md-h" + depth,
            attributes: { role: "heading", "aria-level": depth },
          }).range(line.from),
        );
        hideMarker(from, Math.min(prefixEnd + 1, to));
      }
      if (name === "Link" && !active && from === line.from && to === line.to) {
        const match = line.text.match(
          /^\[([^\]]+)\]\((https?:\/\/[^\s]+)\s+"(.+)"\)$/,
        );
        if (match && URL.canParse(match[2])) {
          ranges.push(
            Decoration.replace({
              widget: new Card(match[1], match[2], match[3]),
            }).range(from, to),
          );
          return false;
        }
      }
      if (name === "Link" || name === "URL" || name === "Autolink")
        mark(from, to, "md-link");
      if (name === "Link" && !active) {
        const m = doc.sliceString(from, to).match(/^\[([^\]]+)\]\([^\n]+\)$/);
        if (m) {
          hide(from, from + 1);
          hide(from + 1 + m[1].length, to);
          return false;
        }
      }
      if (name === "StrongEmphasis") mark(from, to, "md-bold", "strong");
      if (name === "Emphasis") mark(from, to, "md-italic", "em");
      if (name === "Strikethrough") mark(from, to, "md-strike", "s");
      if (name === "InlineCode") mark(from, to, "md-code", "code");
      if (name === "Blockquote") mark(from, to, "md-quote");
      if (["EmphasisMark", "StrikethroughMark", "CodeMark"].includes(name))
        hideMarker(from, to);
    },
  });
  return Decoration.set(ranges, true);
}
const editing = StateField.define({
  create: () => false,
  update: (value, tr) => value || !!tr.selection || tr.docChanged,
});
const format = StateField.define({
  create: decorate,
  update(old, tr) {
    if (
      !tr.docChanged &&
      !tr.selection &&
      tr.state.field(sourceMode) === tr.startState.field(sourceMode) &&
      syntaxTree(tr.startState) === syntaxTree(tr.state)
    )
      return old;
    return decorate(tr.state);
  },
  provide: (field) => EditorView.decorations.from(field),
});
export const livePreview = (from: string, paths: () => string[]) => [
  vault.of((target) => resolvePath(paths(), target, from)),
  editing,
  sourceMode,
  format,
];

export function lines(
  view: EditorView,
  transform: (line: string, index: number) => string,
) {
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
  const start = doc.lineAt(from);
  const last = doc.lineAt(
    to > from && doc.lineAt(to).from === to ? to - 1 : to,
  );
  const changes = [];
  for (let i = start.number; i <= last.number; i++) {
    const l = doc.line(i);
    changes.push({
      from: l.from,
      to: l.to,
      insert: transform(l.text, i - start.number),
    });
  }
  const delta = changes.reduce(
    (sum, c) => sum + c.insert.length - c.to + c.from,
    0,
  );
  const pos = Math.max(start.from, to + delta);
  view.dispatch({
    changes,
    selection: { anchor: from === to ? pos : start.from, head: pos },
    scrollIntoView: true,
  });
  view.focus();
}
export function wrap(
  view: EditorView,
  left: string,
  right = left,
  placeholder = "",
) {
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
  const selected = doc.sliceString(from, to) || placeholder;
  const active =
    from >= left.length &&
    doc.sliceString(from - left.length, from) === left &&
    doc.sliceString(to, to + right.length) === right;
  const anchor = active ? from - left.length : from + left.length;
  view.dispatch({
    changes: active
      ? { from: anchor, to: to + right.length, insert: selected }
      : { from, to, insert: left + selected + right },
    selection: { anchor, head: anchor + selected.length },
    scrollIntoView: true,
  });
  view.focus();
}
