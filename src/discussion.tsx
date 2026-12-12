import React, { useRef, useState } from "react";
import {
  ThumbsUp,
  Users,
  Clock3,
  MessageSquareMore,
  BookOpen,
  Maximize2,
  Minimize2,
  PlusCircle,
  Bold,
  ListOrdered,
  List,
  Link,
  Smile,
  Feather,
} from "lucide-react";
import Markdown from "react-markdown";
type Thread = { draft: string; liked: boolean; replies: string[] };
const threads = new Map<string, Thread>();
export default function Discussion({ path }: { path: string }) {
  const [thread, set] = useState(
    threads.get(path) || { draft: "", liked: false, replies: [] },
  );
  const [expanded, expand] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  function update(patch: Partial<Thread>) {
    const next = { ...thread, ...patch };
    threads.set(path, next);
    set(next);
  }
  function insert(left: string, right = "") {
    const t = field.current!;
    const { selectionStart: a, selectionEnd: b } = t;
    t.setRangeText(left + t.value.slice(a, b) + right, a, b, "end");
    update({ draft: t.value });
    t.focus();
  }
  return (
    <div className="discussion">
      <div className="cheer">
        <button
          aria-pressed={thread.liked}
          title={thread.liked ? "取消点赞" : "点赞"}
          onClick={() => update({ liked: !thread.liked })}
        >
          <ThumbsUp />
        </button>
        {thread.liked ? "已点赞" : "若有收获，就点个赞吧"}
      </div>
      <div className="meta">
        <Users />我<Clock3 />
        2025-10-09 23:16
        <BookOpen />0<MessageSquareMore />
        {thread.replies.length}
      </div>
      {thread.replies.map((msg, i) => (
        <div className="comment" key={i}>
          <Markdown skipHtml disallowedElements={["img", "a"]} unwrapDisallowed>
            {msg}
          </Markdown>
        </div>
      ))}
      <div className={"reply" + (expanded ? " expanded" : "")}>
        <Feather />
        <div className="composer">
          <button
            title={expanded ? "缩小" : "展开"}
            onClick={() => expand(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
          <textarea
            aria-label="回复"
            value={thread.draft}
            onChange={(e) => update({ draft: e.target.value })}
          />
          <div className="format">
            {(
              [
                [PlusCircle, "引用", "> "],
                [null, "正文", "\n"],
                [Bold, "加粗", "**", "**"],
                [ListOrdered, "有序列表", "\n1. "],
                [List, "列表", "\n- "],
                [Link, "链接", "[", "](https://)"],
                [Smile, "表情", ":)"],
              ] as const
            ).map(([Icon, name, l, r]) => (
              <button key={name} title={name} onClick={() => insert(l, r)}>
                {Icon ? <Icon /> : name}
              </button>
            ))}
          </div>
        </div>
        <button
          className="primary"
          disabled={!thread.draft.trim()}
          onClick={() => {
            update({ replies: [...thread.replies, thread.draft], draft: "" });
            expand(false);
          }}
        >
          回复
        </button>
      </div>
    </div>
  );
}
