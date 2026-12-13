# obsidian-web

墨页是单人使用的 Markdown 工作台。Cloudflare Workers 同时保护前端和 API，通过专属 GitHub App 读取私有库。文档与代码分仓，构建无需拉取笔记。Cloudflare 与 GitHub 均可处理明文。

## 产品准则

**界面像语雀，编辑体验像 Typora，数据格式完全兼容 Obsidian。**

- **界面**采用白底、左侧目录和精简工具栏。点击「编辑」时保留目录的展开或收起状态。常用操作直接可见，无需多层插入菜单。
- **编辑**默认即时排版，支持直接在表格单元格里输入、按 Tab 切换、按 Enter 换行到下一格，以及随时查看 Markdown 源码。切换显示方式时保留原文和撤销记录。
- **数据**以 Obsidian 可以直接读取的 UTF-8 Markdown 和独立附件为准。保留 YAML 属性、双链、嵌入、任务和代码围栏。编辑器无法呈现的语法保留在源码中。完整兼容是存储目标，插件专有语法的显示效果以 Obsidian 为准。

行首输入 `#` 到 `######` 后按空格即可写标题。输入 `**粗体**` 时，闭合的星号会收起。在独立一行输入三个反引号，可接语言名，按 Enter 后光标进入代码块。

验收时用带 YAML、双链、图片和表格的笔记做往返测试。仅打开、预览或切换源码时，文件应保持不变。修改一个单元格后，在 Obsidian 中确认内容和引用，检查 Git 差异仅涉及编辑的表格。表格允许调整对齐空格，不写入私有布局数据。

### 表格操作

点击工具栏的表格图标会插入三列两行。Tab 移到下一格，Shift+Tab 返回上一格，Enter 移到下一行，Shift+Enter 在单元格内换行。可从表格边缘增删或拖动行列。切换到源码可直接检查 Markdown，表格里的双链别名用转义竖线分隔，例如 `[[项目\|别名]]`。

## 知识库管理

打开首页可创建知识库，或从卡片右上角的菜单修改名称、简介和常用状态。文档页点击「个人知识库」返回首页。

- `wiki/` 的每个一级子目录对应一个知识库。直接放在 `wiki/` 的笔记归入「知识库首页」，`收藏/` 整体对应一个知识库。
- 新建空库时先写清单，第一篇笔记保存后 Git 才会出现 `wiki/创建时的名称/`。编辑显示名称保留目录路径，原有链接不变。
- 删除会把知识库移入墨页回收站。原文件仍可在 Obsidian 和 GitHub 查看，在回收站恢复即可重新显示。这个操作不会撤销文件访问权限。
- 正式环境将元数据保存在笔记仓库的 `.moye/libraries.json`，通过 GitHub 文件版本号防止意外覆盖。本地开发使用浏览器示例库。修改清单发生冲突时先刷新首页。

## 文档工作流

进入知识库后，首页列出全部文档、未列入目录和回收站。目录旁的加号提供新建文档、从模板新建、批量导入、新建分组和添加链接。新建文档直接进入 Markdown 编辑，按 Cmd/Ctrl+S 保存，点击预览返回阅读。分组按目录映射，空分组保存在清单里。

- 在目录中拖动可调整显示顺序。文档菜单提供重命名、编辑、复制链接、新标签页打开、移出目录、复制、移动、导出、历史版本、置顶和删除。
- 移出目录后仍可搜索，在本库首页的「未列入目录」找回。删除后可从本库回收站恢复，文件保留在原位置。删除分组前先移出其中的文档。
- 改名和移动会变更真实 Markdown 路径。若首行标题与原文件名相同，同步修改该标题。其他文档内的双链和相对路径需要复核。正式环境将文件和清单写入同一 Git 提交，目标重名或源文件已更新时拒绝覆盖。
- 正式环境按当前路径读取最近 20 条 GitHub 提交，改名前的历史仍在旧路径。恢复旧版会写入新版本。示例库最多保留 15 份本地快照。
- 批量导入支持 UTF-8 编码的 md、markdown、txt 文件，单篇不超过 1 MB。批量预检后逐篇提交，网络中断可能只写入部分文件。整库 ZIP 保留 Markdown 相对路径，不包含回收站文档或图片等附件。
- 分享仅复制站内链接，访问者仍需通过 Cloudflare Access。仅支持个人使用，未实现语雀的团队权限、协同编辑、专有文档格式或在线数据表。

