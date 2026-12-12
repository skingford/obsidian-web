import React, { useEffect, useRef, useState } from "react";
import {
  Book,
  BookOpen,
  Clock3,
  ChevronDown,
  ChevronRight,
  Feather,
  LayoutGrid,
  List,
  LockKeyhole,
  Menu,
  PanelLeft,
  PenLine,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
  Ellipsis,
} from "lucide-react";
import { allowed, title } from "../shared";
import { rootOf, updateLibrary, type Library, type Catalog } from "./libraries";
import type { Navigate } from "./types";
import "./library.css";

const blank: Library = {
  name: "",
  description: "",
  root: "",
  pinned: true,
  deleted: false,
};
type Props = {
  catalog: Catalog;
  save: (items: Library[]) => Promise<void>;
  paths: string[];
  enter: (library: Library) => void;
  go: Navigate;
  ready: boolean;
  busy: boolean;
  error: string;
  refresh: () => void;
  search: (s: string) => void;
  recent: string[];
  stars: string[];
};
export default function LibraryHome({
  catalog,
  save,
  paths,
  enter,
  go,
  ready,
  busy,
  error,
  refresh,
  search,
  recent,
  stars,
}: Props) {
  const [collapsed, fold] = useState(false),
    [hidden, hide] = useState(false),
    [list, setList] = useState(false),
    [drawer, toggle] = useState(false);
  const [tab, filter] = useState("我个人的"),
    [draft, set] = useState<Library>(blank),
    [action, ask] = useState(""),
    [pending, wait] = useState(false),
    [warning, warn] = useState("");
  const [menu, more] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const active = catalog.items.filter((l) => !l.deleted),
    common = active.filter((l) => l.pinned),
    trash = catalog.items.filter((l) => l.deleted);
  const shown =
    tab === "回收站"
      ? trash
      : tab === "常用"
        ? common
        : tab === "收藏"
          ? active.filter((l) => l.favorite)
          : active;
  const notes = new Map<string, string[]>();
  for (const p of paths.filter((p) => allowed(p))) {
    const root = rootOf(p);
    if (!notes.has(root)) notes.set(root, []);
    notes.get(root)!.push(p);
  }
  const members = (l: Library) => notes.get(l.root) || [];
  function prompt(name: string, l = blank) {
    more("");
    warn("");
    set(l);
    ask(name);
    toggle(false);
  }
  useEffect(() => {
    if (action) {
      dialog.current?.showModal();
      dialog.current?.querySelector("input")?.focus();
    } else dialog.current?.close();
  }, [action]);
  useEffect(() => {
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (
        "key" in e
          ? e.key === "Escape"
          : !(e.target as Element)?.closest(".lib-more")
      )
        more("");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  async function commit(input: Library) {
    if (pending) return;
    wait(true);
    warn("");
    more("");
    try {
      await save(updateLibrary(catalog.items, input));
      if (!input.root || action === "恢复知识库") filter("我个人的");
      if (!input.root) fold(false);
      ask("");
    } catch (e) {
      warn(e instanceof Error ? e.message : "保存失败");
    } finally {
      wait(false);
    }
  }
  const disabled = pending || busy || !ready;
  function label(l: Library) {
    return (
      <span className="lib-label">
        <span>{l.name}</span>
        <LockKeyhole aria-label="私有" />
      </span>
    );
  }
  function tile(l: Library, compact = false) {
    const docs = members(l);
    return (
      <div className="lib-tile" key={l.root}>
        <button
          className="lib-link"
          disabled={disabled}
          onClick={() => (l.deleted ? prompt("恢复知识库", l) : enter(l))}
        >
          <Book className="lib-book" />
          <span>
            {label(l)}
            {(l.description || !compact) && (
              <small>{l.description || docs.length + " 篇文档"}</small>
            )}
          </span>
        </button>
        {!compact && (
          <>
            {l.deleted ? (
              <button
                className="lib-restore"
                title={"恢复 " + l.name}
                onClick={() => prompt("恢复知识库", l)}
              >
                <RotateCcw />
                恢复
              </button>
            ) : (
              <div className="lib-more">
                <button
                  title={"管理 " + l.name}
                  aria-expanded={menu === l.root}
                  disabled={disabled}
                  onClick={() => more(menu === l.root ? "" : l.root)}
                >
                  <Ellipsis />
                </button>
                {menu === l.root && (
                  <div className="menu">
                    <button onClick={() => prompt("编辑知识库", l)}>
                      <PenLine />
                      编辑知识库
                    </button>
                    <button onClick={() => commit({ ...l, pinned: !l.pinned })}>
                      {l.pinned ? <PinOff /> : <Pin />}
                      {l.pinned ? "取消常用" : "设为常用"}
                    </button>
                    <button
                      className="lib-red"
                      onClick={() => prompt("删除知识库", l)}
                    >
                      <Trash2 />
                      删除知识库
                    </button>
                  </div>
                )}
              </div>
            )}
            {!l.deleted && !list && (
              <div className="lib-docs">
                {docs.slice(0, 3).map((p) => (
                  <button
                    key={p}
                    title={p}
                    disabled={disabled}
                    onClick={() => go(p)}
                  >
                    <span>{title(p)}</span>
                  </button>
                ))}
                {!docs.length && <small>暂无文档</small>}
              </div>
            )}
          </>
        )}
      </div>
    );
  }
  const deleting = action === "删除知识库",
    restoring = action === "恢复知识库";
  return (
    <div className="library">
      {drawer && <div className="shade" onClick={() => toggle(false)} />}
      <aside className={drawer ? "drawer" : ""}>
        <div className="lib-brand">
          <Feather />
          墨页
          <button
            title="刷新知识库"
            onClick={refresh}
            disabled={pending || busy}
          >
            <RefreshCw />
          </button>
          <button
            className="lib-mobile"
            title="收起导航"
            onClick={() => toggle(false)}
          >
            <PanelLeft />
          </button>
        </div>
        <div className="search-row">
          <button className="find" onClick={() => search("搜索")}>
            <Search />
            搜索<kbd>⌘ J</kbd>
          </button>
          <button
            className="add"
            title="新建知识库"
            disabled={disabled}
            onClick={() => prompt("创建知识库")}
          >
            <Plus />
          </button>
        </div>
        <button className="lib-nav" onClick={() => search("最近访问")}>
          <Clock3 />
          最近访问<small>{recent.length}</small>
        </button>
        <button className="lib-nav" onClick={() => search("星标文档")}>
          <Star />
          星标文档<small>{stars.length}</small>
        </button>
        <button
          className="lib-nav"
          onClick={() => {
            filter("回收站");
            toggle(false);
          }}
        >
          <Trash2 />
          回收站<small>{trash.length}</small>
        </button>
        <button
          className="lib-nav current"
          aria-expanded={!hidden}
          onClick={() => {
            hide(!hidden);
            filter("我个人的");
          }}
        >
          {hidden ? <ChevronRight /> : <ChevronDown />}知识库
          <ChevronRight />
        </button>
        <div className="lib-index">
          {!hidden &&
            active.map((l) => (
              <button key={l.root} onClick={() => enter(l)} disabled={disabled}>
                <Book className="lib-book" />
                {label(l)}
              </button>
            ))}
        </div>
      </aside>
      <main>
        <div className="lib-head">
          <button
            className="lib-mobile"
            title="打开导航"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <h1>知识库</h1>
          <button
            className="primary"
            disabled={disabled}
            onClick={() => prompt("创建知识库")}
          >
            <Plus />
            创建知识库
          </button>
        </div>
        {(error || (!action && warning)) && (
          <div role="alert">
            {error || warning}
            <button onClick={refresh}>重新加载</button>
          </div>
        )}
        {!ready && !error && <div className="empty">正在读取知识库…</div>}
        {ready && (
          <>
            {!!common.length && tab === "我个人的" && (
              <div className="lib-common">
                <div>
                  常用
                  <button
                    aria-expanded={!collapsed}
                    onClick={() => fold(!collapsed)}
                  >
                    {collapsed ? "展开" : "收起"}
                    <ChevronDown />
                  </button>
                </div>
                {!collapsed && (
                  <div className="lib-grid">
                    {common.map((l) => tile(l, true))}
                  </div>
                )}
              </div>
            )}
            <div className="lib-bar">
              <div>
                {["我个人的", "常用", "收藏", "回收站"].map((t) => (
                  <button
                    aria-pressed={tab === t}
                    key={t}
                    onClick={() => filter(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <button
                title="卡片视图"
                aria-pressed={!list}
                onClick={() => setList(false)}
              >
                <LayoutGrid />
              </button>
              <button
                title="列表视图"
                aria-pressed={list}
                onClick={() => setList(true)}
              >
                <List />
              </button>
            </div>
            <h2>{tab === "我个人的" ? "我的知识库" : tab}</h2>
            <div className={list ? "lib-list" : "lib-grid"}>
              {shown.map((l) => tile(l))}
            </div>
            {!shown.length && (
              <div className="lib-empty">
                <BookOpen />
                {tab === "回收站"
                  ? "回收站为空"
                  : tab === "常用"
                    ? "暂无常用知识库"
                    : "暂无知识库"}
              </div>
            )}
          </>
        )}
      </main>
      <dialog
        ref={dialog}
        onCancel={(e) => (pending ? e.preventDefault() : ask(""))}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commit({ ...draft, deleted: deleting });
          }}
        >
          <div className="heading">
            {action}
            <button
              disabled={pending}
              type="button"
              title="关闭"
              onClick={() => ask("")}
            >
              <X />
            </button>
          </div>
          {deleting || restoring ? (
            <>
              <p>
                {deleting ? "移入回收站" : "恢复"}「{draft.name}」及其中的{" "}
                {members(draft).length} 篇文档？
              </p>
              <small>
                原始文件保留在 {draft.root}，
                {deleting ? "可在回收站中恢复。" : "恢复后可在首页访问。"}
              </small>
            </>
          ) : (
            <>
              <label>
                知识库名称
                <input
                  required
                  maxLength={60}
                  placeholder="例如：前端学习笔记"
                  value={draft.name}
                  onChange={(e) => set({ ...draft, name: e.target.value })}
                />
              </label>
              <label>
                简介
                <textarea
                  maxLength={150}
                  placeholder="选填"
                  value={draft.description}
                  onChange={(e) =>
                    set({ ...draft, description: e.target.value })
                  }
                />
              </label>
              <label className="lib-pin">
                <input
                  type="checkbox"
                  checked={draft.pinned}
                  onChange={(e) => set({ ...draft, pinned: e.target.checked })}
                />
                设为常用
              </label>
              <small>
                文档目录　
                {draft.root ||
                  "wiki/" + (draft.name.trim() || "知识库名称") + "/"}
              </small>
            </>
          )}
          {warning && <p role="alert">{warning}</p>}
          <div className="lib-actions">
            <button type="button" disabled={pending} onClick={() => ask("")}>
              取消
            </button>
            <button
              disabled={pending}
              className={deleting ? "primary danger" : "primary"}
            >
              {pending
                ? "保存中…"
                : deleting
                  ? "移入回收站"
                  : restoring
                    ? "恢复"
                    : draft.root
                      ? "保存"
                      : "创建"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
