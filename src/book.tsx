import { childrenOf, updatedAt } from "./toc";
import { invalidate, useBookSummary } from "./summary";
import { Star, Info, UserRound, Search } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  Book,
  FileText,
  Trash2,
  Pin,
  Plus,
  Ellipsis,
  ChevronRight,
  ChevronDown,
  FolderPlus,
  Upload,
  LayoutTemplate,
  Link,
  PenLine,
  Pencil,
  Copy,
  Move,
  History,
  Download,
  ExternalLink,
  ListMinus,
  RotateCcw,
  X,
  Folder,
} from "lucide-react";
import { title, allowed } from "../shared";
import { rootOf, type Library } from "./libraries";
import {
  type Desk,
  type Version,
  flip,
  filename,
  changeHeading,
  relocate,
} from "./documents";
import { storage } from "./storage";
import "./book.css";
export type Action = { kind: string; path: string };
type Open = (kind: string, path: string) => void;
export function Directory({
  paths,
  root,
  active,
  go,
  request,
  folded,
  setFolded,
  desk,
  sort,
}: {
  paths: string[];
  root: string;
  active: string;
  go: (p: string) => void;
  request: Open;
  folded: Set<string>;
  setFolded: React.Dispatch<React.SetStateAction<Set<string>>>;
  desk: Desk;
  sort: (order: string[]) => void;
}) {
  const [drag, start] = useState("");
  const [over, hover] = useState("");
  function subtree(parent: string, depth: number): React.ReactNode {
    const options = childrenOf(paths, parent);
    return options.map((p) => {
      const folder = p.endsWith("/"),
        show = !folded.has(p),
        name = folder ? p.split("/").at(-2) : title(p);
      return (
        <React.Fragment key={p}>
          <div
            className={
              "node " +
              (active === p ? "current " : "") +
              (over === p ? "target" : "")
            }
            draggable={!folder}
            onDragStart={(e) => {
              start(p);
              e.dataTransfer.setData("text/plain", p);
            }}
            onDragEnd={() => {
              start("");
              hover("");
            }}
            onDragOver={(e) => {
              if (!drag || drag === p || folder) return;
              e.preventDefault();
              hover(p);
            }}
            onDrop={(e) => {
              if (!drag || drag === p || folder) return;
              e.preventDefault();
              const rest = paths.filter((x) => x !== drag);
              rest.splice(rest.indexOf(p), 0, drag);
              sort(rest);
              hover("");
              start("");
            }}
          >
            <button
              style={{ paddingLeft: depth * 24 + (folder ? 7 : 29) }}
              title={p}
              aria-current={p === active ? "page" : undefined}
              aria-expanded={folder ? show : undefined}
              onClick={() =>
                folder
                  ? setFolded((prev) => {
                      const next = new Set(prev);
                      if (show) next.add(p);
                      else next.delete(p);
                      return next;
                    })
                  : go(p)
              }
            >
              {folder && (show ? <ChevronDown /> : <ChevronRight />)}
              {desk.pins.includes(p) && <Pin />}
              <span>{name}</span>
            </button>
            <button
              title={"更多操作 " + name}
              onClick={() => request("文档操作", p)}
            >
              <Ellipsis />
            </button>
            {folder && (
              <button
                title={"在 " + name + " 中新建"}
                onClick={() => request("新建文档", p)}
              >
                <Plus />
              </button>
            )}
          </div>
          {folder && show && subtree(p, depth + 1)}
        </React.Fragment>
      );
    });
  }
  return subtree(root, 0);
}
export function Overview({
  tree,
  favorite,
  saveFavorite,
  lib,
  docs,
  desk,
  request,
  go,
}: {
  tree: string[];
  favorite: boolean;
  saveFavorite: () => Promise<void>;
  lib: Library;
  docs: string[];
  desk: Desk;
  request: Open;
  go: (p: string) => void;
}) {
  const [exporting, progress] = useState(""),
    [failure, report] = useState("");
  async function archive() {
    const files = docs.filter((p) => !desk.trash.includes(p));
    if (!files.length) return;
    report("");
    try {
      progress("正在打包…");
      const { zipSync, strToU8 } = await import("fflate");
      const result: Record<string, Uint8Array> = Object.create(null);
      for (const [i, p] of files.entries()) {
        progress(i + 1 + " / " + files.length);
        result[p.slice(lib.root.length)] = strToU8((await storage.get(p)).text);
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(zipSync(result))], {
          type: "application/zip",
        }),
      );
      a.download = lib.name + ".zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    } catch (e) {
      report(e instanceof Error ? e.message : "导出失败");
    } finally {
      progress("");
    }
  }
  const [mode, set] = useState("目录"),
    [q, search] = useState(""),
    [folded, fold] = useState(new Set<string>()),
    [saving, wait] = useState(false),
    [message, say] = useState("");
  const menu = useRef<HTMLDetailsElement>(null);
  const members = docs.filter((p) => !desk.trash.includes(p));
  const { info, count } = useBookSummary(members);
  const current = docs.filter(
    (p) =>
      (mode === "回收站"
        ? desk.trash.includes(p)
        : !desk.trash.includes(p) &&
          (mode !== "未列入目录" || desk.hidden.includes(p))) &&
      p.toLowerCase().includes(q.trim().toLowerCase()),
  );
  useEffect(() => {
    function close(e: PointerEvent | KeyboardEvent) {
      if (
        menu.current &&
        ("key" in e
          ? e.key === "Escape"
          : !menu.current.contains(e.target as Node))
      )
        menu.current.open = false;
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  async function share() {
    try {
      await navigator.clipboard.writeText(
        location.origin +
          location.pathname +
          "#" +
          new URLSearchParams({ book: lib.root }),
      );
      say("已复制知识库链接");
      setTimeout(() => say(""), 1800);
    } catch {
      report("无法复制，请检查剪贴板权限");
    }
  }
  function list(parent: string, depth: number): React.ReactNode {
    return childrenOf(tree, parent).map((p) => {
      const folder = p.endsWith("/"),
        expanded = !folded.has(p);
      const stamp = info[p]?.date;
      return (
        <React.Fragment key={p}>
          <div
            className="toc-line"
            style={{ "--depth": depth } as React.CSSProperties}
          >
            <button
              className="toc-item"
              title={p}
              aria-expanded={folder ? expanded : undefined}
              onClick={() => {
                if (!folder) return go(p);
                fold((prev) => {
                  const next = new Set(prev);
                  if (expanded) next.add(p);
                  else next.delete(p);
                  return next;
                });
              }}
            >
              <span className="toc-arrow">
                {folder ? (
                  expanded ? (
                    <ChevronDown />
                  ) : (
                    <ChevronRight />
                  )
                ) : desk.pins.includes(p) ? (
                  <Pin />
                ) : null}
              </span>
              <span className="toc-name">
                {folder ? p.split("/").at(-2) : title(p)}
              </span>
              {!folder && (
                <>
                  <span className="leader" />
                  <time
                    dateTime={stamp}
                    title={stamp ? new Date(stamp).toLocaleString() : undefined}
                  >
                    {stamp ? updatedAt(stamp) : ""}
                  </time>
                </>
              )}
            </button>
            <button
              className="toc-more"
              title={"管理 " + (folder ? p.split("/").at(-2) : title(p))}
              onClick={() => request("文档操作", p)}
            >
              <Ellipsis />
            </button>
          </div>
          {folder && expanded && list(p, depth + 1)}
        </React.Fragment>
      );
    });
  }
  return (
    <div className="overview">
      <div className="overview-head">
        <Book />
        <h1>{lib.name}</h1>
        <div className="book-actions">
          <button
            disabled={saving}
            aria-pressed={favorite}
            onClick={async () => {
              wait(true);
              report("");
              try {
                await saveFavorite();
              } catch (e) {
                report((e as Error).message);
              } finally {
                wait(false);
              }
            }}
          >
            <Star
              fill={favorite ? "#f6b535" : "none"}
              color={favorite ? "#e39f1e" : undefined}
            />
            {favorite ? "已收藏" : "收藏"}
          </button>
          <button title="复制知识库链接" onClick={share}>
            分享
          </button>
          <details ref={menu}>
            <summary title="更多操作" aria-label="知识库更多操作">
              <Ellipsis />
            </summary>
            <div className="menu" onClick={() => (menu.current!.open = false)}>
              <button onClick={() => request("新建文档", lib.root)}>
                <Plus />
                新建文档
              </button>
              {["目录", "全部文档", "未列入目录", "回收站"].map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    set(t);
                    search("");
                  }}
                >
                  {t === "回收站" ? (
                    <Trash2 />
                  ) : t === "全部文档" ? (
                    <Search />
                  ) : (
                    <FileText />
                  )}
                  {t}
                </button>
              ))}
              <button onClick={() => request("导入 Markdown", lib.root)}>
                <Upload />
                导入 Markdown
              </button>
              <button
                disabled={!!exporting || !members.length}
                onClick={archive}
              >
                <Download />
                导出 ZIP
              </button>
            </div>
          </details>
        </div>
      </div>
      <div className="book-stats">
        <span>
          <b>{members.length}</b> 文档
        </span>
        <span>
          <b>{count}</b> 字 <Info aria-label="按 Markdown 非空白字符统计" />
        </span>
      </div>
      <div className="book-byline">
        <UserRound aria-label="个人知识库" />
        {lib.description}
      </div>
      {message && <output>{message}</output>}
      {exporting && <small>{exporting}</small>}
      {failure && (
        <div role="alert">
          {failure}
          <button onClick={() => report("")}>
            <X />
          </button>
        </div>
      )}
      {mode === "目录" ? (
        <div className="toc-list" aria-label="首页目录">
          {list(lib.root, 0)}
          {!tree.length && (
            <div className="empty">
              <button
                className="primary"
                onClick={() => request("新建文档", lib.root)}
              >
                <Plus />
                新建文档
              </button>
              <button onClick={() => set("全部文档")}>全部文档</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="overview-actions">
            {["目录", "全部文档", "未列入目录", "回收站"].map((t) => (
              <button
                key={t}
                aria-pressed={mode === t}
                onClick={() => {
                  set(t);
                  search("");
                }}
              >
                {t}
              </button>
            ))}
            <input
              placeholder="搜索本库"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {current.map((p) => (
            <div key={p} className="overview-row">
              <button
                title={p}
                onClick={() =>
                  mode === "回收站" ? request("恢复文档", p) : go(p)
                }
              >
                <FileText />
                <span>
                  {title(p)}
                  <small>{p.slice(lib.root.length)}</small>
                </span>
              </button>
              {mode === "回收站" ? (
                <button onClick={() => request("恢复文档", p)}>
                  <RotateCcw />
                  恢复
                </button>
              ) : (
                <>
                  {desk.hidden.includes(p) && (
                    <button onClick={() => request("加入目录", p)}>
                      加入目录
                    </button>
                  )}
                  <button
                    title={"编辑 " + title(p)}
                    onClick={() => request("编辑文档", p)}
                  >
                    <PenLine />
                  </button>
                  <button
                    title={"管理 " + title(p)}
                    onClick={() => request("文档操作", p)}
                  >
                    <Ellipsis />
                  </button>
                </>
              )}
            </div>
          ))}
          {!current.length && <div className="empty">暂无文档</div>}
        </>
      )}
    </div>
  );
}

