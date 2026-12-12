export function childrenOf(paths: string[], parent: string) {
  return [
    ...new Set(
      paths
        .filter((p) => p.startsWith(parent) && p !== parent)
        .map((p) => parent + p.slice(parent.length).split(/(?<=\/)/)[0]),
    ),
  ];
}
export function updatedAt(value: string, now = new Date()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (i: number) => String(i).padStart(2, "0");
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const short = pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  const prefix =
    date.toDateString() === now.toDateString()
      ? "今天"
      : date.toDateString() === yesterday.toDateString()
        ? "昨天"
        : date.getFullYear() === now.getFullYear()
          ? short
          : date.getFullYear() + "-" + short;
  return prefix + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
