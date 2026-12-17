# 彭雨的个人网站

用 Astro 7 + Tailwind CSS 4 从零搭的个人站，设计方向是「工作台」：方格纸上摆着项目卡片、文章卡片、拍立得和手写便签。

没有套用现成博客主题。作品和文章用 Markdown / MDX 管理，首页和列表从内容集合自动读取；另外加了一个本地可运行的内容后台，用来改文章、作品和个人资料。公开页面预渲染成静态 HTML，后台和 API 由同一个 Astro Node 服务端渲染。

![首页浅色](docs/screenshots/home-light.png)

![首页深色](docs/screenshots/home-dark.png)

更多截图在 [`docs/screenshots/`](docs/screenshots/)：移动端、深色移动端、作品页、文章列表、文章页、关于页、404，以及 375 / 768 / 1024 宽度的响应式检查截图。内容后台的截图是 `admin-login.png`、`admin-articles.png`、`admin-article-editor.png`、`admin-works.png`、`admin-profile.png`、`admin-profile-mobile.png`。

## 当前状态

- 已完成：首页、`/work`、`/work/[slug]`、`/blog`、`/blog/[slug]`、分类/标签/归档、`/about`、404、RSS、sitemap、robots、默认 OG 图、暗色模式、移动端适配、字体子集化。
- 2026-12-17：新增本地内容后台 `/admin/`：登录、文章/作品增删改、图片上传、个人资料编辑；公开页面改为预渲染，后台/API 走 Astro Node SSR。已用构建后的 Node 服务器做过浏览器端 E2E。
- 2026-12-17：GitHub 存储模式已完成：线上后台通过 Contents API 提交到仓库，Altare 自动构建后更新公开页。GitHub 模式已用 mock GitHub API 做完整回归（51 项通过），但还没接真实公网部署。
- 已用真实信息：名字「彭雨」、职业「毕业生」、一句话简介「一个程序员」、城市「岳阳」、邮箱 `1318343031@qq.com`、GitHub `Aimer0810`。
- 仍为 `[占位]`：照片、2 个项目、3 篇文章；分类/标签/便签里的示例文案也需要替换。具体位置见下方「占位与替换」。
- Lighthouse 本地实测（Chrome，2026-12-17，构建后的 Node 服务）：首页移动端 100 / 100 / 100 / 100，首页桌面端 100 / 100 / 100 / 100；文章页、关于页、作品页、文章列表的移动端同样都是四项 100。首页传输约 297 KB、LCP 1.1s。文章页最初因代码注释对比度只有 95，换用高对比代码主题后恢复 100。完整记录见 [`docs/qa.md`](docs/qa.md)。
- 2026-12-16 做了一轮 UI/UX 打磨：触控目标、交互过渡、标题排版、1024 宽下的卡片遮挡修复、页脚回到顶部；详见下方「UI/UX 优化记录」。Lighthouse 复测仍然全 100。
- 同日又做了一轮视觉强化：和纸胶带、台灯光晕、蓝色定位点、深蓝联系卡，以及标题升起、荧光笔绘制、便签轻摆和切换、卡片悬停放大、文章箭头滑入、CSS 滚动进度条；详见下方「视觉强化（本轮）」。没有新增运行时依赖。
- **尚未部署**：`SITE_URL` 仍是 `https://example.com`。后台已有本地文件模式和 GitHub 存储模式；GitHub 模式只在本机 mock API 上验证过，还没接真实仓库和 Altare 部署，见「部署」。

## 快速开始

要求 Node.js ≥ 22.23.4（仓库带 `.nvmrc`，当前为 24），包管理器用 npm。

```sh
npm install
npm run dev       # 本地开发：公开页面 + 后台
npm run build     # 构建：公开页面预渲染到 dist/client，服务端到 dist/server
npm run preview   # 预览构建结果
npm start         # 启动构建后的 Node 服务；读 PORT，默认 4321
npm run check     # astro check，当前 0 error / 0 warning / 0 hint
npm run fonts     # 增加很多新中文字后重新生成字体子集
```

## 本地内容后台

地址：`http://localhost:4321/admin/`。登录用的账号和密码在项目根目录 `.env` 里，变量是 `ADMIN_USERNAME` 和 `ADMIN_PASSWORD`；`ADMIN_SESSION_SECRET` 用来签名登录 cookie。第一次用可以从 `.env.example` 复制一份 `.env`，把这三个值换成自己的。`.env` 已在 gitignore 里，不要提交。

后台能做什么：

