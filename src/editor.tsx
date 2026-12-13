import type { EditorProps } from "./types";
import type { LucideIcon } from "lucide-react";
type CardInfo = {
  el: HTMLElement;
  from: number;
  to: number;
  label: string;
  url: string;
};
import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { removeTable, tableBounds } from "./table-source";
import { EditorView, keymap } from "@codemirror/view";
import { TableSource } from "./table-source";
import { Compartment, Transaction } from "@codemirror/state";
import {
  defaultKeymap,
  history,
  historyKeymap,
  undo,
  redo,
  indentWithTab,
} from "@codemirror/commands";
import { openSearchPanel, searchKeymap } from "@codemirror/search";
import { markdown } from "@codemirror/lang-markdown";
import {
  markdownTables,
  TableStyle,
  insertEmptyMarkdownTable,
} from "codemirror-markdown-tables";
import {
  syntaxHighlighting,
  HighlightStyle,
  defaultHighlightStyle,
} from "@codemirror/language";
import {
  javascriptLanguage,
  typescriptLanguage,
} from "@codemirror/lang-javascript";
import { cssLanguage } from "@codemirror/lang-css";
import { htmlLanguage } from "@codemirror/lang-html";
import { pythonLanguage } from "@codemirror/lang-python";
import { jsonLanguage } from "@codemirror/lang-json";
import { GFM } from "@lezer/markdown";
import {
  Bold,
  Italic,
  Undo2,
  Redo2,
  ImagePlus,
  Code,
  CodeXml,
  List,
  ListOrdered,
  Quote,
  Link,
  SquareCheck,
  FileSearch,
  ExternalLink,
  Pencil,
  Text,
  Table,
  Save,
  Keyboard,
  Check,
  Copy,
  PanelRight,
  PanelLeftOpen,
  PanelLeftClose,
  Grip,
} from "lucide-react";
import { livePreview, sourceMode, toggleSource, wrap, lines } from "./markdown";
import { enterFence } from "./fence-input";
import { MarkdownFile } from "./markdown-file";
import "./editor.css";

const codeLanguages = new Map(
  Object.entries({
    js: javascriptLanguage,
    javascript: javascriptLanguage,
    ts: typescriptLanguage,
    typescript: typescriptLanguage,
    python: pythonLanguage,
    py: pythonLanguage,
    css: cssLanguage,
    json: jsonLanguage,
    html: htmlLanguage,
  }),
);
const tables = new Compartment();
const grid = markdownTables({
  selectionType: "native",
  style: TableStyle.default.with({
    "--tbl-style-font-family": "inherit",
    "--tbl-style-font-size": "15px",
    "--tbl-style-default-header-alignment": "left",
  }),
  extensions: [keymap.of(defaultKeymap)],
  globalKeyBindings: [...historyKeymap, ...searchKeymap],
});
const insertGrid = insertEmptyMarkdownTable({ size: { rows: 2, cols: 3 } });

