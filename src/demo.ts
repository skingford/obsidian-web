import { checkTransfer, changeHeading } from "./documents.ts";
import { catalogPath } from "./libraries.ts";
import type { StorageAPI } from "./types";
const thumbnail = "/demo/learner.png";
const seed = {
  "收藏/科学上网.md": "# 科学上网\n\n网络工具与阅读记录",
  "收藏/AI工具.md": "# AI工具\n\n[[chatGPT]]",
  "收藏/英语.md": `# 英语

[Qwerty Learner 官网 — 为键盘工作者设计的英语学习软件](https://qwerty.kaiyi.cool/ "专为键盘工作者设计的英语学习软件，结合打字练习与单词记忆，支持音标发音、默写模式、多样词库，高效提升英语水平和打字技能。")

https://github.com/luzhenhua/NCE-Flow

https://github.com/iChochy/NCE`,
  "收藏/chatGPT.md": "# chatGPT\n\n[[AI工具]]",
  "收藏/排名网站.md": "# 排名网站\n\nhttps://www.similarweb.com/",
  "收藏/设计网站.md": "# 设计网站\n\nhttps://www.figma.com/",
  "收藏/画室/灵感.md": "# 灵感\n\n[[设计网站]]",
  "收藏/个人资料/阅读清单.md": "# 阅读清单\n\n[[英语]]",
  "收藏/副业/订单.md": "# 订单\n\n| 日期 | 项目 |\n| --- | --- |",
  "wiki/笔记方法/个人知识库迁移计划.md": `# 个人知识库迁移计划

从语雀搬到 Obsidian，我想先试着把最常用的一本笔记带过去。选一篇有图片、一篇有表格，再选一篇被很多地方引用的文章。

> 迁移的第一条原则是保留原件。确认新库可以独立使用，再收起旧入口。

## 整理现有目录

先按知识库导出 Markdown，保留原来的文件夹层级。目录太深的地方，留到第二轮整理。

| 原有内容 | 迁移位置 | 检查重点 |
| --- | --- | --- |
| 工作笔记 | wiki | 目录与双链 |
| 外部文章 | 收藏 | 来源与日期 |
| 截图和插画 | raw/assets | 离线可读 |

## 验证文档

断开网络，抽查一遍图片和附件。再试着从首页一路点进最深的子目录，检查引用有没有断开。

- [x] 备份原始导出包
- [ ] 检查同名文件
- [ ] 对比表格与代码块

## 后续维护

每周留出半小时回顾新增笔记，补上遗漏的引用。详见 [每周回顾](每周回顾.md)。`,
  "wiki/笔记方法/每周回顾.md":
    "# 每周回顾\n\n## 整理收件箱\n\n把还在反复阅读的内容提炼成一篇笔记。\n\n## 本周项目\n\n[[个人知识库迁移计划]]",
  "wiki/笔记方法/双链与索引.md":
    "# 双链与索引\n\n从 [[每周回顾]] 开始，记录每周最想继续探索的一个问题。",
  "wiki/产品设计/访谈提纲.md": "# 访谈提纲\n\n上一次找不到笔记是什么时候？",
  "wiki/编程开发/Git 备忘录.md": "# Git 备忘录\n\n用 git status 查看工作区。",
  "wiki/AI 工作流/写作流程.md": "# 写作流程\n\n先列出问题，再收集证据。",
  "wiki/阅读摘录/读书清单.md": "# 读书清单\n\n- 如何阅读一本书",
};
const key = "moye-demo-v1";
const initial = Object.fromEntries(
  Object.entries(seed).map(([path, text]) => [path, { text, sha: "original" }]),
);
const read = (): Record<
  string,
  {
    text?: string;
    sha: string;
    image?: string | null;
    history?: { sha: string; date: string; text: string }[];
    date?: string;
  }
> => ({
  ...initial,
  ...JSON.parse(localStorage.getItem(key) || "{}"),
});
function versions(file: ReturnType<typeof read>[string]) {
  if (file?.text == null) return [];
  return [
    {
      text: file.text,
      sha: file.sha,
      date:
        file.date ||
        new Date(
          Date.UTC(2025, 9, 11, 7, 33) -
            Math.max(0, Object.values(seed).indexOf(file.text)) * 86400000,
        ).toISOString(),
    },
    ...(file.history ?? []),
  ].slice(0, 15);
}
export default {
  versions: async (p) =>
    versions(read()[p]).map(({ date, sha }) => ({ date, sha })),
  previous: async (p, sha) => {
    const item = versions(read()[p]).find((v) => v.sha === sha);
    if (!item) throw Error("版本不可用");
    return item;
  },
  transfer: async (data) => {
    const files = read();
    checkTransfer(
      data,
      new Map(
        Object.entries(files)
          .filter(([, v]) => v.sha !== "removed")
          .map(([k, v]) => [k, v.sha]),
      ),
      catalogPath,
    );
    const { from, to } = data,
      sha = crypto.randomUUID();
    files[to] = {
      text: changeHeading(files[from].text!, from, to),
      sha: crypto.randomUUID(),
      history: versions(files[from]),
      date: new Date().toISOString(),
    };
    files[catalogPath] = { text: data.catalog, sha };
    delete files[from];
    files[from] = { sha: "removed" };
    localStorage.setItem(key, JSON.stringify(files));
    return { sha };
  },
  thumbnail,
  tree: async () =>
    Object.entries(read())
      .filter(([, v]) => v.sha !== "removed")
      .map(([path]) => path),
  get: async (p) => {
    const { text, sha } = read()[p];
    if (text == null) throw Error("文档不存在");
    return { text, sha };
  },
  img: (p) => read()[p]?.image ?? undefined,
  search: async (q) =>
    Object.entries(read())
      .filter(([, v]) => v.text?.toLowerCase().includes(q.toLowerCase()))
      .map(([p]) => p),
  put: async ({ path, text, sha, image }) => {
    const files = read();
    const current = files[path] as { sha: string } | undefined;
    if ((current?.sha === "removed" ? undefined : current?.sha) !== sha)
      throw Error("版本有冲突，请先下载草稿");
    files[path] = {
      history: path === catalogPath ? [] : versions(files[path]),
      date: new Date().toISOString(),
      text,
      image: image
        ? "data:image/" + path.split(".").pop() + ";base64," + image
        : undefined,
      sha: crypto.randomUUID(),
    };
    localStorage.setItem(key, JSON.stringify(files));
    return files[path];
  },
} satisfies StorageAPI;
