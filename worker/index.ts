import {
  changeHeading,
  checkTransfer,
  parseDesk,
  type Transfer,
} from "../src/documents.ts";
import { catalogPath, parseCatalog } from "../src/libraries.ts";
import type { Write } from "../src/types.ts";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { createRemoteJWKSet, jwtVerify, SignJWT, importPKCS8 } from "jose";
import { allowed, imageType } from "../shared.ts";

type Env = {
  ACCESS_ISSUER: string;
  ACCESS_AUD: string;
  OWNER_EMAIL: string;
  GH_INSTALLATION_ID: string;
  GH_APP_ID: string;
  GH_PRIVATE_KEY: string;
  GH_REPO: string;
  GH_BRANCH?: string;
  ASSETS: { fetch(r: Request): Promise<Response> };
};
type Bindings = {
  Bindings: Env;
  Variables: {
    github: (path: string, options?: RequestInit) => Promise<Response>;
    repo: string;
    branch: string;
  };
};
const app = new Hono<Bindings>();
let keys: ReturnType<typeof createRemoteJWKSet>,
  issuer: string,
  installation: { id: string; value: string; until: number } | undefined;
export async function identify(request: Request, env: Env) {
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  if (
    !jwt ||
    !env.ACCESS_AUD ||
    !env.OWNER_EMAIL ||
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER)
  )
    return false;
  if (issuer !== env.ACCESS_ISSUER) {
    issuer = env.ACCESS_ISSUER;
    keys = createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"));
  }
  const { payload } = await jwtVerify(jwt, keys, {
    issuer,
    audience: env.ACCESS_AUD,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "email"],
  });
  return (
    typeof payload.email === "string" &&
    payload.email.toLowerCase() === env.OWNER_EMAIL.toLowerCase()
  );
}

export function protect(verify: typeof identify): MiddlewareHandler<Bindings> {
  return async (c, next) => {
    const req = c.req.raw;
    if (!(await verify(req, c.env).catch(() => false)))
      return c.text("Forbidden", 403);
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (req.headers.get("Origin") !== new URL(req.url).origin ||
        req.headers.get("X-Vault") !== "1")
    )
      return c.text("Forbidden", 403);
    await next();
    let scripts = "script-src 'self'";
    if (c.res.headers.get("content-type")?.includes("text/html")) {
      const nonce = crypto.randomUUID().replaceAll("-", "");
      scripts += " 'nonce-" + nonce + "'";
      const headers = new Headers(c.res.headers);
      for (const key of ["Content-Length", "Content-Encoding", "ETag"])
        headers.delete(key);
      const html = (await c.res.text()).replace(
        /<script(?=[\s>])/g,
        '<script nonce="' + nonce + '"',
      );
      c.res = new Response(html, { status: c.res.status, headers });
    }
    c.header("Cache-Control", "private, no-store");
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header(
      "Content-Security-Policy",
      scripts +
        "; default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
    );
  };
}
app.use("*", protect(identify));
function headers(token: string) {
  return {
    Authorization: "Bearer " + token,
    "User-Agent": "private-notes",
    "Content-Type": "application/json",
  };
}
async function token(e: Env) {
  if (
    installation?.id === e.GH_INSTALLATION_ID &&
    installation?.until > Date.now()
  )
    return installation.value;
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(
    e.GH_PRIVATE_KEY.replace(/\\n/g, "\n"),
    "RS256",
  );
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(e.GH_APP_ID)
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 540)
    .sign(key);
  const r = await fetch(
    "https://api.github.com/app/installations/" +
      e.GH_INSTALLATION_ID +
      "/access_tokens",
    {
      method: "POST",
      headers: headers(jwt),
      body: JSON.stringify({
        repositories: [e.GH_REPO.split("/")[1]],
        permissions: { contents: "write" },
      }),
    },
  );
  if (!r.ok) throw Error("installation");
  const data = await r.json();
  installation = {
    id: e.GH_INSTALLATION_ID,
    value: data.token,
    until: Date.parse(data.expires_at) - 60000,
  };
  return data.token;
}
app.use("/api/*", async (c, next) => {
  const e = c.env;
  if (!/^[\w.-]+\/[\w.-]+$/.test(e.GH_REPO))
    return c.json({ error: "请配置私有仓库" }, 503);
  const auth = headers(await token(e));
  c.set("github", async (path, options = {}) => {
    const r = await fetch("https://api.github.com" + path, {
      redirect: "error",
      ...options,
      headers: { ...auth, ...options.headers },
    });
    if (!r.ok) {
      if ([409, 422].includes(r.status)) throw Error("conflict");
      if (r.status === 404) throw Error("missing");
      throw Error("github");
    }
    return r;
  });
  c.set("repo", "/repos/" + e.GH_REPO);
  c.set("branch", e.GH_BRANCH || "main");
  await next();
});
app.onError((err, c) => {
  if (err.message === "conflict")
    return c.json(
      { error: "远端版本已变更或文件名已存在。请下载草稿后刷新。" },
      409,
    );
  if (err.message === "missing")
    return c.json({ error: "未找到文件或无权读取" }, 404);
  return c.json({ error: "无法连接 GitHub，请检查应用权限和请求额度" }, 502);
});
app.get("/api/tree", async (c) => {
  const r = await c.get("github")(
    c.get("repo") +
      "/git/trees/" +
      encodeURIComponent(c.get("branch")) +
      "?recursive=1",
  );
  const {
    tree,
    truncated,
  }: {
    tree: { path: string; type: string; mode: string }[];
    truncated: boolean;
  } = await r.json();
  if (truncated) return c.json({ error: "目录超出 GitHub 单次读取上限" }, 413);
  return c.json(
    tree
      .filter(
        (i) =>
          i.type === "blob" &&
          i.mode.startsWith("100") &&
          (i.path === catalogPath || allowed(i.path) || allowed(i.path, true)),
      )
      .map((i) => i.path),
  );
});
const files = (c: Context<Bindings>, path: string) =>
  c.get("repo") +
  "/contents/" +
  path.split("/").map(encodeURIComponent).join("/");
