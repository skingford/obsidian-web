import { allowed, title } from "../shared.ts";
import { rootOf } from "./libraries.ts";
export type Desk = {
  trash: string[];
  hidden: string[];
  pins: string[];
  order: string[];
  folders: string[];
  stars: string[];
};
export function parseDesk(text?: string): Desk {
  const value = text ? JSON.parse(text).desk : null;
  const data: Desk = {
    trash: [],
    hidden: [],
    pins: [],
    order: [],
    folders: [],
    stars: [],
  };
  for (const key of Object.keys(data) as (keyof Desk)[]) {
    const entries = value?.[key] ?? [];
    if (
      !Array.isArray(entries) ||
      entries.some(
        (p) =>
          typeof p !== "string" ||
          !(p.endsWith("/") ? allowed(p + "index.md") : allowed(p)),
      )
    )
      throw Error("无效的目录记录");
    data[key] = [...new Set<string>(entries)];
  }
  return data;
}
export function flip(values: string[], value: string) {
  return values.includes(value)
    ? values.filter((p) => p !== value)
    : [value, ...values];
}
export function relocate(desk: Desk, from: string, to: string) {
  const next = { ...desk };
  for (const key of ["trash", "hidden", "pins", "order", "stars"] as const)
    next[key] = desk[key].map((p) => (p === from ? to : p));
  return next;
}
export function filename(
  root: string,
  folder: string,
  name: string,
  paths: string[],
) {
  const base = name.trim().replace(/\.md$/i, "").normalize("NFC");
  const path = folder + base + ".md";
  if (
    !base ||
    /[\\/:*?"<>|]/.test(base) ||
    !folder.endsWith("/") ||
    !allowed(path) ||
    rootOf(path) !== root ||
    base.endsWith(".") ||
    base !== base.trim()
  )
    throw Error("请填写有效的文档名称");
  if (
    paths.some((p) => p.normalize("NFC").toLowerCase() === path.toLowerCase())
  )
    throw Error("目标位置已有同名文档，请换一个名称");
  return path;
}
export function changeHeading(text: string, from: string, to: string) {
  const re = /^((?:\uFEFF)?(?:---\r?\n[\s\S]*?\r?\n---\r?\n)?# )([^\r\n]+)/;
  return text.replace(re, (all, prefix, h) =>
    h === title(from) ? prefix + title(to) : all,
  );
}
export type Transfer = {
  from: string;
  to: string;
  sha: string;
  catalog: string;
  revision?: string;
};
export type Version = { sha: string; date: string };
export function checkTransfer(
  input: Transfer,
  files: Map<string, string>,
  catalogPath: string,
) {
  const { from, to, sha, revision } = input;
  if (
    !allowed(from) ||
    !allowed(to) ||
    !sha ||
    files.get(from) !== sha ||
    files.get(catalogPath) !== revision ||
    files.has(to) ||
    from === to
  )
    throw Error("conflict");
}
