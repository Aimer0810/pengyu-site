# 彭雨的个人网站

用 Astro 7 + Tailwind CSS 4 从零搭的个人站，设计方向是「工作台」：方格纸上摆着项目卡片、文章卡片、拍立得和手写便签。

没有套用现成博客主题，也没有做留言、AI 助手、番剧、后端这些功能。作品和文章用 Markdown / MDX 管理，首页和列表从内容集合自动读取。

![首页浅色](docs/screenshots/home-light.png)

![首页深色](docs/screenshots/home-dark.png)

更多截图在 [`docs/screenshots/`](docs/screenshots/)：移动端、深色移动端、作品页、文章列表、文章页、关于页、404，以及 375 / 768 / 1024 宽度的响应式检查截图。

## 当前状态

- 已完成：首页、`/work`、`/work/[slug]`、`/blog`、`/blog/[slug]`、分类/标签/归档、`/about`、404、RSS、sitemap、robots、默认 OG 图、暗色模式、移动端适配、字体子集化。
- 已用真实信息：名字「彭雨」、职业「毕业生」、一句话简介「一个程序员」、城市「岳阳」、邮箱 `1318343031@qq.com`、GitHub `Aimer0810`。
- 仍为 `[占位]`：照片、2 个项目、3 篇文章、经历、工具；分类/标签/便签里的示例文案也需要替换。具体位置见下方「占位与替换」。
- Lighthouse 本地实测（Chrome，2026-12-16）：首页移动端 100 / 100 / 100 / 100，首页桌面端 100 / 100 / 100 / 100；文章页、关于页、作品页、文章列表的移动端同样都是四项 100。文章页最初因代码注释对比度只有 95，换用高对比代码主题后恢复 100。完整记录见 [`docs/qa.md`](docs/qa.md)。
- 2026-12-16 做了一轮 UI/UX 打磨：触控目标、交互过渡、标题排版、1024 宽下的卡片遮挡修复、页脚回到顶部；详见下方「UI/UX 优化记录」。Lighthouse 复测仍然全 100。
- 同日又做了一轮视觉强化：和纸胶带、台灯光晕、蓝色定位点、深蓝联系卡，以及标题升起、荧光笔绘制、便签轻摆和切换、卡片悬停放大、文章箭头滑入、CSS 滚动进度条；详见下方「视觉强化（本轮）」。没有新增运行时依赖。
- **尚未部署**：没拿到部署账号、域名，也没有配置 `SITE_URL`。静态构建已就绪，部署步骤见下方。

## 快速开始

要求 Node.js ≥ 22.23.4（仓库带 `.nvmrc`，当前为 24），包管理器用 npm。

```sh
npm install
npm run dev       # 本地开发
npm run build     # 构建到 dist/
npm run preview   # 预览构建结果
npm start         # 生产静态服务器：npm run build 之后用，读 PORT，默认 4321
npm run check     # astro check，当前 0 error / 0 warning / 0 hint
```

## 占位与替换

### 站点信息

编辑 [`src/data/site.ts`](src/data/site.ts)：

- `name` / `role` / `tagline` / `city` / `email` / `github` 已经填了真实信息。
- `photo` 目前指向 `src/assets/photo-placeholder.png`，替换成真实照片后同步改 `alt` 和文件；`caption: '这是我'` 是第 2 节规格里的手写说明。
- `stickyNotes` 是便签轮换的三句话，第一条「站点施工中，欢迎提前围观~」来自设计要求，后两条是示例文案。
- `experiences`、`tools` 仍是 `[时间占位]`、`[经历占位]`、`[工具占位]`。

### 作品

在 [`src/content/work/`](src/content/work/) 下放 `.md` 或 `.mdx`，当前有两个占位项目：

- `placeholder-project-1.md`：最新项目，会出现在首页右侧拼贴的项目卡片里。
- `placeholder-project-2.md`：第二个精选项目。

frontmatter 字段：

