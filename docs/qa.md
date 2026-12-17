# QA 记录

日期：2026-12-17  
环境：Windows，Node 24.16.0，Astro 7.5.2，Tailwind CSS 4.3.5；`npm run build && npm start`（Astro Node adapter，公开页面预渲染 + 后台 SSR）+ 本机 Chrome / Edge（headless）。

## Lighthouse

移动端为 Lighthouse 默认移动配置，桌面端用 `--preset=desktop`。四项顺序为 Performance / Accessibility / Best Practices / SEO。

| 页面 | 模式 | P | A | BP | SEO | LCP | CLS | 传输 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 首页 | 移动端 | 100 | 100 | 100 | 100 | 1.1s | 0 | 297 KB |
| 首页 | 桌面端 | 100 | 100 | 100 | 100 | 0.3s | 0 | 297 KB |
| 文章页 | 移动端 | 100 | 100 | 100 | 100 | 0.9s | 0 | 265 KB |
| 关于页 | 移动端 | 100 | 100 | 100 | 100 | 1.9s | 0 | 285 KB |
| 作品页 | 移动端 | 100 | 100 | 100 | 100 | 1.0s | 0 | 269 KB |
| 文章列表 | 移动端 | 100 | 100 | 100 | 100 | 0.9s | 0 | 265 KB |

这是 2026-12-17 改用 Astro Node 服务端、加入本地后台后的复测；公开页面仍然全部预渲染，六次审计仍是四项 100。传输比之前大是因为字体子集要覆盖后台界面新增的汉字：Noto Sans SC 子集从约 115 KB 涨到约 156 KB，页面传输从约 233 KB 涨到约 297 KB，性能分和 LCP/CLS 没有回退。

2026-12-16 的视觉强化复测同样六次四项 100。文章页第一次审计是 Accessibility 95：Shiki 的 `github-dark` 主题里代码注释 `#6A737D` 落在 `#24292E` 上，对比度只有 3.04。没有手动改单条颜色，改为 `github-dark-high-contrast`（注释 `#BDC4CC` / 背景 `#0A0C10`），复测 100。

## 构建与静态检查

- `npm run build`：公开页面 15 个 HTML 预渲染到 `dist/client/`；后台 `/admin/`、API 和 404 走 `dist/server/` 的 Astro Node 服务。构建命令不再有旧的 `scripts/serve.mjs` 静态服务器。
- `npm run check`：57 个文件，0 error / 0 warning / 0 hint。
- `node scripts/check-build.mjs`（只检查 `dist/client/` 的公开 HTML）：15 个页面、153 条内部链接、14 张图片，全部通过；没有坏链、缺失锚点、空 alt 或缺失核心 meta。
- RSS 的 3 条 entry、sitemap 的 15 个 URL（不含 404、不含后台）和 `robots.txt` 都核对过；中文分类/标签 URL 正常编码为 `%E5...`，Node 服务能返回 200。
- `robots.txt` 包含 `Disallow: /admin/` 和 `Disallow: /api/admin/`；`/admin/` 响应带 `X-Robots-Tag: noindex, nofollow` 和 `Cache-Control: no-store`；未登录请求 `/api/admin/articles/` 返回 401。sitemap 中没有 `/admin`。

## 交互检查

`node scripts/check-interactions.mjs`，15/15 通过：

1. 没存主题 + 系统偏好深色 → 启动为深色。
2. 点主题按钮 → 切到浅色。
3. `localStorage` 写入 `light`。
4. 浅色下月亮图标可见。
5. 刷新后仍保持浅色（即使系统偏好深色）。
6. 主题按钮实际尺寸 44×44。
7. 导航链接上下各 6px 处仍命中链接本身（透明 `::before` 点击区生效）。
8. 页脚「回到顶部」指向 `#top`，且页面上存在该锚点。
9. `.desk-item` 的 `transition-property` 包含 `transform`。
10. 滚动到页面底部后 `.scroll-progress` 的 `transform` 从 `matrix(0, 0, 0, 1, 0, 0)` 变成 `matrix(1, 0, 0, 1, 0, 0)`（CSS 滚动时间线生效）。
11. 便签点击轮换：`站点施工中，…` → `项目、文章、照片…`。
12. `prefers-reduced-motion: reduce` 下 `.desk-item` 的 `animation-name` 为 `none`。
13–15. `/work/`、`/blog/`、`/about/` 都返回 200。

另外用无头浏览器看过浅色/深色 × 桌面/手机的整页截图；没有横向溢出（`scrollWidth === clientWidth`），图片全部 `complete`，字体状态为 `loaded`。深色截图在切换主题后会等 400ms 让颜色过渡结束再截，避免把过渡中的导航文字误判成低对比。

## 响应式与 UI/UX 检查

