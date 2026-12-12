import { storage } from "./storage";
import { useEffect, useState } from "react";
type Info = { date: string; count?: number };
const cache = new Map<string, { when: number; info: Promise<Info> }>();
export function invalidate(path: string) {
  cache.delete(path);
}
function load(path: string) {
  const match = cache.get(path);
  if (match && Date.now() - match.when < 120000) return match.info;
  const info = Promise.all([
    storage
      .get(path)
      .then((note) => Array.from(note.text.replace(/\s/g, "")).length)
      .catch(() => undefined),
    storage
      .versions(path)
      .then((list) => list[0]?.date || "")
      .catch(() => ""),
  ]).then(([count, date]) => ({ date, count }));
  cache.set(path, { when: Date.now(), info });
  return info;
}
export function useBookSummary(documents: string[]) {
  const [info, set] = useState<Record<string, Info>>({});
  const key = JSON.stringify(documents);
  useEffect(() => {
    let stopped = false;
    const queue: string[] = JSON.parse(key);
    async function work() {
      while (!stopped && queue.length) {
        const path = queue.shift()!;
        const result = await load(path);
        if (!stopped) set((old) => ({ ...old, [path]: result }));
      }
    }
    void work();
    void work();
    return () => {
      stopped = true;
    };
  }, [key]);
  const ready = documents.every((p) => info[p]);
  const count = !ready
    ? "…"
    : documents.some((p) => info[p].count === undefined)
      ? "—"
      : documents.reduce((n, p) => n + (info[p].count ?? 0), 0);
  return { info, count };
}