- **文章**：新建、编辑、删除；标题、摘要、日期、分类、标签、封面、推荐、草稿、正文。
- **作品**：新建、编辑、删除；标题、摘要、日期、标签、封面、状态、角色、链接、截图。
- **个人资料**：名字、简介、照片、首页介绍、便签、联系方式；写回 `src/data/site.json` 和 `src/assets/profile-photo.webp`。
- **图片上传**：在表单里选图后由 sharp 转成 WebP；内容图最大 2000px，个人照片裁成 900×900。图片会多轮压缩，尽量压在约 900 KB 内，避免 GitHub Contents API 对大文件不稳定。

本地文件模式（`ADMIN_STORE=local`）直接读写仓库文件：

- `npm run dev`：保存后公开页面会跟着热更新；Astro 开发服务器也可能把后台页面整体刷新一次，这是正常的。
- `npm run build && npm start`：后台不会自动重建已经预渲染的公开页面，修改要重新 build 才能在公开页看到。构建后的后台流程和生产一致，适合验收。

后台路由不在 sitemap 里，页面带 noindex，`robots.txt` 禁止抓取 `/admin/` 和 `/api/admin/`。所有后台 API 都在中间件里校验登录状态（登录、会话检查、退出除外），写操作还会校验 Origin；登录有简单的失败次数限制。

线上模式（`ADMIN_STORE=github`）已经实现，读写通过 GitHub Contents API，保存会生成 commit，等托管平台重新构建后公开页更新。线上部署时把 `GITHUB_TOKEN`（该仓库 Contents 读写权限）、`GITHUB_REPO`、`GITHUB_BRANCH` 配到服务器环境变量里，不要把 token 写进仓库；本地默认继续用文件模式。`/admin/` 的界面用独立的异步组件加载，JS/CSS 不会进入公开页面。

## 占位与替换

### 站点信息

站点与个人信息保存在 [`src/data/site.json`](src/data/site.json)，平时从后台「个人资料」里改，不需要手改：

- `name` / `role` / `tagline` / `city` / `email` / `github` 已经填了真实信息。
- 照片只有图片文件本身，没有 alt / 说明字段：固定是 `src/assets/profile-photo.webp`，由后台上传、自动裁成 900×900，页面 alt 自动用「{name}的照片」。旧占位源图 `src/assets/photo-placeholder.png` 只用来生成初始文件。
- `stickyNotes` 是便签轮换的三句话，第一条「站点施工中，欢迎提前围观~」来自设计要求，后两条是示例文案。

### 作品

在 [`src/content/work/`](src/content/work/) 下放 `.md` 或 `.mdx`，当前有两个占位项目。后台「作品」页会读写这里的 `.md`；`.mdx` 仍手动维护：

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
| `role` | 详情页的「我的角色」 |
| `link` | 可选，外部项目链接 |
| `featured` | 是否进入首页「精选项目」，默认 `false` |
| `gallery` | 详情页截图数组：`{ src, alt }` |

占位图在 `src/content/work/_images/`，是生成的浅蓝「项目截图」图；拿到真实截图后替换文件并改路径/alt 即可。

### 文章

在 [`src/content/blog/`](src/content/blog/) 下放 `.md` 或 `.mdx`，当前有三个占位文章。后台「文章」页会读写这里的 `.md`；`.mdx` 仍手动维护。后台新建文章/作品时不用填 slug：保存时按标题自动生成（中文转拼音，如《龙场悟道》→ `long-chang-wu-dao`，重名自动加 `-2`，标题没有可用字符时回退为 `post-日期` / `work-日期`），创建后固定不变。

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

- `src/assets/fonts/noto-sans-sc.woff2`（约 156 KB）
- `src/assets/fonts/ma-shan-zheng.woff2`（约 20 KB）
- `src/assets/fonts/jetbrains-mono.woff2`（约 33 KB）
- `src/styles/fonts.css`

加了很多新中文内容之后，建议重新跑一次 `npm run fonts`；不跑也能显示，新字符会回退到系统中文黑体。字体授权在 `src/assets/fonts/licenses/`。

### 图片与 OG

- 个人照片：`src/assets/profile-photo.webp`，平时在后台「个人资料」里更换；初始文件来自 `src/assets/photo-placeholder.png`（由 [`scripts/generate-assets.py`](scripts/generate-assets.py) 生成的占位源图）。
- 默认 OG 图：`public/og-default.png`，1200×630，由 [`scripts/make-og.py`](scripts/make-og.py) 从首页截图裁切而来。改完首屏后重新跑截图和 `make-og.py` 即可；也可以直接换一张自己的图。
- 所有页面共用同一张 OG 图；标题、描述、canonical 是按页面生成的。