| 字段 | 说明 |
| --- | --- |
| `title` | 项目名 |
| `summary` | 一句话说明，卡片和详情页都会用 |
| `date` | 日期，首页/列表按它倒序排 |
| `tags` | 字符串数组，展示为 `标签一 / 标签二` |
| `cover` | 16:10 封面图，必填；相对 Markdown 文件的路径 |
| `coverAlt` | 封面 alt，建议写清楚画面内容 |
| `status` | 卡片上的状态标签，默认「最近在做」 |
| `role` / `background` / `outcome` | 详情页的「我的角色」「背景」「成果」 |
| `link` | 可选，外部项目链接 |
| `featured` | 是否进入首页「精选项目」，默认 `false` |
| `gallery` | 详情页截图数组：`{ src, alt }` |

占位图在 `src/content/work/_images/`，是生成的浅蓝「项目截图」图；拿到真实截图后替换文件并改路径/alt 即可。

### 文章

在 [`src/content/blog/`](src/content/blog/) 下放 `.md` 或 `.mdx`，当前有三个占位文章。

| 字段 | 说明 |
| --- | --- |
| `title` | 文章标题 |
| `summary` | 摘要，会出现在卡片和 meta description |
| `date` | 发布日期，列表、归档、上下篇都按它排 |
| `updated` | 可选，用于「最后更新」统计 |
| `category` | 分类，必填（默认「未分类」） |
| `tags` | 字符串数组 |
| `cover` / `coverAlt` | 可选封面图；当前占位文章没有封面 |
| `featured` | 预留字段 |
| `draft` | `true` 时不会出现在首页、列表、RSS 和详情路由 |

把 `draft` 去掉或改成 `false` 后，新文章会自动出现在首页三篇最新、`/blog`、分类/标签页、归档、RSS 和上下篇里。MDX 已经接好（`@astrojs/mdx`），正文里可以直接写组件。之前用一篇临时 MDX 验证过：首页、列表、分类、标签和 sitemap 都能出现，验证完已删除。

### 字体

中文全文用 Noto Sans SC，手写体是 Ma Shan Zheng，等宽标签是 JetBrains Mono。字体不是整包引入，而是按当前站点实际用到的字符做子集：

```sh
npm run fonts
```

脚本是 [`scripts/subset-fonts.mjs`](scripts/subset-fonts.mjs)，会从 jsDelivr 拉取 Google Fonts 源文件缓存到 `scripts/.fonts/`（已 gitignore），生成：

- `src/assets/fonts/noto-sans-sc.woff2`（约 115 KB）
- `src/assets/fonts/ma-shan-zheng.woff2`（约 52 KB）
- `src/assets/fonts/jetbrains-mono.woff2`（约 33 KB）
- `src/styles/fonts.css`

加了很多新中文内容之后，建议重新跑一次 `npm run fonts`；不跑也能显示，新字符会回退到系统中文黑体。字体授权在 `src/assets/fonts/licenses/`。

### 图片与 OG

- 照片占位：`src/assets/photo-placeholder.png`，由 [`scripts/generate-assets.py`](scripts/generate-assets.py) 生成。
- 默认 OG 图：`public/og-default.png`，1200×630，由 [`scripts/make-og.py`](scripts/make-og.py) 从首页截图裁切而来。改完首屏后重新跑截图和 `make-og.py` 即可；也可以直接换一张自己的图。
- 所有页面共用同一张 OG 图；标题、描述、canonical 是按页面生成的。

## 页面结构

| 路由 | 内容 |
| --- | --- |
| `/` | 工作台首屏 + 精选项目 + 最新文章 + 简短关于我 + 联系方式 |
| `/work/` | 作品列表 |
| `/work/[slug]/` | 作品详情：背景、我的角色、成果、截图、补充 Markdown |
| `/blog/` | 文章列表 + 分类/标签索引 |
| `/blog/[slug]/` | 文章页：目录、阅读时间、标签、上下篇 |
| `/blog/category/[category]/` | 分类文章列表 |
| `/blog/tag/[tag]/` | 标签文章列表 |
| `/blog/archive/` | 按年份归档 |
| `/about/` | 经历、工具、联系方式 |
| `/rss.xml`、`/sitemap-index.xml`、`/robots.txt`、`/404.html` | 附加项 |

## 设计说明与自定细节

