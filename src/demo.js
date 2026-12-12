const seed = {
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
  "收藏/工具.md": "# 工具\n\n- Obsidian",
};
const key = "moye-demo-v1";
const read = () =>
  JSON.parse(localStorage.getItem(key) || "null") ||
  Object.fromEntries(
    Object.entries(seed).map(([path, text]) => [
      path,
      { text, sha: "original" },
    ]),
  );
export default {
  tree: async () => Object.keys(read()),
  get: async (p) => read()[p],
  img: (p) => read()[p]?.image,
  search: async (q) =>
    Object.entries(read())
      .filter(([, v]) => v.text?.toLowerCase().includes(q.toLowerCase()))
      .map(([p]) => p),
  put: async ({ path, text, sha, image }) => {
    const files = read();
    if (files[path]?.sha !== sha) throw Error("版本有冲突，请先下载草稿");
    files[path] = {
      text,
      image: image
        ? "data:image/" + path.split(".").pop() + ";base64," + image
        : null,
      sha: crypto.randomUUID(),
    };
    localStorage.setItem(key, JSON.stringify(files));
    return files[path];
  },
};
