import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ChevronRight,
  ChevronDown,
  FileText,
  Folder,
  FolderOpen,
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
  Download,
  NotebookPen,
} from "lucide-react";
import { allowed, title } from "../shared";
import { storage, demo } from "./storage";
import Note from "./note";
import "./style.css";

function useList(key) {
  const [list, set] = useState([]);
  return [list, set];
}

function Tree({ paths, root = "", active, go, depth = 0 }) {
  const [folded, set] = useState(null);
  const options = [
    ...new Set(
      paths
        .filter((p) => p.startsWith(root))
        .map((p) => p.slice(root.length).split(/(?<=\/)/)[0]),
    ),
  ];
  const show =
    folded === null ? depth === 0 || active.startsWith(root) : !folded;
  return (
    <>
      {root && (
        <button
          style={{ paddingLeft: depth * 14 - 6 }}
          onClick={() => set(show)}
          aria-expanded={show}
        >
          {show ? <ChevronDown /> : <ChevronRight />}
          {show ? <FolderOpen /> : <Folder />}
          <span>{root.split("/").at(-2)}</span>
        </button>
      )}
      {show &&
        options.map((part) =>
          part.endsWith("/") ? (
            <Tree
              key={part}
              {...{ paths, active, go }}
              depth={depth + 1}
              root={root + part}
            />
          ) : (
            <button
              key={part}
              className={active === root + part ? "current" : ""}
              style={{ paddingLeft: depth * 14 + 29 }}
              onClick={() => go(root + part)}
              title={part}
            >
              <FileText />
              <span>{title(part)}</span>
            </button>
          ),
        )}
    </>
  );
}

function App() {
  const [paths, setPaths] = useState([]),
    [doc, setDoc] = useState(null),
    [error, fail] = useState(""),
    [busy, loading] = useState(false);
  const [side, toggle] = useState(() => innerWidth > 820),
    [modal, open] = useState(""),
    [q, query] = useState(""),
    [matches, found] = useState([]),
    [message, hint] = useState("");
  const [recent, visit] = useList("recent"),
    [stars, star] = useList("stars");
  const dialog = useRef(),
    guard = useRef(),
    serial = useRef(0);
  const notes = paths.filter((p) => allowed(p)),
    active = doc?.path || "",
    favorite = stars.includes(active);
  async function go(path, refresh = false, create = false) {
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
        [...recent, "wiki/index.md"].find((p) => list.includes(p)) ||
        list.find((p) => allowed(p));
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
      setDoc({ ...data, path, ticket });
      visit([path, ...recent.filter((p) => p !== path)].slice(0, 30));
      if (innerWidth <= 820) toggle(false);
      document.querySelector("main").scrollTop = 0;
    } catch (e) {
      fail(e.message);
    } finally {
      if (ticket === serial.current) loading(false);
    }
  }
  useEffect(() => {
    go("", true);
  }, []);
  useEffect(() => {
    const onkey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("搜索");
      }
    };
    window.addEventListener("keydown", onkey);
    return () => window.removeEventListener("keydown", onkey);
  }, []);
  useEffect(() => {
    query("");
    hint("");
    if (modal) dialog.current.showModal();
    else dialog.current.close();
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
  function create(e) {
    e.preventDefault();
    const path = q.trim().replace(/\.md$/i, "") + ".md";
    if (!allowed(path) || !title(path))
      return hint("请填写 wiki/ 或 收藏/ 下的文档路径");
    if (paths.includes(path)) return hint("该文档已经存在");
    go(path, false, true);
  }
  return (
    <div className="shell">
      {side && (
        <>
          <div className="shade" onClick={() => toggle(false)} />
          <aside>
            <div className="brand">
              <Feather />
              墨页
              <button title="收起目录" onClick={() => toggle(false)}>
                <PanelLeft />
              </button>
            </div>
            <button className="find" onClick={() => open("搜索")}>
              <Search />
              搜索文档 <kbd>⌘ K</kbd>
            </button>
            <button onClick={() => open("最近访问")}>
              <Clock3 />
              最近访问
            </button>
            <button onClick={() => open("星标文档")}>
              <Star />
              星标文档
            </button>
            <div className="section">
              知识库
              <button
                title="新建文档"
                disabled={busy}
                onClick={() => {
                  open("新建文档");
                }}
              >
                <Plus />
              </button>
            </div>
            <nav>
              <Tree paths={notes} go={go} active={active} />
            </nav>
            <footer>
              <LockKeyhole />
              {demo ? "本地示例库" : "私人知识库"}
              <button
                title="刷新目录和当前文档"
                disabled={busy}
                onClick={() => go(active, true)}
              >
                <RefreshCw />
              </button>
            </footer>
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
          <div className="crumb">
            <BookOpen />
            {active.split("/").map((s, i, a) => (
              <React.Fragment key={i}>
                <ChevronRight />
                <span>{i === a.length - 1 ? title(s) : s}</span>
              </React.Fragment>
            ))}
          </div>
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
          <Note key={doc.ticket} {...{ doc, paths, setPaths, go, guard }} />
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
        {modal === "新建文档" ? (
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
createRoot(document.getElementById("root")).render(<App />);