- **首屏**：严格按第 2 节做——`#EEF2F6` 底 + 40px 方格线、`#14213D` 文字、`#FFD60A` 荧光笔、`#FFE66D` 便签、`#D9E2EC` 图片占位；左列约 660px，右列拼贴深 660px；四件物品的旋转角是 -3° / +2° / +4° / -4°；卡片 2px 边 + `6px 6px 0` 硬阴影；卡片内容从 `work` / `blog` 集合读取最新项。
- **首屏底部信息条**：第 2 节要求首屏有一行「技术栈 / 最后更新 / 邮箱」。它和页脚共用 [`MetaBar.astro`](src/components/MetaBar.astro)，所以长页面滚到底也有一份；首屏那份负责满足 1440×900 的规格。页脚在它下面又加了一行版权和「回到顶部」，长文章读完后不用再一路往上滚。
- **首屏之后的语言**：没有切回普通博客版式，而是用「文件夹页签 + 白色纸页 + 硬阴影」继续桌面/纸张的比喻。作品页和文章页也沿用硬边框纸面和方格底，列表/详情保持同一套视觉逻辑。
- **多看几眼**：首页项目/文章卡片和列表页的标签、分类、归档是我在规格之外补的，因为规格明确要求文章列表有标签、分类，参考站也有归档。没有加搜索、评论、留言、AI 助手、番剧和后端。
- **便签**：可点击轮换，三条文案在 `site.ts`。实现了 `aria-live`，200ms 内可感知变化；`prefers-reduced-motion` 下不播卡片落下动画。
- **暗色模式**：优先读 `localStorage`，没存过时跟随系统；首屏内联脚本在绘制前设置 `data-theme`，避免闪白。深色底是 `#0F1726` 方格，便签和拍立得保持亮色，卡片变深底浅边。主题切换和便签轮换是两个 Preact islands；其余交互（卡片落下、悬停抬起回正、链接下划线变黄）全是 CSS。除这两个交互外没有额外 JS。
- **可访问性**：跳转到主内容链接、`aria-current`、真实按钮、alt、焦点样式、语义标题、`prefers-reduced-motion`。Sticky note 最初的 `aria-label` 和提示文字对不上导致无障碍扣分，已经去掉多余 `aria-label`；提示文字对比度也调高了。
- **无障碍深色**：深色下荧光笔改成只留在字底下方的细条，避免白字压在黄底上；正文、meta、按钮、卡片边框都逐项看过。

## UI/UX 优化记录

这一轮按两个 UI/UX 检查清单过了一遍，主要改的是手感和可访问性，不改变「工作台」的视觉方向：

- **触控**：主题切换按钮改成 44×44；导航、品牌名、行内文字链接用透明的 `::before` 扩大点击区域，手机上的目录展开项和目录链接也加高了；全局给链接/按钮/`summary` 加了 `touch-action: manipulation`。
- **交互过渡**：首屏拼贴卡片原来悬停时是瞬间回正，现在有 0.24s 的 transform 过渡；卡片和拍立得的阴影会跟着抬起；列表卡片、便签加了按下反馈；悬停或键盘聚焦时显示同一套抬起态。
- **排版**：超过 20px 的卡片标题和分区标题加了负字距；卡片标题用 `text-wrap: balance`，摘要用 `text-wrap: pretty`；长标题和长英文 token 用 `overflow-wrap: anywhere`；几处 11.5px 左右的小标签提到 12px。
- **1024 宽修复**：原来 1024 宽下文章卡片会盖住项目卡片的摘要，标题也可能在中间宽度单独掉一个 `]`。现在文章卡片稍向右移、项目文字限制在卡片内容区左侧 58% 的区域内，两边各自换行：1440 下项目摘要一行完整，1024 下项目摘要两行完整、文章标题平衡折成两行。
- **找得到**：页脚增加版权与回到顶部（`#top` 锚点）；GitHub 链接加 `rel="me"`；主题图标统一成 1.5 描边。首页的导航顺序和两个 CTA 没动。
- **没加**：没有加搜索、评论、分享条、骨架屏或页面切换动画，也没有为了动效引入第三方 JS；主题切换和便签轮换仍然是仅有的两个 islands。

## 视觉强化（本轮）

