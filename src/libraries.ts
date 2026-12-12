import { allowed } from "../shared.ts";
export const catalogPath = ".moye/libraries.json";
export type Library = {
  root: string;
  name: string;
  description: string;
  pinned: boolean;
  favorite?: boolean;
  deleted: boolean;
};
export type Catalog = { items: Library[]; sha?: string };
export function rootOf(path: string) {
  if (path.startsWith("收藏/")) return "收藏/";
  return path.split("/").length > 2
    ? "wiki/" + path.split("/")[1] + "/"
    : "wiki/";
}
const key = (name: string) => name.normalize("NFC").toLowerCase();
export function parseCatalog(text: string): Library[] {
  const data = JSON.parse(text);
  if (data?.version !== 1 || !Array.isArray(data.items))
    throw Error("知识库清单版本不兼容");
  const roots = new Set();
  for (const item of data.items) {
    if (
      !item ||
      typeof item.root !== "string" ||
      !allowed(item.root + "index.md") ||
      rootOf(item.root + "index.md") !== item.root ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      typeof item.description !== "string" ||
      typeof item.pinned !== "boolean" ||
      typeof item.deleted !== "boolean" ||
      roots.has(item.root)
    )
      throw Error("知识库清单格式异常");
    roots.add(item.root);
  }
  return data.items;
}
export function discover(paths: string[], items: Library[], demo = false) {
  const map = new Map(items.map((l) => [l.root, l]));
  for (const path of paths) {
    if (!allowed(path)) continue;
    const root = rootOf(path);
    if (map.has(root)) continue;
    const name =
      root === "收藏/"
        ? demo
          ? "awesome-bookmarks"
          : "收藏"
        : root === "wiki/"
          ? "知识库首页"
          : root.split("/")[1];
    map.set(root, {
      root,
      name,
      description: "",
      pinned: map.size < 6,
      deleted: false,
    });
  }
  return [...map.values()];
}
export function updateLibrary(items: Library[], input: Library) {
  const name = input.name.trim().normalize("NFC");
  if (
    !name ||
    name.length > 60 ||
    name.startsWith(".") ||
    /[\\/:*?"<>|\u0000-\u001f]/.test(name) ||
    name.endsWith(".")
  )
    throw Error("请填写有效的知识库名称，最多 60 个字符，不能包含路径符号");
  const root = input.root || "wiki/" + name + "/";
  const conflict = items.find(
    (l) =>
      l.root !== input.root &&
      (key(l.name) === key(name) || key(l.root) === key(root)),
  );
  if (conflict)
    throw Error(
      conflict.deleted
        ? "同名知识库在回收站中，请先恢复"
        : "知识库名称或目录已存在",
    );
  const next = { ...input, root, name, description: input.description.trim() };
  return input.root
    ? items.map((l) => (l.root === root ? next : l))
    : [next, ...items];
}