## 页面结构

| 路由 | 内容 |
| --- | --- |
| `/` | 工作台首屏 + 精选项目 + 最新文章 + 简短关于我 + 联系方式 |
| `/work/` | 作品列表 |
| `/work/[slug]/` | 作品详情：封面、我的角色、截图、项目链接 |
| `/blog/` | 文章列表 + 分类/标签索引 |
| `/blog/[slug]/` | 文章页：目录、阅读时间、标签、上下篇 |
| `/blog/category/[category]/` | 分类文章列表 |
| `/blog/tag/[tag]/` | 标签文章列表 |
| `/blog/archive/` | 按年份归档 |
| `/about/` | 简介、照片、联系方式 |
| `/admin/` | 内容后台：登录后管理文章、作品和个人资料（本地文件 / GitHub 两种模式） |
| `/api/admin/*` | 后台 API：登录、内容读写、图片上传与读取；除登录/会话/退出外都要登录 |
| `/rss.xml`、`/sitemap-index.xml`、`/robots.txt`、未知路径 404 | 附加项 |

## 设计说明与自定细节

- **首屏**：严格按第 2 节做——`#EEF2F6` 底 + 40px 方格线、`#14213D` 文字、`#FFD60A` 荧光笔、`#FFE66D` 便签、`#D9E2EC` 图片占位；左列约 660px，右列拼贴深 660px；四件物品的旋转角是 -3° / +2° / +4° / -4°；卡片 2px 边 + `6px 6px 0` 硬阴影；卡片内容从 `work` / `blog` 集合读取最新项。
- **首屏底部信息条**：第 2 节要求首屏有一行「技术栈 / 最后更新 / 邮箱」。它和页脚共用 [`MetaBar.astro`](src/components/MetaBar.astro)，所以长页面滚到底也有一份；首屏那份负责满足 1440×900 的规格。页脚在它下面又加了一行版权和「回到顶部」，长文章读完后不用再一路往上滚。
- **首屏之后的语言**：没有切回普通博客版式，而是用「文件夹页签 + 白色纸页 + 硬阴影」继续桌面/纸张的比喻。作品页和文章页也沿用硬边框纸面和方格底，列表/详情保持同一套视觉逻辑。
- **多看几眼**：首页项目/文章卡片和列表页的标签、分类、归档是我在规格之外补的，因为规格明确要求文章列表有标签、分类，参考站也有归档。没有加搜索、评论、留言、AI 助手或番剧；内容后台是后来单独加的，公开页面没有因此多出交互岛。
- **便签**：可点击轮换，三条文案在后台「个人资料」/ `src/data/site.json`。实现了 `aria-live`，200ms 内可感知变化；`prefers-reduced-motion` 下不播卡片落下动画。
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
- 字体整包（三套字体、全部字重与 Unicode 分片）约 12 MB，按当前用字（连同后台界面）的子集只有 3 个文件、共约 209 KB；Noto Sans SC 保留为可变字体并预加载；页面总传输从 1,237 KB 降到约 297 KB（后台不计入公开页面）。后台界面新增的字形让子集比之前大了一些。
- 首页移动端 LCP 约 1.1s，CLS 0，TBT 0；LCP 是首屏项目图/eager 资源。Lighthouse 六次审计仍都是四项 100。
- 公开页面是预渲染的静态 HTML，零第三方脚本、零统计、零评论系统。后台在 `/admin/` 用 Astro Node SSR + client-only Preact 单独加载，JS/CSS 不会进入公开页面。`/rss.xml`、`/sitemap-index.xml`、`/robots.txt` 和每页 canonical / OG / Twitter 卡片都已配好。
- Lighthouse 报告生成命令见下方「QA 脚本」；报告输出在 `lighthouse-reports/`（已 gitignore）。

## 部署

目标平台是 **Altare App Hosting**。代码已支持 GitHub 存储模式：后台写入通过 GitHub Contents API 提交到仓库，Altare 的自动部署重新构建后公开页才更新。不要把 `ADMIN_STORE=local` 直接放到公网，因为服务器文件系统在重新部署时不保证保留。

### 1. 准备 GitHub token

在 GitHub 创建一个 fine-grained personal access token，只给 `Aimer0810/pengyu-site` 这个仓库 **Contents: Read and write** 权限（其他权限不要给）。把 token 只保存到 Altare 的环境变量里，不要写进 `.env` 后提交，也不要发到聊天里。

### 2. Altare 设置

