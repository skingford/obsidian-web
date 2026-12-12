import { invalidate } from "./summary";
import type { Navigate, OpenNote, Upload } from "./types";
import type { Root, RootContent } from "mdast";
import React, { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  Check,
  PanelRight,
  MessageCircleMore,
  Copy,
  Presentation,
  Download,
  Save,
  ListTree,
} from "lucide-react";
import { allowed, title, resolvePath } from "../shared";
import { storage, demo } from "./storage";
const Discussion =
  process.env.NODE_ENV === "development"
    ? React.lazy(() => import("./discussion"))
    : null;
const Editor = React.lazy(() => import("./editor"));
function wiki() {
  return (tree: Root) => {
    function walk(node: Root | RootContent) {
      if (!("children" in node) || node.type === "link") return;
      const children: RootContent[] = node.children;
      node.children = children.flatMap((child): RootContent[] => {
        if (child.type !== "text") {
          walk(child);
          return [child];
        }
        const out: RootContent[] = [];
        let from = 0;
        for (const m of child.value.matchAll(/(!?)\[\[([^\]\n]+)\]\]/g)) {
          out.push({ type: "text", value: child.value.slice(from, m.index) });
          const [url, label] = m[2].split("|");
          const value = label || title(url);
          out.push(
            m[1]
              ? { type: "image", url, alt: value }
              : { type: "link", url, children: [{ type: "text", value }] },
          );
          from = m.index + m[0].length;
        }
        return [...out, { type: "text", value: child.value.slice(from) }];
      });
    }
    walk(tree);
  };
}
export default function Note({
  doc,
  paths,
  setPaths,
  go,
  guard,
  mode,
  view,
  side,
  toggleSide,
}: {
  mode: "read" | "edit";
  view: (mode: "read" | "edit") => void;
  side: boolean;
  toggleSide: () => void;
  doc: OpenNote;
  paths: string[];
  setPaths: React.Dispatch<React.SetStateAction<string[]>>;
  go: Navigate;
  guard: React.RefObject<(() => boolean) | null>;
}) {
  const [text, edit] = useState(doc.text),
    [base, saved] = useState<Pick<OpenNote, "text" | "sha">>(doc),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const lock = useRef(false);
  const [outline, showOutline] = useState(false),
    [notice, notify] = useState("");
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify("已复制");
    } catch {
      notify("复制失败");
    }
    setTimeout(() => notify(""), 2000);
  }
  const dirty = base.text !== text;
  const front =
    text.match(/^(?:\uFEFF)?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] || "";
  const body = text.slice(front.length);
  const headers = Array.from(body.matchAll(/^(#{1,4}) (.+)$/gm));
  const resolve = (p?: string) => resolvePath(paths, p || "", doc.path);
  async function save() {
    if (lock.current || !dirty) return;
    lock.current = true;
    wait(true);
    try {
      const result = await storage.put({ path: doc.path, text, sha: base.sha });
      invalidate(doc.path);
      saved({ text, sha: result.sha });
      fail("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "保存失败");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    guard.current = () => {
      if (dirty || busy) {
        if (dirty && !busy && !error) void save();
        if (error) fail("请先处理保存失败的问题，或下载草稿后刷新");
        return true;
      }
      return false;
    };
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty || busy) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("beforeunload", leave);
    window.addEventListener("keydown", key);
    const timer = dirty && !error && !busy ? setTimeout(save, 3500) : null;
    return () => {
      guard.current = null;
      if (timer) clearTimeout(timer);
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("keydown", key);
    };
  });
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text]));
    a.download = title(doc.path) + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const upload: Upload = async (f, insert) => {
    const ext = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/gif": "gif",
      "image/webp": "webp",
    }[f?.type];
    if (!ext || f.size > 5_000_000)
      return fail("请选择 5 MB 以内的 PNG、JPEG、GIF 或 WebP 图片");
    if (lock.current) return fail("正在保存，稍后再上传");
    lock.current = true;
    wait(true);
    try {
      const path = "raw/assets/" + crypto.randomUUID() + "." + ext;
      const image = await new Promise<string>((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(",")[1]);
        r.onerror = no;
        r.readAsDataURL(f);
      });
      await storage.put({ path, image });
      setPaths((list) => [...list, path]);
      insert("![[" + path + "]]");
      fail("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "图片上传失败");
    } finally {
      lock.current = false;
      wait(false);
    }
  };
  function start() {
    document.querySelector("main")!.scrollTop = 0;
    showOutline(false);
    view("edit");
  }
  const target = document.getElementById("actions");
  const [ready, mount] = useState(false);
  useEffect(() => mount(true), []);
  return (
    <>
      {ready &&
        createPortal(
          <>
            <button className="export" onClick={download}>
              Markdown
            </button>
            <button
              className="export"
              title="打印或另存为 PDF"
              onClick={() => window.print()}
            >
              PDF
            </button>
          </>,
          document.getElementById("exports")!,
        )}
      {ready &&
        target &&
        createPortal(
          <>
            {(mode !== "read" || busy || dirty) && (
              <small>
                {busy ? (
                  "正在保存"
                ) : dirty ? (
                  "未保存"
                ) : (
                  <>
                    <Check />
                    已保存
                  </>
                )}
              </small>
            )}
            {dirty && (
              <button title="保存" onClick={save}>
                <Save />
              </button>
            )}
            <button
              className="wide"
              title="复制 Markdown"
              onClick={() => copy(text)}
            >
              <Copy />
            </button>
            <button
              className="wide"
              title="切换全屏"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen?.()
              }
            >
              <Presentation />
            </button>
            <button
              className="share"
              title="复制私人链接"
              onClick={() =>
                copy(
                  location.origin +
                    location.pathname +
                    "#" +
                    new URLSearchParams({ note: doc.path }),
                )
              }
            >
              分享
            </button>
            {notice && <output>{notice}</output>}
            {mode === "read" ? (
              <button className="primary" onClick={start}>
                编辑
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() => view("read")}
              >
                预览
              </button>
            )}
            {mode === "read" && (
              <div className="panels">
                {demo && (
                  <button
                    title="回复"
                    onClick={() =>
                      document
                        .querySelector<HTMLTextAreaElement>(".reply textarea")
                        ?.focus()
                    }
                  >
                    <MessageCircleMore />
                  </button>
                )}
                <button
                  title="文档大纲"
                  aria-pressed={outline}
                  onClick={() => showOutline(!outline)}
                >
                  <PanelRight />
                </button>
              </div>
            )}
          </>,
          target,
        )}
      {error && (
        <div role="alert">
          {error}
          <button onClick={download} title="下载草稿">
            <Download />
          </button>
          <button onClick={() => fail("")}>关闭</button>
        </div>
      )}
      {mode === "edit" ? (
        <React.Suspense fallback="正在加载编辑器…">
          <Editor
            path={doc.path}
            paths={paths}
            {...{ text, edit, upload, dirty, busy, save, side, toggleSide }}
            done={() => {
              view("read");
              document.querySelector("main")!.scrollTop = 0;
            }}
          />
        </React.Suspense>
      ) : (
        <div className="page read">
          <article>
            <>
              {!/^# /m.test(body) && <h1>{title(doc.path)}</h1>}
              <Markdown
                remarkPlugins={[gfm, wiki]}
                components={{
                  a: ({ href, children, title: description }) => {
                    if (
                      href &&
                      description &&
                      /^https?:\/\//.test(href) &&
                      URL.canParse(href)
                    ) {
                      const learner =
                        process.env.NODE_ENV === "development" &&
                        href === "https://qwerty.kaiyi.cool/";
                      return (
                        <a
                          className="bookmark"
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {learner && <img alt="" src={storage.thumbnail} />}
                          <span>
                            <strong>{children}</strong>
                            <span>{description}</span>
                            <small>
                              {learner
                                ? "Qwerty Learner"
                                : new URL(href).hostname}
                            </small>
                          </span>
                        </a>
                      );
                    }
                    const p = resolve(href);
                    return p && allowed(p) ? (
                      <a
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          go(p);
                        }}
                      >
                        {children}
                      </a>
                    ) : /^https?:\/\//.test(href || "") ? (
                      <a href={href} target="_blank" rel="noreferrer">
                        {children}
                      </a>
                    ) : (
                      <span title={href}>{children}</span>
                    );
                  },
                  img: ({ src, alt }) => {
                    const path = resolve(
                      typeof src === "string" ? src : undefined,
                    );
                    return path && allowed(path, true) ? (
                      <img alt={alt} src={storage.img(path)} />
                    ) : (
                      <em>〔{alt || "未加载图片"}〕</em>
                    );
                  },
                  table: ({ children }) => (
                    <div className="table">
                      <table>{children}</table>
                    </div>
                  ),
                }}
              >
                {body}
              </Markdown>
              {Discussion && (
                <React.Suspense>
                  <Discussion path={doc.path} />
                </React.Suspense>
              )}
            </>
          </article>
          {mode === "read" && outline && (
            <section>
              <b>
                <ListTree />
                文档大纲
              </b>
              {!headers.length && <small>暂无标题</small>}
              {headers.map(([_, h, label], i) => (
                <button
                  key={i}
                  style={{ paddingLeft: 12 + 10 * (h.length - 1) }}
                  onClick={() =>
                    document
                      .querySelectorAll(
                        "article h1,article h2,article h3,article h4",
                      )
                      [i + Number(!/^# /m.test(body))]?.scrollIntoView()
                  }
                >
                  {label}
                </button>
              ))}
            </section>
          )}
        </div>
      )}
    </>
  );
}
