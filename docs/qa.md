# QA 记录

日期：2026-12-16  
环境：Windows，Node 24.16.0，Astro 7.5.2，Tailwind CSS 4.3.5，`astro preview` + 本机 Chrome（headless）。

## Lighthouse

移动端为 Lighthouse 默认移动配置，桌面端用 `--preset=desktop`。四项顺序为 Performance / Accessibility / Best Practices / SEO。

| 页面 | 模式 | P | A | BP | SEO | LCP | CLS | 传输 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 首页 | 移动端 | 100 | 100 | 100 | 100 | 0.8s | 0 | 233 KB |
| 首页 | 桌面端 | 100 | 100 | 100 | 100 | 0.2s | 0 | 233 KB |
| 文章页 | 移动端 | 100 | 100 | 100 | 100 | 0.8s | 0 | 174 KB |
| 关于页 | 移动端 | 100 | 100 | 100 | 100 | 1.7s | 0 | 228 KB |
| 作品页 | 移动端 | 100 | 100 | 100 | 100 | 0.9s | 0 | 175 KB |
| 文章列表 | 移动端 | 100 | 100 | 100 | 100 | 0.8s | 0 | 173 KB |

这一轮视觉强化后的复测日期是 2026-12-16，六次审计仍是四项 100；动画/光晕/胶带/深蓝联系卡都没有让 LCP 或 CLS 变差。

文章页第一次审计是 Accessibility 95：Shiki 的 `github-dark` 主题里代码注释 `#6A737D` 落在 `#24292E` 上，对比度只有 3.04。没有手动改单条颜色，改为 `github-dark-high-contrast`（注释 `#BDC4CC` / 背景 `#0A0C10`），复测 100。

## 构建与静态检查

- `npm run build`：16 个页面，静态输出到 `dist/`。
- `npm run check`：34 个文件，0 error / 0 warning / 0 hint。
- `node scripts/check-build.mjs`：16 个页面、160 条内部链接、14 张图片，全部通过；没有坏链、缺失锚点、空 alt 或缺失核心 meta。
- RSS 的 3 条 entry、sitemap 的 15 个 URL（不含 404）和 `robots.txt` 都核对过；中文分类/标签 URL 正常编码为 `%E5...`，预览服务器能返回 200。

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

## 内容集合验证

临时加过一篇 MDX 文章（`verify-mdx.mdx`，日期 2026-12-15），构建后确认：

- 首页「最新文章」自动出现（3 条）且成为最新文章卡片；
- `/blog/`、`/blog/category/分类一/`、`/blog/tag/标签一/` 自动出现；
- 生成 `/blog/verify-mdx/`，MDX 里的 JSX 正常渲染；
- sitemap 包含该 URL。

验证完已删除该文件并重新构建，目前仍是 2 个项目、3 篇文章。

## 优化记录

- 图片：全部走 `astro:assets`，WebP，带 `srcset`/`sizes`；首屏图 `priority` + eager，其余 lazy。
- 字体：完整 Fontsource 方案首屏传输 1,237 KB、LCP 5.1s、Lighthouse Performance 81。改为 `scripts/subset-fonts.mjs` 按用字生成子集后，CSS 276 KB → 40 KB，字体三件套共约 200 KB，首屏 233 KB，LCP 0.8s；Noto Sans SC 子集预加载。`prefers-reduced-motion`、字体 fallback、主题初始化和深色对比度都单独看过。
- JS：只有 ThemeToggle（所有页面）和 StickyNote（首页）两个 Preact islands，加一段避免主题闪白的内联初始化脚本；没有分析、评论、搜索等第三方脚本。

## 还没做

- **没有实际部署**：没有 Vercel / Netlify / Cloudflare 账号和域名，`SITE_URL` 还是 `https://example.com`。README 里写好了三家的配置方法。
- 照片、2 个项目、3 篇文章、经历、工具、分类/标签名、便签后两条仍是占位或示例内容，等待真实材料替换。
- 目前所有页面共用一张 OG 图；没有按文章/项目各生成一张。
- 没有搜索、评论、留言、AI 助手、番剧、后端，也没有安装额外依赖去做这些。