本轮按 UI/UX 检查清单补了 375 / 768 / 1024 / 1440 的首页整页截图，均无横向滚动；截图在 `docs/screenshots/home-375.png`、`home-768.png`、`home-1024.png`、`home-light-full.png`。

检查时发现并修了一个 1024 宽下的真实问题：文章卡片会盖住项目卡片的摘要，且卡片标题在中间宽度换行时只剩一个 `]` 落到第二行。修复方式是文章卡片右移到 45% / 宽度 53%，项目标题和摘要限制在内容区左侧 58%，并在 ≤960px 时取消这个限制；同时给卡片标题加 `text-wrap: balance`。1440 和 1024 都重新截图确认项目摘要完整可见。

UI/UX 改动还包括：主题按钮 44×44、导航/品牌/文字链接扩大透明点击区、目录展开项与链接加高、`touch-action: manipulation`、卡片/拍立得悬停阴影与 0.24s 过渡、列表卡片和便签的按下反馈、标题负字距、摘要 `text-wrap: pretty`、长标题 `overflow-wrap: anywhere`、小标签提到 12px、页脚版权与回到顶部、GitHub `rel="me"`、主题图标 1.5 描边。没有新增搜索/评论/第三方依赖。

## 视觉强化检查

视觉强化后再次跑了 375 / 768 / 1024 / 1440 的整页截图：没有横向滚动；光晕改成完全落在容器内后，容器边缘不再出现被裁切的硬边。新截图在 `docs/screenshots/home-375.png`、`home-768.png`、`home-1024.png`、`home-light-full.png`。

这轮新增的视觉和动态：

- 方格纸 160px 定位点 + 首屏/内页的黄色台灯光晕与蓝色角落光晕；项目卡片、文章卡片、内页纸张顶部的和纸胶带；悬停时胶带轻微翘起。
- 标题分行升起、正文/链接/底部信息条淡入、荧光笔从左到右画出；便签 8s 轻摆（悬停/聚焦暂停）、切换文案上滑淡入；主题图标悬停旋转/按下缩放。
- 首屏卡片悬停阴影加深、项目图片放大；最新文章行右侧箭头滑入；文字链接箭头变蓝右移；首页和关于页的深蓝联系卡与黄色硬阴影。
- 顶部 `scroll-progress` 纯 CSS 滚动时间线，无 JS；不支持的环境不显示；`prefers-reduced-motion` 下隐藏。
- 这些动效只用了 `transform` / `opacity` / `clip-path` 和少量 CSS 过渡；没有新增 Preact island、框架或第三方脚本，仍只有 ThemeToggle 与 StickyNote 两个交互岛。Lighthouse 复测见上表，性能与 CLS 没有回退。

## 后台（本地文件模式）验证

- **登录与会话**：`/api/admin/session/` 未登录返回 `authenticated:false`；错误密码返回 401；正确账号写入 HttpOnly `admin_session` cookie 后会话为已登录；带 `Origin: https://evil.example` 的登录请求返回 403。除登录、会话检查和退出外，后台 API 未登录一律 401。`.env` 中的密码只存在本地，不进仓库。
- **文章 CRUD**：通过 API 新建 `admin-api-test`，检查写入的 `.md` frontmatter 和正文；更新标题/摘要/标签/日期/正文后读取并核对；删除后文件消失。另在 `npm run dev` 下新建公开文章，前台 `/blog/<slug>/` 约 2 秒内变成 200，删除后变回 404；确认本地文件模式能驱动内容集合热更新。
- **作品与图片**：生成 600×375 测试 WebP 上传，返回 `./_images/...webp` 且媒体接口返回 `image/webp`；用它创建作品，检查 frontmatter 的 `cover`、`coverAlt`、`gallery` 等字段；删除作品并清理测试图。上传、保存、读取路径都走同一份 `src/content/<kind>/_images/` 相对路径规则。
- **个人资料**：通过 API 修改 `aboutLead` 后读回，再恢复原文件；上传 800×600 JPEG 作为个人照片，确认服务端输出 900×900 WebP，再恢复原图。页面公开信息读取新 `site.json` 正常。
- **构建后浏览器 E2E**（`node scripts/admin-qa.mjs`，Edge headless + 全新 profile）：`/admin/` 登录页 → 用表单登录 → 看到文章列表 → 打开占位文章编辑器 → 新建 `admin-ui-test` 并确认它出现在列表 → 通过界面删除并确认文件消失 → 切到作品、个人资料 → 点击保存并看到“个人资料已保存”。截图已整理为 `docs/screenshots/admin-login.png`、`admin-articles.png`、`admin-article-editor.png`、`admin-works.png`、`admin-profile.png`、`admin-profile-mobile.png`，覆盖 1440 宽和 390 宽视图。
- **开发模式说明**：`npm run dev` 下 Astro 会在保存后热重载，后台页面可能自动刷新一次（登录态和 hash 分栏会保留）；`npm run build && npm start` 没有这个行为。构建后的本地后台修改不会自动重建预渲染公开页，需要重新构建。
- **已知边界**：真实 Altare 部署、多人编辑和未保存图片的清理还没做；MDX 仍要手写。GitHub 模式见下一节。图片上传后若没有保存内容，可能留下孤立图片文件，目前没有清理器。