上一版被说「太朴素」之后，保留了工作台的底子，但把层次、颜色和动态都加了一档：

- **首屏的光和纸**：方格纸每 160px 加一个蓝色定位点；标题和拼贴后面有黄色台灯光晕和蓝色角落光晕；项目卡片和文章卡片用和纸胶带「贴」在纸上；胶带在悬停/聚焦时会轻微翘起。
- **开场动效**：标题两行依次升起，正文、链接、底部信息条跟着淡入；「写点东西」的荧光笔从左到右画出来；四件拼贴物品保留原来的依次落下。全部是 CSS 动画。
- **一直在动的小东西**：便签以 8s 周期轻轻摆动，悬停或键盘聚焦时暂停；点「换一句」后文案会略微上滑淡入；主题按钮悬停时太阳/月亮图标旋转，按下有缩放。
- **悬停**：首屏物品抬起回正时有 0.24s 过渡，阴影加深、胶带翘起；项目卡片图片会轻微放大；首页「最新文章」每一行悬停时，右侧会滑入一个蓝色箭头；文字链接的箭头悬停时变蓝并右移。
- **滚动进度**：页面最上方有一条从黄到蓝的细进度条，用 CSS 的 `animation-timeline: scroll()` 驱动，没有 JS；不支持滚动时间线的浏览器直接不显示。`prefers-reduced-motion` 下进度条隐藏、标题/荧光笔/便签动画全部停用。
- **收尾色块**：首页「联系方式」整块换成深蓝蓝图卡片，黄色页签、黄色硬阴影；关于页的联系方式也做成同款深蓝内嵌卡片。暗色模式下同一套结构继续成立，便签和拍立得保持亮色。
- **内页**：作品/文章/关于页的 `.page-shell` 增加柔和光晕，纸张顶部加一条蓝色和纸胶带；目录、正文、列表这些结构没动。
- **没有新增**：没有新 Preact island、没有新依赖、没有页面切换 JS；主题切换和便签轮换仍然只有两个 islands。新增的运行时负担只有几段 CSS 动画和渐变。

## 性能与 SEO

- 图片全部走 `astro:assets` 的 `<Image>`，输出 WebP，带 `srcset`/`sizes`；首屏项目图和作品详情封面用了 `priority` / `fetchpriority=high` / eager，其余懒加载。
- 字体整包（三套字体、全部字重与 Unicode 分片）约 12 MB，按当前站点用字的子集只有 3 个文件、共约 200 KB；Noto Sans SC 保留为可变字体并预加载；CSS 从含 Fontsource 的 276 KB 降到约 40 KB，页面总传输从 1,237 KB 降到约 233 KB。
- 首页移动端 LCP 约 0.8s，CLS 0，TBT 0；LCP 是首屏项目图/eager 资源。
- 零第三方脚本、零统计、零评论系统。`/rss.xml`、`/sitemap-index.xml`、`/robots.txt` 和每页 canonical / OG / Twitter 卡片都已配好。
- Lighthouse 报告生成命令见下方「QA 脚本」；报告输出在 `lighthouse-reports/`（已 gitignore）。

## 部署

正式站点目标平台是 **Altare App Hosting**。Altare 跑的是进程而不是纯静态文件托管，所以仓库里加了一个不依赖第三方包的静态服务器 [`scripts/serve.mjs`](scripts/serve.mjs)：它用 Node 内置 `http` 服务 `dist/`，监听 `0.0.0.0:$PORT`，处理目录 `index.html`、尾部斜杠 301、真实 404 和缓存头。`npm start` 指向它。

### Altare

