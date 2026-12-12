export const imageType = (p: string) =>
  (
    ({
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      gif: "image/gif",
      webp: "image/webp",
      svg: "image/svg+xml",
    }) as Record<string, string>
  )[p.split(".").pop()!.toLowerCase()];
export function allowed(path: string, media = false) {
  if (
    typeof path !== "string" ||
    path.length > 768 ||
    /[\\\u0000-\u001f]/.test(path) ||
    path
      .split("/")
      .some((x) => !x.trim() || x.startsWith(".") || x.trim() !== x)
  )
    return false;
  return media
    ? /^raw\/assets\/.+\.(png|jpe?g|gif|webp|svg)$/i.test(path)
    : /^(wiki|收藏)\/.+\.md$/i.test(path);
}
export const title = (p: string) => p.split("/").pop()!.replace(/\.md$/i, "");
export function resolvePath(paths: string[], link: string, from: string) {
  let target = link.split("|")[0].split("#")[0];
  try {
    target = decodeURIComponent(target);
  } catch {
    return;
  }
  const parts = from.split("/").slice(0, -1);
  for (const item of target.split("/")) {
    if (item === "..") parts.pop();
    else if (item !== ".") parts.push(item);
  }
  for (const option of [target.replace(/^\/+/, ""), parts.join("/")]) {
    for (const suffix of ["", ".md"])
      if (paths.includes(option + suffix)) return option + suffix;
  }
  const matches = paths.filter(
    (p) => p.endsWith("/" + target) || p.endsWith("/" + target + ".md"),
  );
  if (matches.length === 1) return matches[0];
}
