import type { Navigate, OpenNote } from "./types";
import React, { useEffect, useRef, useState } from "react";

import {
  Book,
  House,
  ListTree,
  LocateFixed,
  ChevronsDownUp,
  Ellipsis,
  ChevronRight,
  ChevronDown,
  FileText,
  Folder,
  PanelLeft,
  Search,
  Plus,
  RefreshCw,
  LockKeyhole,
  Star,
  Clock3,
  X,
  Check,
  Feather,
  NotebookPen,
} from "lucide-react";
import { allowed, title } from "../shared";
import { storage, demo } from "./storage";
import Note from "./note";

function Tree({
  paths,
  root = "",
  active,
  go,
  depth = 0,
  folded,
  setFolded,
}: {
  paths: string[];
  root?: string;
  active: string;
  go: Navigate;
  depth?: number;
  folded: Set<string>;
  setFolded: React.Dispatch<React.SetStateAction<Set<string>>>;
}): React.ReactNode {
  const options = [
    ...new Set(
      paths
        .filter((p) => p.startsWith(root))
        .map((p) => p.slice(root.length).split(/(?<=\/)/)[0]),
    ),
  ];
  return options.map((part) => {
    const path = root + part;
    const folder = part.endsWith("/");
    const show = !folded.has(path);
    if (!folder)
      return (
        <button
          key={path}
          style={{ paddingLeft: 30 + 24 * depth }}
          className={active === path ? "current" : ""}
          aria-current={active === path ? "page" : undefined}
          onClick={() => go(path)}
          title={path}
        >
          <span>{title(part)}</span>
        </button>
      );
    return (
      <React.Fragment key={path}>
        <button
          style={{ paddingLeft: 7 + 24 * depth }}
          onClick={() =>
            setFolded((prev) => {
              const next = new Set(prev);
              if (show) next.add(path);
              else next.delete(path);
              return next;
            })
          }
          aria-expanded={show}
        >
          {show ? <ChevronDown /> : <ChevronRight />}
          <span>{part.slice(0, -1)}</span>
        </button>
        {show && (
          <Tree
            {...{ paths, active, go, folded, setFolded }}
            depth={depth + 1}
            root={path}
          />
        )}
      </React.Fragment>
    );
  });
}
function ancestors(path: string) {
  return Array.from(path.matchAll(/\//g), (m) => path.slice(0, m.index + 1));
}

export default function Workspace() {
  const [paths, setPaths] = useState<string[]>([]),
    [doc, setDoc] = useState<OpenNote | null>(null),
    [error, fail] = useState(""),
    [busy, loading] = useState(false);
  const [readingSide, setReadingSide] = useState(() => innerWidth > 820),
    [editingSide, setEditingSide] = useState(false),
    [mode, setMode] = useState<"read" | "edit">("read"),
    [modal, open] = useState(""),
    [q, query] = useState(""),
    [matches, found] = useState<string[]>([]),
    [message, hint] = useState("");
  const side = mode === "read" ? readingSide : editingSide;
  const toggle = mode === "read" ? setReadingSide : setEditingSide;
  function view(next: "read" | "edit") {
    if (next === "edit") setEditingSide(readingSide);
    setMode(next);
    if (innerWidth <= 820) setReadingSide(false);
  }
  const [recent, visit] = useState<string[]>([]),
    [stars, star] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    guard = useRef<(() => boolean) | null>(null),
    serial = useRef(0);
  const notes = paths.filter((p) => allowed(p)),
    active = doc?.path || "",
    favorite = stars.includes(active);
  const [folded, setFolded] = useState(new Set<string>());
  const folders = [...new Set(notes.flatMap(ancestors))];
  const menu = useRef<HTMLDetailsElement>(null);
  const root = demo && active.startsWith("收藏/") ? "收藏/" : "";
  const visible = notes.filter((p) => p.startsWith(root));
  const allClosed = visible.every(
    (path) =>
      !path.slice(root.length).includes("/") ||
      folded.has(root + path.slice(root.length).split("/")[0] + "/"),
  );
  function locate() {
    setFolded(
      (prev) => new Set([...prev].filter((p) => !active.startsWith(p))),
    );
    requestAnimationFrame(() =>
      document
        .querySelector("nav .current")
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  useEffect(() => {
    function close(e: KeyboardEvent | PointerEvent) {
      if (
        ("key" in e && e.key === "Escape") ||
        !menu.current?.contains(e.target as Node)
      )
        menu.current?.removeAttribute("open");
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  async function go(path: string, refresh = false, create = false) {
    if (guard.current?.()) {
      open("");
      return;
    }
    const ticket = ++serial.current;
    loading(true);
    fail("");
    open("");
    try {
      const list = refresh ? await storage.tree() : paths;
      if (ticket !== serial.current) return;
      if (refresh) setPaths(list);
      path =
        path ||
        [
          new URLSearchParams(location.hash.slice(1)).get("note"),
          ...recent,
          demo ? "收藏/英语.md" : "wiki/index.md",
        ].find((p) => p && list.includes(p)) ||
        list.find((p) => allowed(p)) ||
        "";
      if (!path) {
        setDoc(null);
        return;
      }
      const text = "# " + title(path) + "\n\n";
      const data = create
        ? { ...(await storage.put({ path, text })), text }
        : await storage.get(path);
      if (ticket !== serial.current) return;
      if (create) setPaths([...list, path]);
      setFolded(
        (prev) =>
          new Set(
            (refresh
              ? list.filter((p) => allowed(p)).flatMap(ancestors)
              : [...prev]
            ).filter(
              (p) =>
                !path.startsWith(p) && !(demo && refresh && p === "收藏/副业/"),
            ),
          ),
      );
      setDoc({ ...data, path, ticket });
      if (location.hash)
        history.replaceState(null, "", location.pathname + location.search);
      visit([path, ...recent.filter((p) => p !== path)].slice(0, 30));
      view("read");
      document.querySelector("main")!.scrollTop = 0;
    } catch (e) {
      fail(e instanceof Error ? e.message : "读取失败");
    } finally {
      if (ticket === serial.current) loading(false);
    }
  }
  useEffect(() => {
    go("", true);
  }, []);
  useEffect(() => {
    const onkey = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        ["j", "k"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        open("搜索");
      }
    };
    window.addEventListener("keydown", onkey);
    return () => window.removeEventListener("keydown", onkey);
  }, []);
  useEffect(() => {
    query(
      modal === "新建文档"
        ? active.slice(0, active.lastIndexOf("/") + 1) || "wiki/"
        : "",
    );
    hint("");
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    found([]);
    hint("");
    if (modal !== "搜索" || !q.trim()) return;
    hint("正在搜索正文…");
    let cancel = false;
    const timer = setTimeout(
      () =>
        storage
          .search(q.trim())
          .then((results) => {
            if (!cancel) {
              found(results);
              hint("");
            }
          })
          .catch((e) => {
            if (!cancel) hint(e.message);
          }),
      550,
    );
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [q, modal]);
  const results =
    modal === "星标文档"
      ? stars
      : modal === "搜索" && q.trim()
        ? [
            ...new Set([
              ...notes.filter((p) =>
                p.toLowerCase().includes(q.trim().toLowerCase()),
              ),
              ...matches,
            ]),
          ]
        : recent;
  function create(e: React.FormEvent) {
    e.preventDefault();
    const path = q.trim().replace(/\.md$/i, "") + ".md";
    if (!allowed(path) || !title(path))
      return hint("请填写 wiki/ 或 收藏/ 下的文档路径");
    if (paths.includes(path)) return hint("该文档已经存在");
    go(path, false, true);
  }
  return (
    <div className="shell" data-mode={mode}>
      {side && (
        <>
          <div className="shade" onClick={() => toggle(false)} />
          <aside id="library-sidebar">
            <div className="brand">
              <Feather />
              <ChevronRight />
              个人知识库
              <button title="收起目录" onClick={() => toggle(false)}>
                <PanelLeft />
              </button>
            </div>
            <div className="book">
              <Book />
              <button
                className="book-title"
                title="切换知识库"
                onClick={() => open("切换知识库")}
              >
                <span>
                  {root
                    ? "awesome-bookmarks"
                    : demo
                      ? "本地示例库"
                      : "我的知识库"}
                </span>
                <LockKeyhole />
                <ChevronDown />
              </button>
              <details ref={menu}>
                <summary title="知识库菜单" aria-label="知识库菜单">
                  <Ellipsis />
                </summary>
                <div
                  className="menu"
                  onClick={() => (menu.current!.open = false)}
                >
                  <button onClick={() => open("最近访问")}>
                    <Clock3 />
                    最近访问
                  </button>
                  <button onClick={() => open("星标文档")}>
                    <Star />
                    星标文档
                  </button>
                  <button disabled={busy} onClick={() => go(active, true)}>
                    <RefreshCw />
                    刷新目录和当前文档
                  </button>
                  <button onClick={() => toggle(false)}>
                    <PanelLeft />
                    收起目录
                  </button>
                </div>
              </details>
            </div>
            <div className="search-row">
              <button className="find" onClick={() => open("搜索")}>
                <Search />
                搜索<kbd>⌘ + J</kbd>
              </button>
              <button
                title="新建文档"
                className="add"
                disabled={busy}
                onClick={() => open("新建文档")}
              >
                <Plus />
              </button>
            </div>
            <button
              className="home"
              onClick={() =>
                go(
                  visible.find(
                    (p) => p === root + "index.md" || p === "wiki/index.md",
                  ) || visible[0],
                )
              }
            >
              <House />
              首页
            </button>
            <div className="section">
              <ListTree />
              目录
              <button title="定位当前文档" onClick={locate}>
                <LocateFixed />
              </button>
              <button
                title={allClosed ? "展开全部" : "折叠全部"}
                onClick={() => setFolded(new Set(allClosed ? [] : folders))}
              >
                <ChevronsDownUp />
              </button>
            </div>
            <nav aria-label="目录">
              <Tree
                paths={visible}
                {...{ go, active, root, folded, setFolded }}
              />
            </nav>
          </aside>
        </>
      )}
      <main>
        <header>
          {!side && (
            <button onClick={() => toggle(true)} title="显示目录">
              <PanelLeft />
            </button>
          )}
          <div className="crumb" title={active}>
            <span>{title(active)}</span>
            <LockKeyhole />
          </div>
          <div id="exports" />
          {doc && (
            <>
              <button
                title={favorite ? "取消星标" : "添加星标"}
                onClick={() =>
                  star(
                    favorite
                      ? stars.filter((p) => p !== active)
                      : [active, ...stars],
                  )
                }
              >
                <Star
                  fill={favorite ? "#ecb643" : "none"}
                  color={favorite ? "#cb9222" : undefined}
                />
              </button>
              <div id="actions" />
            </>
          )}
        </header>
        {error && (
          <div role="alert">
            {error}
            <button onClick={() => fail("")}>
              <X />
            </button>
          </div>
        )}
        {busy ? (
          <div className="empty">正在读取…</div>
        ) : doc ? (
          <Note
            key={doc.ticket}
            {...{ doc, paths, setPaths, go, guard, mode, view, side }}
            toggleSide={() => toggle(!side)}
          />
        ) : (
          <div className="empty">
            <button className="primary" onClick={() => open("新建文档")}>
              <NotebookPen />
              新建文档
            </button>
          </div>
        )}
      </main>
      <dialog ref={dialog} onCancel={() => open("")}>
        <div className="heading">
          {modal}
          <button title="关闭" onClick={() => open("")}>
            <X />
          </button>
        </div>
        {modal === "切换知识库" ? (
          <div className="results">
            {["wiki/", "收藏/"].map((prefix) => {
              const path =
                notes.find((p) => p === prefix + "index.md") ||
                notes.find((p) => p.startsWith(prefix));
              return path ? (
                <button key={prefix} onClick={() => go(path)}>
                  <Book />
                  {demo && prefix === "收藏/"
                    ? "awesome-bookmarks"
                    : prefix.slice(0, -1)}
                </button>
              ) : null;
            })}
          </div>
        ) : modal === "新建文档" ? (
          <form onSubmit={create}>
            <label>
              保存路径
              <input
                autoFocus
                value={q}
                onChange={(e) => query(e.target.value)}
                placeholder="wiki/目录/标题"
              />
            </label>
            <div className="choices">
              {[
                ...new Set([
                  "wiki/",
                  "收藏/",
                  ...notes.map((p) => p.slice(0, p.lastIndexOf("/") + 1)),
                ]),
              ].map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => query(p + q.split("/").pop())}
                >
                  <Folder />
                  {p}
                </button>
              ))}
            </div>
            <button className="primary" disabled={busy}>
              <Check />
              创建
            </button>
          </form>
        ) : (
          <>
            {modal === "搜索" && (
              <input
                autoFocus
                placeholder="搜索标题或正文"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            )}
            <div className="results">
              {results
                .filter((p) => notes.includes(p))
                .map((p) => (
                  <button key={p} onClick={() => go(p)}>
                    <FileText />
                    <div>
                      {title(p)}
                      <small>{p}</small>
                    </div>
                  </button>
                ))}
            </div>
            {!results.length && !message && <small>暂无文档</small>}
          </>
        )}
        {message && <small>{message}</small>}
      </dialog>
    </div>
  );
}