1. 登录 [console.altare.gg](https://console.altare.gg)，New app → 选择 GitHub 仓库 `Aimer0810/pengyu-site`，分支 `main`。如果第一次用，按提示给 Altare 安装 GitHub App 或先粘贴公开仓库地址。
2. Runtime 选 **Node.js 24**（默认）；Install command `npm ci`；Build command `npm run build`；Start command `npm start`；Health check path 设 `/`；Auto deploy 保持开启。
3. 第一次部署后拿到 `https://<app-name>.go.altare.global`。在 App 的 Variables 里设 `SITE_URL=https://<app-name>.go.altare.global`，然后重新部署一次，让 canonical、RSS、sitemap 和 OG 用正式地址。
4. 之后每次 `git push` 到 `main`，Altare 会自动重新构建并上线。手动触发：在仓库目录运行 `altr deploy <app-name>`（先 `altr login` 或设置 `ALTARE_TOKEN`）。

其他静态平台也仍然可用：

- **Vercel**：导入仓库，Framework 选 Astro，Build Command `npm run build`，Output Directory `dist`，Node 版本设 24；在 Environment Variables 里加 `SITE_URL=https://你的域名`。
- **Netlify**：Build command `npm run build`，Publish directory `dist`，Node 24；同样加 `SITE_URL`。
- **Cloudflare Pages**：Framework preset Astro，Build command `npm run build`，Build output directory `dist`，Node 24；环境变量 `SITE_URL`。

`SITE_URL` 只影响 canonical、RSS、sitemap 和 OG 的绝对地址；不设置时默认 `https://example.com`。本地可以复制 `.env.example` 为 `.env` 后修改。

> 我没有实际部署，也没有创建这些平台的账号。部署完成后把域名发我，或者你改完 `SITE_URL` 重新构建即可。

## QA 脚本

这些是本地验证用的辅助脚本，不是运行时依赖；目前写的是 Windows + Edge 路径，换机器时改一下脚本里的浏览器路径即可。运行前先 `npm run preview`（默认 `http://127.0.0.1:4321`）。

```sh
npm run check
node scripts/shoot.mjs              # 浅色/深色/手机全页截图，另含首页 375/768/1024，输出到 shots/（gitignored）
node scripts/check-interactions.mjs # 主题、触控目标、点击区、页脚锚点、滚动进度、便签轮换、减少动效等，15 项检查
node scripts/check-build.mjs        # 检查 dist 里的内部链接、锚点、图片 alt 和核心 meta
python scripts/make-og.py           # 用 shots/home-desktop.png 生成 public/og-default.png
```

Lighthouse：

```sh
npx lighthouse http://127.0.0.1:4321/ \
  --chrome-path="C:\Program Files\Google\Chrome\Application\chrome.exe" \
  --chrome-flags="--headless=new --no-sandbox --disable-gpu" \
  --output=json --output-path=lighthouse-reports/home-mobile.json \
  --only-categories=performance,accessibility,best-practices,seo
```

## 目录结构

```text
src/
  assets/
    photo-placeholder.png
    fonts/                  # 子集字体 + licenses/
  components/
    Nav.astro
    Footer.astro
    MetaBar.astro
    HeroIntro.astro
    DeskCollage.astro
    ProjectCard.astro
    PostCard.astro
    Polaroid.astro
    StickyNote.tsx
    ThemeToggle.tsx
    BlogFilters.astro
  content/
    work/                   # 项目 Markdown/MDX + _images/
    blog/                   # 文章 Markdown/MDX
  content.config.ts         # work / blog schema
  data/site.ts              # 站点与个人信息
  layouts/BaseLayout.astro
  lib/content.ts            # 排序、阅读时间、分类/标签、更新日期
  pages/                    # 所有路由
  styles/
    global.css
    fonts.css               # 由 npm run fonts 生成
scripts/
  subset-fonts.mjs
  generate-assets.py
  make-og.py
  serve.mjs                  # Altare 生产静态服务器（npm start）
  shoot.mjs
  check-interactions.mjs
  check-build.mjs
public/
  favicon.svg
  og-default.png
docs/
  qa.md
  screenshots/
```

## 参考

- [Firefly](https://firefly.cuteleaf.cn/)：参考内容组织（归档、分类、标签、暗色模式、阅读体验），没有复制主题代码和素材。
- [桃之夭夭](https://github.com/bistutzyy/taozhiyy)：参考首页的沉浸感和叙事式排版，没有复制代码、图片或功能堆叠。
- 视觉方向、颜色、字体、首屏布局、占位内容和页面范围来自本次任务说明；参考站仅用于思路对照。

字体授权：Noto Sans SC、Ma Shan Zheng、JetBrains Mono 均为 SIL Open Font License，全文在 `src/assets/fonts/licenses/`。