## 后台（GitHub 存储模式）验证

- 测试方式：`scripts/mock-github-server.mjs` 在 `127.0.0.1:4399` 提供内存版 Contents / Git Blobs API；另起构建后的 Astro 服务在 `127.0.0.1:4323`，设置 `ADMIN_STORE=github`、`GITHUB_TOKEN=mock-token`、`GITHUB_REPO=mock/repo`、`GITHUB_BRANCH=main`、`GITHUB_API_URL=http://127.0.0.1:4399`，运行 `scripts/test-github-mode.mjs`。**51 项全部通过**，连续跑了两轮。
- **登录/权限**：会话显示 `store: github`；未登录列表 401；登录写 HttpOnly cookie；跨 Origin 写操作 403；退出返回过期 cookie，之后 API 重新要求登录。
- **文章/作品**：创建、读取、更新、重复 slug 拒绝（409）、空标题校验（400）、缺失封面图拒绝（422）、删除、列表排序均通过；写入只到 mock 仓库，commit message 为 `content: 新建/更新/删除文章 ...` 和对应作品文案。frontmatter 字段、日期、空行、正文、封面和 gallery 都逐项核对。
- **图片/个人资料**：JPEG 上传后转成 WebP，媒体接口能读回；个人照片输出 900×900 WebP；个人资料保存产生 `content: 更新个人资料` commit，修改后读回再恢复。
- **不污染本地文件**：跑完整个 GitHub 模式流程后，本地 `src/content/blog`、`src/content/work`、`src/data/site.json`、`src/assets/profile-photo.webp` 的列表和内容均未改变。
- **实现细节**：GitHub 模式按 slug 的 SHA 做更新/删除冲突保护；文件读取有 5 分钟短缓存，后台「刷新」和 `?refresh=1` 会强制清缓存；图片多轮压缩，尽量压在约 900 KB 内；Contents API 不返回大文件内容时走 Git Blobs API。真实 GitHub token、真实 Altare 部署尚未验证，mock 不等于公网验收。

## 内容集合验证

临时加过一篇 MDX 文章（`verify-mdx.mdx`，日期 2026-12-15），构建后确认：

- 首页「最新文章」自动出现（3 条）且成为最新文章卡片；
- `/blog/`、`/blog/category/分类一/`、`/blog/tag/标签一/` 自动出现；
- 生成 `/blog/verify-mdx/`，MDX 里的 JSX 正常渲染；
- sitemap 包含该 URL。

验证完已删除该文件并重新构建，目前仍是 2 个项目、3 篇文章。

## 优化记录

- 图片：全部走 `astro:assets`，WebP，带 `srcset`/`sizes`；首屏图 `priority` + eager，其余 lazy。
- 字体：完整 Fontsource 方案首屏传输 1,237 KB、LCP 5.1s、Lighthouse Performance 81。改为 `scripts/subset-fonts.mjs` 按用字生成子集后，CSS 276 KB → 40 KB；加入后台界面用字后，字体三件套共约 209 KB（Noto 156 KB / 马善政 20 KB / JetBrains Mono 33 KB），首页 297 KB，LCP 1.1s；Noto Sans SC 子集预加载。`prefers-reduced-motion`、字体 fallback、主题初始化和深色对比度都单独看过。
- JS：公开页面只有 ThemeToggle（所有页面）和 StickyNote（首页）两个 Preact islands，加一段避免主题闪白的内联初始化脚本；没有分析、评论、搜索等第三方脚本。后台 `/admin/` 的 Preact、`marked`、`DOMPurify` 只打进后台路由，不进入公开页面。

## 还没做

- **没有实际部署**：`SITE_URL` 还是 `https://example.com`。本地文件模式和 GitHub 存储模式的代码都已可用，后者已用 mock GitHub API 回归；真实 GitHub token、Altare 应用和公网地址还没有，README 写好了部署配置。依赖 `@astrojs/node` 后，之前给 Vercel / Netlify / Cloudflare Pages 写的纯静态部署说明不再适用。
- 照片、2 个项目、3 篇文章、经历、工具、分类/标签名、便签后两条仍是占位或示例内容，等待真实材料替换。
- 目前所有页面共用一张 OG 图；没有按文章/项目各生成一张。
- 没有搜索、评论、留言、AI 助手、番剧；后台只支持文章/作品/个人资料，不含导航、每页 SEO、多人权限和评论管理。
- 真实公网部署验收、多人编辑冲突界面、未保存图片清理器还没做。
