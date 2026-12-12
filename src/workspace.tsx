import LibrarySwitcher from "./library-switcher";
import { invalidate } from "./summary";
import { Directory, Overview, Operations, type Action } from "./book";
import { parseDesk, flip, type Desk } from "./documents";
import type { Transfer } from "./documents";
import {
  catalogPath,
  parseCatalog,
  discover,
  rootOf,
  type Catalog,
  type Library,
} from "./libraries";
import LibraryHome from "./library-home";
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
  FileText,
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
} from "lucide-react";
import { allowed, title } from "../shared";
import { storage, demo } from "./storage";
import Note from "./note";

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
    if (next === "edit") setEditingSide(innerWidth > 820 && readingSide);
    setMode(next);
    if (innerWidth <= 820) setReadingSide(false);
  }
  const [recent, visit] = useState<string[]>([]),
    [desk, organize] = useState<Desk>(() => parseDesk()),
    [action, act] = useState<Action | null>(null);
  const stars = desk.stars;
  const dialog = useRef<HTMLDialogElement>(null),
    guard = useRef<(() => boolean) | null>(null),
    serial = useRef(0);
  const [catalog, setCatalog] = useState<Catalog>({ items: [] });
  const [selected, choose] = useState("");
  const [ready, loaded] = useState(false);
  const libraries = catalog.items.filter((l) => !l.deleted);
  const roots = new Set(libraries.map((l) => l.root));
  const available = paths.filter(
    (p) =>
      allowed(p, true) ||
      (allowed(p) && roots.has(rootOf(p)) && !desk.trash.includes(p)),
  );
  const notes = available.filter((p) => allowed(p)),
    active = doc?.path || "",
    favorite = stars.includes(active);
  const [folded, setFolded] = useState(new Set<string>());
  const folders = [...new Set(notes.flatMap(ancestors))];
  const menu = useRef<HTMLDetailsElement>(null);
  const root = selected;
  const library = libraries.find((l) => l.root === root);
  const order = new Map([...desk.order].map((p, i) => [p, i]));
  const visible = notes
    .filter((p) => rootOf(p) === root)
    .sort(
      (a, b) =>
        Number(desk.pins.includes(b)) - Number(desk.pins.includes(a)) ||
        (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity),
    );
  const tree = [
    ...visible.filter((p) => !desk.hidden.includes(p)),
    ...desk.folders.filter((f) => rootOf(f + "index.md") === root),
  ];
  function request(kind: string, path: string) {
    if (guard.current?.() || busy) return;
    if (kind === "加入目录") {
      saveDesk({ ...desk, hidden: flip(desk.hidden, path) }).catch((e) =>
        fail(e.message),
      );
      return;
    }
    act({ kind, path });
  }
  async function saveDesk(
    value: Desk,
    move?: Omit<Transfer, "catalog" | "revision">,
  ) {
    const text =
      JSON.stringify(
        { version: 1, items: catalog.items, desk: value },
        null,
        2,
      ) + "\n";
    const { sha } = move
      ? await storage.transfer({
          ...move,
          catalog: text,
          revision: catalog.sha,
        })
      : await storage.put({ path: catalogPath, text, sha: catalog.sha });
    organize(value);
    setCatalog({ ...catalog, sha });
    if (move) visit((prev) => prev.map((p) => (p === move.from ? move.to : p)));
    if (value.trash.includes(active) && library) enter(library);
  }
  const allClosed = tree.every(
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
  async function readCatalog(list: string[]) {
    const data = list.includes(catalogPath)
      ? await storage.get(catalogPath)
      : null;
    return {
      desk: parseDesk(data?.text),
      items: discover(list, data ? parseCatalog(data.text) : [], demo),
      sha: data?.sha,
    };
  }
  async function saveLibraries(items: Library[]) {
    const text = JSON.stringify({ version: 1, items, desk }, null, 2) + "\n";
    const { sha } = await storage.put({
      path: catalogPath,
      text,
      sha: catalog.sha,
    });
    setCatalog({ items, sha });
  }
  function home() {
    if (guard.current?.() || busy) return;
    view("read");
    history.replaceState(null, "", location.pathname + location.search);
    choose("");
    setDoc(null);
    open("");
    fail("");
  }
  function enter(l: Library) {
    if (guard.current?.()) {
      open("");
      return;
    }
    history.replaceState(null, "", "#" + new URLSearchParams({ book: l.root }));
    choose(l.root);
    setDoc(null);
    view("read");
    open("");
    fail("");
  }
  async function go(
    path: string,
    refresh = false,
    create = false,
    editing = false,
  ) {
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
      const next = refresh ? await readCatalog(list) : { ...catalog, desk };
      if (ticket !== serial.current) return;
      if (refresh) {
        organize(next.desk);
        setCatalog(next);
        setPaths(list);
        loaded(true);
      }
      path =
        path || new URLSearchParams(location.hash.slice(1)).get("note") || "";
      if (!path) {
        const wanted =
          new URLSearchParams(location.hash.slice(1)).get("book") || selected;
        choose(
          next.items.some((l) => l.root === wanted && !l.deleted) ? wanted : "",
        );
        setDoc(null);
        return;
      }
      if (
        !allowed(path) ||
        next.desk.trash.includes(path) ||
        !next.items.some((l) => !l.deleted && l.root === rootOf(path))
      )
        throw Error("知识库不存在或已移入回收站");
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
      choose(rootOf(path));
      setDoc({ ...data, path, ticket });
      history.replaceState(null, "", "#" + new URLSearchParams({ note: path }));
      visit([path, ...recent.filter((p) => p !== path)].slice(0, 30));
      view(editing || create ? "edit" : "read");
      document.querySelector("main")?.scrollTo(0, 0);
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
        if (!document.querySelector("dialog[open]")) open("搜索");
      }
    };
    window.addEventListener("keydown", onkey);
    return () => window.removeEventListener("keydown", onkey);
  }, []);
  useEffect(() => {
    query("");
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
              ...notes.filter(
                (p) =>
                  libraries.some(
                    (l) =>
                      l.root === rootOf(p) &&
                      l.name.toLowerCase().includes(q.trim().toLowerCase()),
                  ) || p.toLowerCase().includes(q.trim().toLowerCase()),
              ),
              ...matches,
            ]),
          ]
        : recent;
  const resultPaths = results.filter((p) => notes.includes(p));
  const resultLibraries =
    modal === "搜索" && q.trim()
      ? libraries.filter((l) =>
          l.name.toLowerCase().includes(q.trim().toLowerCase()),
        )
      : [];
  return (
    <div className="shell" data-mode={mode}>
      {!selected ? (
        <LibraryHome
          catalog={catalog}
          save={saveLibraries}
          paths={available}
          enter={enter}
          go={go}
          ready={ready}
          busy={busy}
          error={error}
          refresh={() => go("", true)}
          search={open}
          recent={recent.filter((p) => notes.includes(p))}
          stars={stars.filter((p) => notes.includes(p))}
        />
      ) : (
        <>
          {side && (
            <>
              <div className="shade" onClick={() => toggle(false)} />
              <aside id="library-sidebar">
                <div className="brand">
                  <Feather />
                  <ChevronRight />
                  <button className="back-library" onClick={home}>
                    个人知识库
                  </button>
                  <button title="收起目录" onClick={() => toggle(false)}>
                    <PanelLeft />
                  </button>
                </div>
                <div className="book">
                  <Book />
                  <LibrarySwitcher
                    current={library}
                    libraries={libraries}
                    enter={enter}
                    disabled={busy}
                  />
                  <details ref={menu}>
                    <summary title="知识库菜单" aria-label="知识库菜单">
                      <Ellipsis />
                    </summary>
                    <div
                      className="menu"
                      onClick={() => (menu.current!.open = false)}
                    >
                      <button onClick={home}>
                        <House />
                        知识库管理
                      </button>
                      <button onClick={() => open("最近访问")}>
                        <Clock3 />
                        最近访问
                      </button>
                      <button onClick={() => open("星标文档")}>
                        <Star />
                        星标文档
                      </button>
                      <button onClick={() => library && enter(library)}>
                        <ListTree />
                        目录管理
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
                    onClick={() => request("新建", root)}
                  >
                    <Plus />
                  </button>
                </div>
                <button
                  className={"home " + (!active ? "current" : "")}
                  onClick={() => library && enter(library)}
                >
                  <House />
                  首页
                </button>
                <div className="section">
                  <ListTree />
                  目录
                  <button
                    hidden={!active}
                    title="定位当前文档"
                    onClick={locate}
                  >
                    <LocateFixed />
                  </button>
                  <button
                    title={allClosed ? "展开全部" : "折叠全部"}
                    onClick={() =>
                      setFolded(
                        new Set(allClosed ? [] : [...folders, ...desk.folders]),
                      )
                    }
                  >
                    <ChevronsDownUp />
                  </button>
                </div>
                <nav aria-label="目录">
                  <Directory
                    paths={tree}
                    {...{ go, active, root, folded, setFolded, request, desk }}
                    sort={(items) =>
                      saveDesk({
                        ...desk,
                        order: [
                          ...desk.order.filter((p) => !items.includes(p)),
                          ...items,
                        ],
                      }).catch((e) => fail(e.message))
                    }
                  />
                </nav>
              </aside>
            </>
          )}
          <main className={library && !doc && !busy ? "book-cover" : undefined}>
            <header>
              {!side && (
                <button onClick={() => toggle(true)} title="显示目录">
                  <PanelLeft />
                </button>
              )}
              <div className="crumb" title={active}>
                <span>{active ? title(active) : library?.name}</span>
                <LockKeyhole />
              </div>
              <div id="exports" />
              {doc && (
                <>
                  <button
                    title={favorite ? "取消星标" : "添加星标"}
                    onClick={() =>
                      saveDesk({ ...desk, stars: flip(stars, active) }).catch(
                        (e) => fail(e.message),
                      )
                    }
                  >
                    <Star
                      fill={favorite ? "#ecb643" : "none"}
                      color={favorite ? "#cb9222" : undefined}
                    />
                  </button>
                  <div id="actions" />
                  <button
                    title="文档操作"
                    onClick={() => request("文档操作", active)}
                  >
                    <Ellipsis />
                  </button>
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
                {...{
                  doc,
                  paths: available,
                  setPaths,
                  go,
                  guard,
                  mode,
                  view,
                  side,
                }}
                toggleSide={() => toggle(!side)}
              />
            ) : (
              library && (
                <Overview
                  key={root}
                  tree={tree}
                  favorite={!!library.favorite}
                  saveFavorite={() =>
                    saveLibraries(
                      catalog.items.map((l) =>
                        l.root === root ? { ...l, favorite: !l.favorite } : l,
                      ),
                    )
                  }
                  lib={library}
                  docs={paths.filter((p) => allowed(p) && rootOf(p) === root)}
                  {...{ desk, go, request }}
                />
              )
            )}
          </main>
        </>
      )}
      {action && (
        <Operations
          key={action.kind + action.path}
          {...{ action, paths, libraries, desk, request }}
          save={saveDesk}
          close={() => act(null)}
          go={(p, edit) => go(p, false, false, edit)}
          reload={async (p, edit) => {
            act(null);
            await go(p, true, false, edit);
          }}
        />
      )}
      <dialog ref={dialog} onCancel={() => open("")}>
        <div className="heading">
          {modal}
          <button title="关闭" onClick={() => open("")}>
            <X />
          </button>
        </div>
        {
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
              {resultLibraries.map((l) => (
                <button key={l.root} onClick={() => enter(l)}>
                  <Book />
                  {l.name}
                </button>
              ))}
              {resultPaths.map((p) => (
                <button key={p} onClick={() => go(p)}>
                  <FileText />
                  <div>
                    {title(p)}
                    <small>{p}</small>
                  </div>
                </button>
              ))}
            </div>
            {!resultPaths.length && !resultLibraries.length && !message && (
              <small>暂无文档</small>
            )}
          </>
        }
        {message && <small>{message}</small>}
      </dialog>
    </div>
  );
}