function Tool({
  icon: Icon,
  label,
  run,
  ...rest
}: {
  icon: LucideIcon;
  label: string;
  run: () => void;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      {...rest}
    >
      <Icon />
    </button>
  );
}
function put(
  v: EditorView,
  s: string,
  range: { from: number; to: number } = v.state.selection.main,
) {
  const { from, to } = range;
  v.dispatch({
    changes: { from, to, insert: s },
    selection: { anchor: from + s.length },
    scrollIntoView: true,
  });
  v.focus();
}
function list(v: EditorView, prefix: string) {
  const first = v.state.doc.lineAt(v.state.selection.main.from).text;
  const off =
    prefix === "1. "
      ? /^\d+\. /.test(first)
      : first.startsWith(prefix) &&
        !(prefix === "- " && first.startsWith("- ["));
  lines(
    v,
    (s, i) =>
      (off ? "" : prefix === "1. " ? i + 1 + ". " : prefix) +
      s.replace(/^(?:[-+*] (?:\[[ xX]\] )?|\d+\. |> )/, ""),
  );
}
export default function Editor({
  paths,
  path,
  text,
  edit,
  upload,
  dirty,
  busy,
  save,
  done,
  side,
  toggleSide,
}: EditorProps) {
  const host = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    api = useRef<EditorView>(null),
    popup = useRef<HTMLDivElement>(null),
    keys = useRef<HTMLDialogElement>(null);
  const [source, setSource] = useState(false),
    [card, select] = useState<CardInfo | null>(null),
    [outline, show] = useState(false);
  const [heading, level] = useState(0);
  const [widgets, setWidgets] = useState<HTMLElement[]>([]);
  const originals = useRef(new TableSource());
  const callbacks = useRef({ edit, upload, paths });
  callbacks.current = { edit, upload, paths };
  useLayoutEffect(() => {
    const file = new MarkdownFile(text);
    const view = new EditorView({
      parent: host.current!,
      doc: text,
      extensions: [
        markdown({
          extensions: GFM,
          codeLanguages: (name) =>
            codeLanguages.get(name.toLowerCase()) ?? null,
        }),
        ...Array.from(new Set(codeLanguages.values()), (scope) =>
          syntaxHighlighting(
            HighlightStyle.define(defaultHighlightStyle.specs, { scope }),
          ),
        ),
        history(),
        EditorView.lineWrapping,
        tables.of(grid),
        livePreview(path, () => callbacks.current.paths),
        EditorView.contentAttributes.of({
          "aria-label": "Markdown 正文",
          spellcheck: "false",
        }),
        keymap.of([
          {
            key: "Enter",
            run(view) {
              if (view.composing || view.state.field(sourceMode)) return false;
              const transaction = enterFence(view.state);
              if (!transaction) return false;
              view.dispatch(transaction);
              return true;
            },
          },
          ...["**", "*"].map((mark, i) => ({
            key: i ? "Mod-i" : "Mod-b",
            run: (v: EditorView) => {
              wrap(v, mark);
              return true;
            },
          })),
          ...historyKeymap,
          ...searchKeymap,
          ...defaultKeymap,
          indentWithTab,
        ]),
        EditorView.domEventHandlers({
          paste(e, v) {
            const f = e.clipboardData?.files[0];
            if (!f?.type.startsWith("image/")) return false;
            e.preventDefault();
            callbacks.current.upload(f, (s) => put(v, s));
            return true;
          },
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const state = u.state;
            const changes = state.field(sourceMode)
              ? []
              : originals.current.restore(state.doc);
            file.update(u.startState.doc, state.doc, u.changes);
            callbacks.current.edit(
              file.serialize(state.changes(changes).apply(state.doc)),
            );
          }
          if (u.selectionSet || u.docChanged) {
            select(null);
            level(
              u.state.doc
                .lineAt(u.state.selection.main.head)
                .text.match(/^#{1,6}(?= )/)?.[0].length || 0,
            );
          }
        }),
      ],
    });
    api.current = view;
    // The grid extension mounts and unmounts table widgets as the viewport moves.
    const syncWidgets = () => {
      const next = Array.from(
        view.contentDOM.querySelectorAll<HTMLElement>(".tbl-table-widget"),
      );
      setWidgets((old) =>
        old.length === next.length && old.every((el, i) => el === next[i])
          ? old
          : next,
      );
    };
    const observer = new MutationObserver(syncWidgets);
    observer.observe(view.contentDOM, { childList: true });
    syncWidgets();
    originals.current.remember(view.state.doc);
    view.dispatch({
      selection: view.state.selection,
      annotations: Transaction.addToHistory.of(false),
    });
    const choose = (e: Event) => select((e as CustomEvent<CardInfo>).detail);
    const clear = (e: PointerEvent) => {
      if (!(e.target as Element)?.closest?.(".card-actions,.editor-card"))
        select(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "z" &&
        !e.isComposing &&
        e.target instanceof Element &&
        e.target.closest(".tbl-table") &&
        view.dom.contains(e.target)
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) redo(view);
        else undo(view);
        return;
      }
      if (e.key === "Escape") {
        select(null);
        show(false);
      }
    };
    view.dom.addEventListener("card-select", choose);
    document.addEventListener("pointerdown", clear);
    document.addEventListener("keydown", escape, true);
    return () => {
      observer.disconnect();
      view.dom.removeEventListener("card-select", choose);
      document.removeEventListener("pointerdown", clear);
      document.removeEventListener("keydown", escape, true);
      view.destroy();
    };
  }, []);
  useLayoutEffect(() => {
    const v = api.current!;
    function handle(e: KeyboardEvent) {
      if (
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        source
      )
        return;
      const button =
        e.target instanceof Element ? e.target.closest(".select-table") : null;
      if (button && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        v.focus();
        return;
      }
      if (e.key !== "Backspace" && e.key !== "Delete") return;
      if (button) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        const spec = removeTable(v.state, v.posAtDOM(button.parentElement!));
        if (spec) {
          v.dispatch(spec);
          v.focus();
        }
        return;
      }
      const { main, ranges } = v.state.selection;
      if (e.target !== v.contentDOM || ranges.length !== 1 || !main.empty)
        return;
      const line = v.state.doc.lineAt(main.head);
      const back = e.key === "Backspace";
      if (main.head !== (back ? line.from : line.to)) return;
      if (
        (back && line.number === 1) ||
        (!back && line.number === v.state.doc.lines)
      )
        return;
      const adjacent = v.state.doc.line(line.number + (back ? -1 : 1));
      const range = tableBounds(v.state, adjacent.from);
      if (!range) return;
      const widget = widgets.find((el) => v.posAtDOM(el) === range.from);
      if (widget) {
        e.preventDefault();
        e.stopPropagation();
        widget.querySelector<HTMLButtonElement>(".select-table")?.focus();
      }
    }
    v.dom.addEventListener("keydown", handle, true);
    return () => v.dom.removeEventListener("keydown", handle, true);
  }, [widgets, source]);
  useLayoutEffect(() => {
    if (!card) return;
    card.el.classList.add("chosen");
    const anchor = () => {
      const r = card.el.getBoundingClientRect(),
        p = popup.current;
      if (p) {
        p.style.left =
          Math.max(104, Math.min(innerWidth - 104, r.x + r.width / 2)) + "px";
        p.style.top = (r.top < 96 ? r.bottom + 3 : r.top - 43) + "px";
      }
    };
    anchor();
    window.addEventListener("resize", anchor);
    document.addEventListener("scroll", anchor, true);
    return () => {
      card.el.classList.remove("chosen");
      window.removeEventListener("resize", anchor);
      document.removeEventListener("scroll", anchor, true);
    };
  }, [card]);
  const action = (fn: (view: EditorView) => unknown) => () => fn(api.current!);
  function toggle(v: EditorView) {
    const next = !v.state.field(sourceMode);
    select(null);
    setSource(next);
    if (!next) originals.current.remember(v.state.doc);
    v.dispatch({
      effects: [toggleSource.of(next), tables.reconfigure(next ? [] : grid)],
      scrollIntoView: true,
    });
    v.dispatch({
      changes: next ? originals.current.restore(v.state.doc) : [],
      ...(!next ? { selection: v.state.selection } : {}),
      annotations: Transaction.addToHistory.of(false),
    });
    v.focus();
  }
  function move(v: EditorView, pos: number) {
    v.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: "center" }),
    });
    v.focus();
    show(false);
  }
  const headings = Array.from(text.matchAll(/^(#{1,6}) (.+)$/gm));
  return (
    <div className={"writing" + (source ? " plain" : "")}>
      {widgets.map((widget, i) =>
        createPortal(
          <button
            type="button"
            className="select-table"
            aria-label="选中整张表格"
            title="选中整张表格，按 Delete 或退格键删除"
            onClick={(e) => e.currentTarget.focus()}
          >
            <Grip />
          </button>,
          widget,
          String(i),
        ),
      )}
      <div className="edit-bar">
        <Tool
          icon={side ? PanelLeftClose : PanelLeftOpen}
          label={side ? "收起目录" : "展开目录"}
          aria-expanded={side}
          aria-controls={side ? "library-sidebar" : undefined}
          run={toggleSide}
        />
        <div className="commands">
          <Tool icon={Undo2} label="撤销" run={action(undo)} />
          <Tool icon={Redo2} label="重做" run={action(redo)} />
          <i />
          <select
            aria-label="段落样式"
            value={heading}
            onChange={(e) => {
              const n = Number(e.target.value);
              lines(
                api.current!,
                (s) =>
                  (n ? "#".repeat(n) + " " : "") + s.replace(/^#{1,6} /, ""),
              );
            }}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <option key={i} value={i}>
                {i ? "标题 " + i : "正文"}
              </option>
            ))}
          </select>

          {(
            [
              [Bold, "加粗", "**"],
              [Italic, "斜体", "*"],

              [Code, "行内代码", "\x60"],
            ] as const
          ).map(([icon, label, s]) => (
            <Tool
              key={label}
              {...{ icon, label }}
              run={action((v) => wrap(v, s))}
            />
          ))}
          <i />
          <Tool
            icon={List}
            label="无序列表"
            run={action((v) => list(v, "- "))}
          />
          <Tool
            icon={ListOrdered}
            label="有序列表"
            run={action((v) => list(v, "1. "))}
          />
          <Tool
            icon={SquareCheck}
            label="任务列表"
            run={action((v) => list(v, "- [ ] "))}
          />
          <Tool icon={Quote} label="引用" run={action((v) => list(v, "> "))} />
          <i />
          <Tool
            icon={ImagePlus}
            label="插入图片"
            disabled={busy}
            run={() => file.current?.click()}
          />
          <input
            type="file"
            hidden
            ref={file}
            accept="image/png,image/jpeg,image/gif,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f, (s) => put(api.current!, s));
              e.target.value = "";
            }}
          />

          <Tool
            icon={Table}
            label="表格"
            run={action((v) => {
              insertGrid(v);
              v.focus();
            })}
          />
          <Tool
            icon={Link}
            label="链接"
            run={action((v) => wrap(v, "[", "](https://)", "链接"))}
          />
          <i />
          <Tool
            icon={FileSearch}
            label="查找替换"
            run={action(openSearchPanel)}
          />
        </div>
        <div className="finish">
          <Tool
            icon={CodeXml}
            label={source ? "即时预览" : "Markdown 源码"}
            run={action(toggle)}
            aria-pressed={source}
          />
          <Tool
            icon={PanelRight}
            className="mobile-outline"
            label="大纲"
            run={() => show(!outline)}
          />
          <Tool
            icon={dirty ? Save : Check}
            label={busy ? "保存中" : dirty ? "保存" : "已保存"}
            disabled={!dirty || busy}
            run={save}
          />
          <button className="primary" disabled={busy} onClick={done}>
            预览
          </button>
        </div>
      </div>
      <div className="paper">
        <div ref={host} className="manuscript" />
        <div className={"outline" + (outline ? " visible" : "")}>
          <strong>大纲</strong>
          {headings.map(([_, hash, label], i) =>
            i === 0 && hash === "#" ? null : (
              <button
                key={i}
                style={{ paddingLeft: Math.max(0, hash.length - 2) * 12 }}
                onClick={() => {
                  const line = text
                    .slice(0, headings[i].index)
                    .split("\n").length;
                  move(api.current!, api.current!.state.doc.line(line).from);
                }}
              >
                {label}
              </button>
            ),
          )}
        </div>
      </div>
      {card && (
        <div className="card-actions" ref={popup}>
          <Tool
            icon={Copy}
            label="复制链接"
            run={() => navigator.clipboard.writeText(card.url)}
          />
          <Tool
            icon={Link}
            label="转为普通链接"
            run={action((v) =>
              put(v, "[" + card.label + "](" + card.url + ")", card),
            )}
          />
          <Tool
            icon={Text}
            label="显示网址"
            run={action((v) => put(v, card.url, card))}
          />
          <i />
          <Tool
            icon={ExternalLink}
            label="打开链接"
            run={() => window.open(card.url, "_blank", "noopener,noreferrer")}
          />
          <Tool
            icon={Pencil}
            label="编辑链接"
            run={action((v) => move(v, card.from + card.label.length + 3))}
          />
        </div>
      )}
      <span className="count">{text.replace(/\s/g, "").length} 字符</span>
      <Tool
        className="shortcuts"
        label="快捷键"
        icon={Keyboard}
        run={() => keys.current?.showModal()}
      />
      <dialog ref={keys}>
        <div className="heading">
          快捷键<button onClick={() => keys.current?.close()}>关闭</button>
        </div>
        {["加粗 B", "斜体 I", "保存 S", "查找 F", "撤销 Z"].map((k) => (
          <p key={k}>
            {k.split(" ")[0]} <kbd>⌘ / Ctrl + {k.at(-1)}</kbd>
          </p>
        ))}
      </dialog>
    </div>
  );
}