app.get("/api/versions", async (c) => {
  const path = c.req.query("path") ?? "";
  if (!allowed(path)) return c.json({ error: "路径不可用" }, 400);
  const params = new URLSearchParams({
    path,
    sha: c.get("branch"),
    per_page: "20",
  });
  const r = await c.get("github")(c.get("repo") + "/commits?" + params);
  const commits: { sha: string; commit: { committer: { date: string } } }[] =
    await r.json();
  return c.json(
    commits.map((x) => ({ sha: x.sha, date: x.commit.committer.date })),
  );
});
app.put("/api/transfer", async (c) => {
  const data = await c.req.json<Transfer>();
  if (
    !allowed(data.from) ||
    !allowed(data.to) ||
    typeof data.catalog !== "string" ||
    new TextEncoder().encode(data.catalog).length > 1000000
  )
    return c.json({ error: "路径或清单无效" }, 400);
  try {
    parseCatalog(data.catalog);
    parseDesk(data.catalog);
  } catch {
    return c.json({ error: "清单格式有误" }, 400);
  }
  const gh = c.get("github"),
    base = c.get("repo") + "/git",
    branch = c.get("branch").split("/").map(encodeURIComponent).join("/");
  const head = await (await gh(base + "/ref/heads/" + branch)).json();
  const parent = head.object.sha;
  const commit = await (await gh(base + "/commits/" + parent)).json();
  const snapshot = await (
    await gh(base + "/trees/" + commit.tree.sha + "?recursive=1")
  ).json();
  if (snapshot.truncated) throw Error("conflict");
  const entries: { path: string; sha: string; mode: string }[] = snapshot.tree;
  checkTransfer(
    data,
    new Map(entries.map((i) => [i.path, i.sha])),
    catalogPath,
  );
  if (!entries.some((i) => i.path === data.from && i.mode === "100644"))
    throw Error("conflict");
  const original = await gh(files(c, data.from) + "?ref=" + parent, {
    headers: { Accept: "application/vnd.github.raw+json" },
  });
  const bytes = await original.arrayBuffer();
  if (bytes.byteLength > 1000000 || (await blobSha(bytes)) !== data.sha)
    throw Error("conflict");
  const content = changeHeading(
    new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
    data.from,
    data.to,
  );
  const entry = { mode: "100644", type: "blob" };
  const tree = await (
    await gh(base + "/trees", {
      method: "POST",
      body: JSON.stringify({
        base_tree: commit.tree.sha,
        tree: [
          { ...entry, path: data.from, sha: null },
          { ...entry, path: data.to, content },
          { ...entry, path: catalogPath, content: data.catalog },
        ],
      }),
    })
  ).json();
  const next = await (
    await gh(base + "/commits", {
      method: "POST",
      body: JSON.stringify({
        message: "Move note",
        tree: tree.sha,
        parents: [parent],
      }),
    })
  ).json();
  await gh(base + "/refs/heads/" + branch, {
    method: "PATCH",
    body: JSON.stringify({ sha: next.sha, force: false }),
  });
  return c.json({
    sha: await blobSha(new TextEncoder().encode(data.catalog).buffer),
  });
});
app.get("/api/file", async (c) => {
  const p = c.req.query("path") ?? "";
  const ref = c.req.query("ref");
  if (ref && (!allowed(p) || !/^([a-f0-9]{40})$/.test(ref)))
    return c.json({ error: "版本无效" }, 400);
  const media = allowed(p, true);
  if (p !== catalogPath && !media && !allowed(p))
    return c.json({ error: "路径不可用" }, 400);
  const r = await c.get("github")(
    files(c, p) + "?ref=" + encodeURIComponent(ref || c.get("branch")),
    { headers: { Accept: "application/vnd.github.raw+json" } },
  );
  if (media)
    return new Response(r.body, {
      headers: {
        "Content-Type": imageType(p),
        "Content-Disposition": "inline",
      },
    });
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength > 1000000)
    return c.json({ error: "文档超过 1 MB，请在本机编辑" }, 413);
  return c.json({
    text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      bytes,
    ),
    sha: await blobSha(bytes),
  });
});
export async function blobSha(bytes: ArrayBuffer) {
  const blob = new Blob(["blob " + bytes.byteLength + "\0", bytes]);
  const digest = await crypto.subtle.digest("SHA-1", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function toBase64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 16384)
    s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}