type Props = {
  action: Action;
  paths: string[];
  libraries: Library[];
  desk: Desk;
  close: () => void;
  request: Open;
  go: (path: string, edit?: boolean) => Promise<void>;
  save: (
    d: Desk,
    move?: { from: string; to: string; sha: string },
  ) => Promise<void>;
  reload: (p: string, edit?: boolean) => Promise<void>;
};
const templates = {
  空白文档: "",
  会议纪要: "## 议题\n\n\n## 结论\n\n\n## 行动项\n\n- [ ] ",
  读书笔记: "## 摘录\n\n> \n\n## 我的思考\n\n",
  项目计划:
    "## 目标\n\n\n## 里程碑\n\n| 时间 | 任务 | 负责人 |\n| --- | --- | --- |\n|  |  |  |\n",
};
export function Operations({
  action: { kind, path },
  paths,
  libraries,
  desk,
  close,
  request,
  go,
  save,
  reload,
}: Props) {
  const folder = path.endsWith("/"),
    root = rootOf(path + (folder ? "index.md" : "")),
    dir = folder ? path : path.slice(0, path.lastIndexOf("/") + 1);
  const [where, place] = useState(dir),
    [name, set] = useState(
      folder ? "" : title(path) + (kind === "复制文档" ? " 副本" : ""),
    ),
    [error, fail] = useState(""),
    [pending, wait] = useState(false);
  const [template, pick] = useState<keyof typeof templates>("空白文档"),
    [url, link] = useState(""),
    [files, imported] = useState<File[]>([]),
    [status, progress] = useState("");
  const [versions, history] = useState<Version[]>([]),
    [preview, show] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const folders = [
    ...new Set([
      ...libraries.map((l) => l.root),
      ...desk.folders,
      ...paths
        .filter((p) => allowed(p))
        .flatMap((p) =>
          Array.from(p.matchAll(/\//g), (m) => p.slice(0, m.index + 1)),
        ),
    ]),
  ].filter((d) => libraries.some((l) => rootOf(d + "index.md") === l.root));
  const locationUrl =
    location.origin +
    location.pathname +
    "#" +
    new URLSearchParams({ note: path });

  const isGroup = kind === "新建分组";
  const removing = kind === "删除文档" || kind === "删除分组";
  const isRestore = kind === "恢复文档";
  const renaming = kind === "重命名",
    moving = kind === "移动文档";
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector("input")?.focus();
    if (kind === "历史版本")
      storage
        .versions(path)
        .then(history)
        .catch((e) => fail(e.message));
  }, []);
  async function run(fn: () => Promise<void>) {
    if (pending) return;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "操作失败");
    } finally {
      wait(false);
    }
  }
  async function flag(key: "pins" | "hidden" | "trash") {
    await save({ ...desk, [key]: flip(desk[key], path) });
    close();
  }
  async function submit() {
    if (kind === "删除分组") {
      if (
        paths.some((p) => p.startsWith(path)) ||
        desk.folders.some((p) => p !== path && p.startsWith(path))
      )
        throw Error("请先移出分组内的文档和子分组，包括回收站中的文档");
      await save({ ...desk, folders: desk.folders.filter((d) => d !== path) });
      close();
      return;
    }
    if (removing || isRestore) {
      await flag("trash");
      return;
    }
    if (kind === "历史版本" && preview !== null) {
      const current = await storage.get(path);
      const latest = await storage.versions(path);
      if (latest[0]?.sha !== versions[0]?.sha)
        throw Error("版本已变化，请重新打开历史记录");
      await storage.put({ path, text: preview, sha: current.sha });
      invalidate(path);
      await reload(path);
      return;
    }
    if (kind === "导入 Markdown" && files.length > 1) {
      const used = [...paths];
      const batch = [];
      for (const f of files) {
        if (!/\.(?:md|markdown|txt)$/i.test(f.name) || f.size > 1000000)
          throw Error("仅支持 1 MB 以内的 Markdown 或文本文件：" + f.name);
        let destination: string;
        try {
          destination = filename(
            rootOf(where + "index.md"),
            where,
            f.name.replace(/\.(md|markdown|txt)$/i, ""),
            used,
          );
        } catch (e) {
          throw Error(f.name + " · " + (e as Error).message);
        }
        used.push(destination);
        batch.push({
          path: destination,
          text: new TextDecoder("utf-8", {
            fatal: true,
            ignoreBOM: true,
          }).decode(await f.arrayBuffer()),
        });
      }
      let count = 0;
      try {
        for (const item of batch) {
          progress("正在导入 " + (count + 1) + " / " + batch.length);
          await storage.put(item);
          count++;
        }
      } catch (e) {
        progress("");
        throw Error(
          "已写入 " + count + " 篇，请刷新目录。" + (e as Error).message,
        );
      }
      await reload(batch[0].path);
      return;
    }
    const target = filename(rootOf(where + "index.md"), where, name, paths);
    if (isGroup) {
      const group = target.slice(0, -3) + "/";
      if (rootOf(group + "index.md") !== root || folders.includes(group))
        throw Error("分组已存在或该位置属于独立知识库");
      await save({ ...desk, folders: [...desk.folders, group] });
      close();
      return;
    }
    let text = "# " + title(target) + "\n\n" + templates[template];
    if (kind === "导入 Markdown") {
      const file = files[0];
      if (!file || file.size > 1000000)
        throw Error("请选择 1 MB 以内的 Markdown 文件");
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        await file.arrayBuffer(),
      );
    }
    if (kind === "添加链接") {
      const href = new URL(url);
      if (!["https:", "http:"].includes(href.protocol))
        throw Error("请使用 HTTPS 或 HTTP 链接");
      text += href.href + "\n";
    }
    if (renaming || moving || kind === "复制文档") {
      const original = await storage.get(path);
      if (renaming || moving) {
        await save(relocate(desk, path, target), {
          from: path,
          to: target,
          sha: original.sha,
        });
        await reload(target);
        return;
      }
      text = changeHeading(original.text, path, target);
    }
    await storage.put({ path: target, text });
    await reload(target, kind === "新建文档" || kind === "从模板新建");
  }
  const choices =
    kind === "新建"
      ? ([
          [FileText, "新建文档"],
          [LayoutTemplate, "从模板新建"],
          [Upload, "导入 Markdown"],
          [FolderPlus, "新建分组"],
          [Link, "添加链接"],
        ] as const)
      : folder
        ? ([
            [FileText, "新建文档"],
            [FolderPlus, "新建分组"],
            [Upload, "导入 Markdown"],
            [Trash2, "删除分组"],
          ] as const)
        : ([
            [Pencil, "重命名"],
            [PenLine, "编辑文档"],
            [Link, "复制链接"],
            [ExternalLink, "在新标签页打开"],
            [ListMinus, desk.hidden.includes(path) ? "加入目录" : "移出目录"],
            [Copy, "复制文档"],
            [Move, "移动文档"],
            [Download, "导出 Markdown"],
            [History, "历史版本"],
            [Pin, desk.pins.includes(path) ? "取消置顶" : "置顶文档"],
            [Trash2, "删除文档"],
          ] as const);
  async function choose(label: string) {
    if (label === "复制链接") {
      await navigator.clipboard.writeText(locationUrl);
      close();
    } else if (label === "在新标签页打开") {
      window.open(locationUrl, "_blank", "noopener,noreferrer");
      close();
    } else if (label === "导出 Markdown") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([(await storage.get(path)).text]));
      a.download = path.split("/").pop()!;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      close();
    } else if (label === "编辑文档") {
      close();
      await go(path, true);
    } else if (label.includes("置顶")) await flag("pins");
    else if (label === "移出目录" || label === "加入目录") await flag("hidden");
    else request(label, path);
  }
  return (
    <dialog
      className="ops"
      ref={dialog}
      onCancel={(e) => (pending ? e.preventDefault() : close())}
    >
      <div className="heading">
        {kind === "文档操作"
          ? folder
            ? path.split("/").at(-2)
            : title(path)
          : kind}
        <button title="关闭" disabled={pending} onClick={close}>
          <X />
        </button>
      </div>
      {kind === "文档操作" || kind === "新建" ? (
        <div className="choices">
          {choices.map(([Icon, label]) => (
            <button
              key={label}
              disabled={pending}
              className={label.startsWith("删除") ? "lib-red" : ""}
              onClick={() => run(() => choose(label))}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      ) : kind === "历史版本" ? (
        <>
          {preview === null ? (
            <div className="choices">
              {versions.map((v, i) => (
                <button
                  disabled={pending}
                  key={v.sha}
                  onClick={() =>
                    run(async () =>
                      show((await storage.previous(path, v.sha)).text),
                    )
                  }
                >
                  <History />
                  {v.date ? new Date(v.date).toLocaleString() : "初始版本"}
                  {i === 0 ? " · 当前" : ""}
                </button>
              ))}
            </div>
          ) : (
            <>
              <pre>{preview}</pre>
              <div className="lib-actions">
                <button onClick={() => show(null)}>返回</button>
                <button
                  disabled={pending}
                  className="primary"
                  onClick={() => run(submit)}
                >
                  恢复此版本
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(submit);
          }}
        >
          {removing || isRestore ? (
            <p>
              {kind}「{folder ? path.split("/").at(-2) : title(path)}」？
              {kind === "删除文档" && "原文件保留，可从本库回收站恢复。"}
            </p>
          ) : (
            <>
              {kind === "导入 Markdown" && (
                <input
                  type="file"
                  multiple
                  accept=".md,.markdown,.txt"
                  required
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    imported(Array.from(e.target.files || []));
                    set(f?.name.replace(/\.(md|markdown|txt)$/i, "") || "");
                  }}
                />
              )}
              {files.length > 1 ? (
                <p>已选择 {files.length} 个文件</p>
              ) : (
                <label>
                  {isGroup ? "分组名称" : "文档标题"}
                  <input
                    required
                    autoFocus
                    maxLength={150}
                    placeholder={isGroup ? "输入分组名称" : "输入文档标题"}
                    value={name}
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
              )}
              {kind === "从模板新建" && (
                <label>
                  模板
                  <select
                    value={template}
                    onChange={(e) =>
                      pick(e.target.value as keyof typeof templates)
                    }
                  >
                    {Object.keys(templates).map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              )}
              {kind === "添加链接" && (
                <input
                  required
                  placeholder="https://"
                  type="url"
                  value={url}
                  onChange={(e) => link(e.target.value)}
                />
              )}
              {!renaming && (
                <label>
                  保存位置
                  <select value={where} onChange={(e) => place(e.target.value)}>
                    {folders
                      .filter(
                        (d) => !isGroup || rootOf(d + "index.md") === root,
                      )
                      .map((d) => {
                        const l = libraries.find(
                          (l) => l.root === rootOf(d + "index.md"),
                        );
                        return (
                          <option key={d} value={d}>
                            {l?.name} / {d.slice(l?.root.length)}
                          </option>
                        );
                      })}
                  </select>
                </label>
              )}
              {(moving || renaming) && (
                <small>文件路径会变化，其他笔记中的引用不会自动更新。</small>
              )}
            </>
          )}
          <div className="lib-actions">
            <button type="button" disabled={pending} onClick={close}>
              取消
            </button>
            <button
              disabled={pending}
              className={"primary" + (removing ? " danger" : "")}
            >
              {pending
                ? status || "保存中…"
                : removing
                  ? "确认删除"
                  : isRestore
                    ? "恢复"
                    : renaming
                      ? "保存"
                      : moving
                        ? "移动"
                        : kind === "导入 Markdown"
                          ? "导入"
                          : "创建"}
            </button>
          </div>
        </form>
      )}
      {error && <div role="alert">{error}</div>}
    </dialog>
  );
}
