# obsidian-web

墨页是单人使用的 Markdown 工作台。Cloudflare Workers 同时保护前端和 API，通过专属 GitHub App 读取私有库。文档与代码分仓，构建无需拉取笔记。Cloudflare 与 GitHub 均可处理明文。

## 开发

建议使用 Node.js 24 和新版 npm。

```sh
npm ci
npm run dev
npm test
npm run check
```

开发服务器仅监听本机。示例笔记保存在浏览器 localStorage，勿放入私人内容。生产构建只使用 Worker API。星标与最近访问仅存于页面内存。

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
- 变更停顿 3.5 秒或按 Cmd/Ctrl+S 后保存。关闭前确认保存成功。切换设备前确保 Obsidian Git 已推送。网页远端更新需点击目录底部刷新。
- 简单笔记使用 Tiptap。表格、嵌入、双链等优先用 Markdown 源码，图片请在源码模式上传或粘贴。双链按路径或唯一文件名解析。不处理块引用定位、自动重命名或插件语法。
- 标题本地匹配，正文使用 GitHub Code Search，受默认分支、索引时延、限额与前 100 条结果限制。未建立 D1 副本。仓库过大导致递归目录被截断时会提示错误。
- 日志和分析工具不得记录笔记内容或授权头。Worker 默认关闭可观测性。生产访问需联网，Cloudflare Access 会话失效后需重新登录。