app.put("/api/file", async (c) => {
  const { path, text, sha, image } = await c.req.json<Write>();
  if (path === catalogPath) {
    try {
      parseCatalog(text ?? "");
      parseDesk(text);
    } catch {
      return c.json({ error: "知识库清单无效" }, 400);
    }
  }
  const media = allowed(path, true) && !path.toLowerCase().endsWith(".svg");
  if (
    media
      ? sha || typeof image !== "string" || image.length > 7000000 || !image
      : (path !== catalogPath && !allowed(path)) ||
        typeof text !== "string" ||
        new TextEncoder().encode(text).length > 1000000 ||
        (sha && !/^[a-f0-9]{40}$/.test(sha))
  )
    return c.json({ error: "检查文件路径、格式或大小" }, 400);
  const r = await c.get("github")(files(c, path), {
    method: "PUT",
    body: JSON.stringify({
      message: sha ? "Edit note" : "Add vault file",
      content: media ? image : toBase64(new TextEncoder().encode(text)),
      branch: c.get("branch"),
      sha: sha || undefined,
    }),
  });
  return c.json({ sha: (await r.json()).content.sha });
});
app.get("/api/search", async (c) => {
  const q = c.req.query("q")?.slice(0, 100).replace(/["\\]/g, "");
  if (!q) return c.json([]);
  const r = await c.get("github")(
    "/search/code?per_page=100&q=" +
      encodeURIComponent(
        '"' + q + '" in:file extension:md repo:' + c.env.GH_REPO,
      ),
  );
  return c.json(
    ((await r.json()) as { items: { path: string }[] }).items
      .map((i) => i.path)
      .filter((p) => allowed(p)),
  );
});
app.get("*", (c) => c.env.ASSETS.fetch(c.req.raw));
export default app;
