import { Book, ChevronDown, LockKeyhole, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Library } from "./libraries";
import "./library-switcher.css";

const tabs = ["我个人的", "来自知识小组的", "邀请协作的"];
type Props = {
  current?: Library;
  libraries: Library[];
  enter: (l: Library) => void;
  disabled: boolean;
};
export default function LibrarySwitcher({
  current,
  libraries,
  enter,
  disabled,
}: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, toggle] = useState(false);
  const [tab, changeTab] = useState(0);
  const [query, search] = useState("");
  const [active, highlight] = useState(-1);
  const needle = query.trim().normalize("NFKC").toLocaleLowerCase();
  const items =
    tab === 0
      ? libraries
          .filter((l) =>
            l.name.normalize("NFKC").toLocaleLowerCase().includes(needle),
          )
          .sort(
            (a, b) =>
              Number(b.root === current?.root) -
              Number(a.root === current?.root),
          )
      : [];
  function close() {
    toggle(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function pick(l: Library) {
    close();
    enter(l);
  }
  function reset(value: string) {
    search(value);
    highlight(-1);
    panel.current?.querySelector(".switch-items")?.scrollTo(0, 0);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const r = arrow.current!.getBoundingClientRect(),
        popup = panel.current!;
      popup.style.left =
        Math.max(
          8,
          Math.min(r.left + 2, window.innerWidth - popup.offsetWidth - 8),
        ) + "px";
      popup.style.top =
        trigger.current!.getBoundingClientRect().bottom + 1 + "px";
    };
    const outside = (e: Event) => {
      if (
        !panel.current?.contains(e.target as Node) &&
        !trigger.current?.contains(e.target as Node)
      )
        toggle(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing) close();
    };
    position();
    window.addEventListener("resize", position);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <>
      <button
        ref={trigger}
        className="book-title"
        title="切换知识库"
        aria-label="切换知识库"
        aria-expanded={open}
        aria-controls={open ? "library-switcher" : undefined}
        disabled={disabled}
        onClick={() => {
          changeTab(0);
          reset("");
          toggle(!open);
        }}
      >
        <span>{current?.name}</span>
        <LockKeyhole />
        <ChevronDown ref={arrow} />
      </button>
      {open && (
        <div
          id="library-switcher"
          className="switch-panel"
          role="dialog"
          aria-label="快速切换知识库"
          ref={panel}
        >
          <div className="switch-tabs" role="group" aria-label="知识库来源">
            {tabs.map((label, i) => (
              <button
                key={label}
                aria-pressed={tab === i}
                onClick={() => {
                  changeTab(i);
                  reset("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="switch-search">
            <input
              ref={input}
              autoFocus={window.matchMedia("(pointer:fine)").matches}
              aria-label="搜索知识库"
              placeholder="搜索知识库"
              autoComplete="off"
              value={query}
              onChange={(e) => reset(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || !items.length) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  pick(items[Math.max(active, 0)]);
                }
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const next =
                    e.key === "ArrowDown"
                      ? (active + 1) % items.length
                      : active < 1
                        ? items.length - 1
                        : active - 1;
                  highlight(next);
                  panel.current
                    ?.querySelectorAll(".switch-item")
                    [next]?.scrollIntoView({ block: "nearest" });
                }
              }}
            />
            {query && (
              <button
                title="清空搜索"
                onClick={() => {
                  reset("");
                  input.current?.focus();
                }}
              >
                <X />
              </button>
            )}
          </div>
          <div className="switch-items">
            {items.map((l, i) => (
              <button
                className="switch-item"
                key={l.root}
                title={l.name}
                aria-current={l.root === current?.root ? "true" : undefined}
                data-focused={active === i}
                onPointerMove={() => {
                  if (active !== -1) highlight(-1);
                }}
                onClick={() => pick(l)}
              >
                <Book />
                <span>{l.name}</span>
                <LockKeyhole />
              </button>
            ))}
            {!items.length && (
              <div role="status">
                {tab === 1
                  ? "暂无来自知识小组的知识库"
                  : tab === 2
                    ? "暂无邀请协作的知识库"
                    : "未找到匹配的知识库"}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
