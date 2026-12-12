import React, { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import {
  Bold,
  Italic,
  Heading2,
  List,
  Quote,
  CodeXml,
  Undo2,
} from "lucide-react";
export default function Rich({ body, change, source }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Markdown,
    ],
    content: body,
    contentType: "markdown",
    onUpdate: ({ editor }) =>
      change(editor.getMarkdown() + (body.endsWith("\n") ? "\n" : "")),
    editorProps: {
      handlePaste: (_, e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          source();
          return true;
        }
        return false;
      },
    },
  });
  useEffect(() => {
    if (editor && editor.getMarkdown().trim() !== body.trim()) source();
  }, [editor]);
  if (!editor) return null;
  return (
    <>
      <div className="tools">
        {[
          [Bold, "加粗", "toggleBold"],
          [Italic, "斜体", "toggleItalic"],
          [Heading2, "二级标题", "toggleHeading", { level: 2 }],
          [List, "列表", "toggleBulletList"],
          [Quote, "引用", "toggleBlockquote"],
          [Undo2, "撤销", "undo"],
        ].map(([Icon, label, cmd, args]) => (
          <button
            title={label}
            key={label}
            onClick={() => editor.chain().focus()[cmd](args).run()}
          >
            <Icon />
          </button>
        ))}
        <button title="Markdown 源码" onClick={source}>
          <CodeXml />
        </button>
      </div>
      <EditorContent editor={editor} />
    </>
  );
}