1. 登录 [console.altare.gg](https://console.altare.gg)，New app → 选择 GitHub 仓库 `Aimer0810/pengyu-site`，分支 `main`。第一次使用按提示安装 GitHub App 或粘贴公开仓库地址。
2. Runtime 选 **Node.js 24**；Install command `npm ci`；Build command `npm run build`；Start command `npm start`；Health check path `/`；Auto deploy 保持开启。构建产物是 `dist/client` + `dist/server`，由 Astro Node adapter 启动，不再需要旧的 `scripts/serve.mjs` 静态服务器。
3. 在 App 的 Variables 里设置：

   ```text
   SITE_URL=https://你的实际域名
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=一个足够长的随机密码
   ADMIN_SESSION_SECRET=另一个足够长的随机字符串
   ADMIN_STORE=github
   ADMIN_COOKIE_SECURE=true
   GITHUB_TOKEN=刚才创建的 token
   GITHUB_REPO=Aimer0810/pengyu-site
   GITHUB_BRANCH=main
   ```

   `SITE_URL` 只影响 canonical、RSS、sitemap 和 OG 的绝对地址；第一次部署拿到 `https://<app-name>.go.altare.global` 后，把它填成正式地址再重新部署一次。`ADMIN_COOKIE_SECURE=true` 只在 HTTPS 公网开启，本地 HTTP 不要开。
4. 部署后打开 `https://你的域名/admin/` 登录，新建一篇**草稿**测试保存；在 GitHub 的 commit 里看到 `content: 新建文章 ...`，等 Altare 自动构建完成再检查公开页。确认无误后删除测试草稿。GitHub 模式的列表有短缓存，后台点「刷新」会强制重新拉取。
5. 以后每次后台保存都会产生一个 `content: ...` commit；手动 `git push` 到 `main` 也会触发 Altare 自动构建。手动部署可用 `altr deploy <app-name>`（先 `altr login` 或设置 `ALTARE_TOKEN`）。

> 当前并没有实际部署到 Altare，也没有真实 GitHub token；上面的 GitHub 模式只在本机 mock API 上做过完整回归。部署时按这里的变量配置即可。

## QA 脚本

这些是本地验证用的辅助脚本，不是运行时依赖；目前写的是 Windows + Edge 路径，换机器时改一下脚本里的浏览器路径即可。涉及浏览器的脚本运行前先启动 `npm run dev`，或 `npm run build && npm start`，默认 `http://localhost:4321`。

```sh
npm run check
node scripts/shoot.mjs              # 浅色/深色/手机全页截图，另含首页 375/768/1024，输出到 shots/（gitignored）
node scripts/check-interactions.mjs # 主题、触控目标、点击区、页脚锚点、滚动进度、便签轮换、减少动效等，15 项检查
node scripts/check-build.mjs        # 检查 dist/client 里的内部链接、锚点、图片 alt 和核心 meta
node scripts/admin-qa.mjs           # 后台浏览器 E2E：登录、新建/删除测试文章、保存个人资料；会读取 .env
node scripts/mock-github-server.mjs  # 可选：启动 mock GitHub API，默认 127.0.0.1:4399
node scripts/test-github-mode.mjs   # 可选：针对 GitHub 模式的 51 项回归，需另起服务，见下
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
    profile-photo.webp      # 后台「个人资料」上传的照片
    fonts/                  # 子集字体 + licenses/
  components/               # 公开页面组件
  content/
    work/                   # 项目 Markdown/MDX + _images/
    blog/                   # 文章 Markdown/MDX + _images/
  content.config.ts         # work / blog schema
  data/
    site.json               # 个人信息（后台写这里）
    site.ts                 # 公开页面读取 site.json + 照片
  layouts/BaseLayout.astro
  lib/content.ts            # 排序、阅读时间、分类/标签、更新日期
  middleware.ts             # 后台 API 登录校验 / Origin / noindex
  pages/                    # 公开路由、admin/、api/admin/[...path].ts
  server/                   # 后台 env / auth / 本地+GitHub 存储 / 图片处理 / 内容校验
  admin/                    # 后台 Preact SPA（登录、列表、编辑器、个人资料）
  styles/
    global.css
    admin.css               # 只在 /admin 加载
    fonts.css               # 由 npm run fonts 生成
scripts/
  subset-fonts.mjs
  generate-assets.py
  make-og.py
  start.mjs                 # npm start 的 Astro Node 服务入口
  admin-qa.mjs
  mock-github-server.mjs    # 本地 mock GitHub API（仅测试）
  test-github-mode.mjs      # GitHub 模式回归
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
