import React, { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  Check,
  PenLine,
  CodeXml,
  Bold,
  Italic,
  Heading2,
  List,
  Quote,
  Download,
  Save,
  ImagePlus,
  ListTree,
  Eye,
} from "lucide-react";
import { allowed, title, resolvePath } from "../shared";
import { storage } from "./storage";
const Rich = React.lazy(() => import("./rich"));
function wiki() {
  return (tree) => {
    function walk(node) {
      if (!node.children || node.type === "link") return;
      node.children = node.children.flatMap((child) => {
        if (child.type !== "text") {
          walk(child);
          return [child];
        }
        const out = [];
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
export default function Note({ doc, paths, setPaths, go, guard }) {
  const [text, edit] = useState(doc.text),
    [base, saved] = useState(doc),
    [mode, view] = useState("read"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const raw = useRef(),
    file = useRef(),
    lock = useRef(false);
  const dirty = base.text !== text;
  const front =
    text.match(/^(?:\uFEFF)?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] || "";
  const body = text.slice(front.length);
  const headers = Array.from(body.matchAll(/^(#{1,4}) (.+)$/gm));
  const resolve = (p) => resolvePath(paths, p || "", doc.path);
  async function save() {
    if (lock.current || !dirty) return;
    lock.current = true;
    wait(true);
    try {
      const result = await storage.put({ path: doc.path, text, sha: base.sha });
      saved({ text, sha: result.sha });
      fail("");
    } catch (e) {
      fail(e.message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    guard.current = () => {
      if (dirty || busy) {
        fail("请先保存修改，或下载草稿后刷新");
        return true;
      }
      return false;
    };
    const leave = (e) => {
      if (dirty || busy) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const key = (e) => {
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
      clearTimeout(timer);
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
  function insert(left, right = "") {
    const el = raw.current;
    const a = el.selectionStart,
      b = el.selectionEnd;
    el.setRangeText(left + el.value.slice(a, b) + right, a, b, "end");
    edit(el.value);
    el.focus();
  }
  async function upload(f) {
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
      const image = await new Promise((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(r.result.split(",")[1]);
        r.onerror = no;
        r.readAsDataURL(f);
      });
      await storage.put({ path, image });
      setPaths((list) => [...list, path]);
      insert("![[" + path + "]]");
      fail("");
    } catch (e) {
      fail(e.message || "图片上传失败");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function start() {
    view(
      /\[\[|!\[|<\w|^\x60{3}|^- \[[ x]\]|\r|\|.*\|/m.test(body)
        ? "source"
        : "rich",
    );
  }
  const target = document.getElementById("actions");
  const [ready, mount] = useState(false);
  useEffect(() => mount(true), []);
  return (
    <>
      {ready &&
        target &&
        createPortal(
          <>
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
            {dirty && (
              <button title="保存" onClick={save}>
                <Save />
              </button>
            )}
            {mode === "read" ? (
              <button className="primary" onClick={start}>
                <PenLine />
                编辑
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() => view("read")}
              >
                <Eye />
                预览
              </button>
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
      <div className={"page " + mode}>
        <article>
          {mode === "read" ? (
            <>
              {!/^# /m.test(body) && <h1>{title(doc.path)}</h1>}
              <Markdown
                remarkPlugins={[gfm, wiki]}
                components={{
                  a: ({ href, children }) => {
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
                    ) : /^https?:\/\//.test(href) ? (
                      <a href={href} target="_blank" rel="noreferrer">
                        {children}
                      </a>
                    ) : (
                      <span title={href}>{children}</span>
                    );
                  },
                  img: ({ src, alt }) => {
                    const path = resolve(src);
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
            </>
          ) : mode === "rich" ? (
            <React.Suspense fallback="正在启动编辑器…">
              <Rich
                body={body}
                change={(s) => edit(front + s)}
                source={() => view("source")}
              />
            </React.Suspense>
          ) : (
            <>
              <div className="tools">
                <CodeXml />
                <small>Markdown</small>
                {[
                  [Bold, "加粗", "**", "**"],
                  [Italic, "斜体", "*", "*"],
                  [Heading2, "二级标题", "\n## "],
                  [List, "列表", "\n- "],
                  [Quote, "引用", "\n> "],
                ].map(([Icon, label, l, r]) => (
                  <button
                    title={label}
                    key={label}
                    onClick={() => insert(l, r)}
                  >
                    <Icon />
                  </button>
                ))}
                <button title="插入图片" onClick={() => file.current.click()}>
                  <ImagePlus />
                </button>
                <input
                  type="file"
                  hidden
                  ref={file}
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  onChange={(e) => upload(e.target.files[0])}
                />
              </div>
              <textarea
                aria-label="Markdown 正文"
                ref={raw}
                value={text}
                onChange={(e) => edit(e.target.value)}
                onPaste={(e) => {
                  const f = e.clipboardData.files[0];
                  if (f) {
                    e.preventDefault();
                    upload(f);
                  }
                }}
              />
            </>
          )}
        </article>
        {mode === "read" && headers.length > 0 && (
          <section>
            <b>
              <ListTree />
              文档大纲
            </b>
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
    </>
  );
}