## 开发

采用 Next.js 16 App Router 和 TypeScript 严格模式。Next.js 静态导出到 `out/`，由 Cloudflare Worker 保护页面并提供 GitHub API。开发使用 Node.js 24 和新版 npm，本地地址为 `http://127.0.0.1:5173/`。

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run check
```

开发服务器仅监听本机。示例笔记保存在浏览器 localStorage，勿放入私人内容。生产构建只使用 Worker API。星标随清单保存，最近访问仅存于页面内存。

## 部署到 Cloudflare

1. 在 Cloudflare Zero Trust 建立 Self-hosted Access 应用，覆盖目标域名的全部路径。Allow 规则只指定自己的邮箱，无 Bypass。启用邮箱验证码或自己的身份提供商，记下应用 AUD 和团队签发者地址。
2. 创建专用的私有 GitHub App，关闭 Webhook，仅授予 Contents 读写和默认 Metadata 读取权限，只安装到一个私有笔记仓库。记下 App ID 和 Installation ID，生成私钥，存到项目外。先用测试库验证。
3. 执行 `npx wrangler login` 和 `npm run deploy`。默认禁止 workers.dev 和预览 URL。未配置身份校验时请求被拒绝。若账号已有同名 Worker，先在配置文件中换名。
4. 在 Worker 的 Settings → Variables and Secrets 添加下表配置。密钥使用 Secret。重新部署并将已受 Access 保护的自定义域名绑定至 Worker。后续使用仪表板管理绑定时，每次发布均需复核域名与 Access 策略。

| 名称 | 值 |
| --- | --- |
| ACCESS_ISSUER | https://team-name.cloudflareaccess.com，末尾不加斜杠 |
| ACCESS_AUD | Access 应用的 Audience Tag |
| OWNER_EMAIL | 唯一允许的登录邮箱 |
| GH_REPO | owner/private-vault |
| GH_BRANCH | 默认 main，可省略 |
| GH_APP_ID | GitHub App ID 字符串 |
| GH_INSTALLATION_ID | 安装 ID 字符串 |
| GH_PRIVATE_KEY | PKCS#8 PEM 私钥，保留换行 |

macOS 可将 GitHub 下载的密钥转换后直接写入 Worker Secret，避免私钥出现在终端或项目目录。

```sh
openssl pkcs8 -topk8 -nocrypt -in ~/Downloads/app.pem | npx wrangler secret put GH_PRIVATE_KEY
```

## 验收和边界

- 用无痕窗口分别访问首页、/api/tree 和图片，均须被拦截。本人登录后检查目录、新建、上传、保存和重新加载。两个标签页打开同一文档，先后保存，后者应提示冲突。下载草稿并手工合并。
- 仅编辑 wiki/ 和 收藏/ 的 Markdown 文档，最大 1 MB。图片按 UUID 新增到 raw/assets/，最大 5 MB。上传与文档保存是两次提交。仅加载库内图片。隐藏文件和其他目录不在管理范围内。GitHub App 的权限本身覆盖整个授权仓库。
- 变更停顿 3.5 秒或按 Cmd/Ctrl+S 后保存。关闭前确认保存成功。切换设备前确保 Obsidian Git 已推送。网页远端更新需点击知识库菜单中的刷新。
- CodeMirror 直接编辑 Markdown。点击工具栏的代码图标切换即时预览和源码。表格与嵌入保留原始标记，支持上传或粘贴图片。双链按路径或唯一文件名解析。不处理块引用定位、自动重命名或插件语法。
- 标题本地匹配，正文使用 GitHub Code Search，受默认分支、索引时延、限额与前 100 条结果限制。未建立 D1 副本。仓库过大导致递归目录被截断时会提示错误。
- 日志和分析工具不得记录笔记内容或授权头。Worker 默认关闭可观测性。生产访问需联网，Cloudflare Access 会话失效后需重新登录。
