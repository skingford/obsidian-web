import type { StorageAPI, Write } from "./types";
async function api<T>(
  path: string,
  data?: Write | import("./documents").Transfer,
): Promise<T> {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "PUT",
          headers: { "X-Vault": "1", "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("登录已失效，请先下载草稿再刷新");
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "操作失败");
  return result;
}
export const demo = process.env.NODE_ENV === "development";
export const storage: StorageAPI =
  process.env.NODE_ENV === "development"
    ? (await import("./demo")).default
    : {
        transfer: (data) => api("transfer", data),
        versions: (p) => api("versions?path=" + encodeURIComponent(p)),
        previous: (p, sha) =>
          api("file?path=" + encodeURIComponent(p) + "&ref=" + sha),
        tree: () => api("tree"),
        get: (path) => api("file?path=" + encodeURIComponent(path)),
        img: (path) => "/api/file?path=" + encodeURIComponent(path),
        search: (q) => api("search?q=" + encodeURIComponent(q)),
        put: (data) => api("file", data),
      };
