# 易德八字 · 官网

面向专业命理师的八字排盘软件官网。静态站点，无框架、无构建步骤；桌面与移动端同一套设计语言，简体 / 繁体各自独立页面（带 hreflang）。

## 设计方向

- **气质**：深空星图 + 纸本墨色。首屏复用了 App 启动页的星空与二十四节气环，正文回到书卷气的纸白，品牌绿只做点缀。
- **结构**：先给产品（命盘、界面预览），再给功能、下载与信任信息，而不是先讲公司简介。
- **主 CTA**：首屏就是「下载 Android / Windows」，并显示版本、日期与安装包大小；未上线的 iOS / HarmonyOS / macOS 明确标「开发中」，不和可用平台混在一起。
- **字体**：标题 / 命盘大字使用自托管的 Noto Serif SC 子集（约 175 KB），正文使用系统中文字体栈，避免加载整套中文字库。
- **颜色**：墨 `#0B1512`、纸 `#F7F2E7`、玉 `#1E6B47`、朱砂 `#A8402F`。App 图标上的亮绿只出现在图标本身，不进入大面积 UI。

## 目录

```
index.html              首页
privacy.html            隐私政策
terms.html              服务协议
legal.html              法律声明
index-hant.html         繁体首页（由工具生成，勿手改）
privacy-hant.html       繁体隐私政策
terms-hant.html         繁体服务协议
legal-hant.html         繁体法律声明
robots.txt
sitemap.xml
about/                  旧站法务地址兼容（/about/privacy.html 等跳转到新页面）
assets/
  css/site.css          全部样式（含设计 token、响应式、法务页）
  js/site.js            星空 / 节气环 / 菜单 / Tabs / 滚动显现 / 下载版本解析
  fonts/                Noto Serif SC 子集 + 字符清单
  img/                  图标、客服二维码、OG 封面、favicon
tools/
  build_hant.py         简体页面 → 繁体页面（OpenCC + 领域词修正）
  build_font.py         重新生成标题字体子集
preview/                预览截图（桌面 / 1920 / 平板 / 手机 / 繁体 / 法务）
README.md
```

## 预览

| 文件 | 说明 |
| --- | --- |
| `preview/home-desktop.png` | 首页首屏 1440×900 |
| `preview/home-1920.png` | 首页首屏 1920×1080 |
| `preview/home-tablet.png` | 首页首屏 768×1024 |
| `preview/home-mobile.png` | 首页首屏 390×844（移动端顶栏为实色墨色） |
| `preview/home-hant.png` | 繁体首页首屏 1440×900 |
| `preview/home-full.png` | 首页整页 1440 宽 |
| `preview/privacy.png` | 隐私政策页 1440×900 |

## 本地预览

任选一种静态服务器（不要直接双击 `index.html`，否则 `fetch` 下载版本解析会被浏览器拦截）：

```bash
python -m http.server 4173
# 打开 http://127.0.0.1:4173/
```

或：

```bash
npx serve .
```

## 部署

把整个目录（除 `tools/` 外）上传到静态托管 / OSS 即可。当前线上域名是 `https://www.ydzz.cc/`；如果换域名，记得同步修改：

- 各页面 `<link rel="canonical">`、`hreflang`、`og:url`
- `robots.txt`、`sitemap.xml`
- `assets/img/og-cover.jpg` 的引用（`og:image` / `twitter:image`）

旧站的法务地址 `/about/privacy.html`、`/about/agreement.html`、`/about/law.html` 已经放了跳转页，指向新的 `/privacy.html`、`/terms.html`、`/legal.html`，避免 App / 应用商店里已登记的隐私政策链接失效。如果托管支持服务端 301，建议把这三条改成服务端跳转。

## 下载版本与链接

页面里的下载按钮带 `data-download="android|windows"`，`assets/js/site.js` 会在加载时读取：

```
https://oss.ydzz.cc/package/{Android|Windows}/official/Release/buildList.json
```

取 `curVersionInfo.buildVersion / buildTime / fileList[0].fileName`，自动更新：

- 所有 `[data-version]` → `v1.1.0`
- 所有 `[data-build-date]` → `2026.07.14`
- 所有 `[data-download]` 的 `href` → 对应安装包地址

**网络失败时保留 HTML 里的静态回退链接与版本号**，不会让页面报错。发版后无需改前端；如果 OSS 目录结构变了，改 `resolveDownloads()` 即可。

> 安装包大小（109 MB / 72 MB）目前写在 HTML 的 `[data-size]` 里，OSS 的 `buildList.json` 不提供文件大小。安装包体积变化较大时请手动同步，或后续给 `buildList.json` 加一个 `fileSize` 字段。

## 简体 / 繁体

繁体页面是**构建产物**，不要直接改 `*-hant.html`。修改简体页面后运行：

```bash
pip install lxml opencc-python-reimplemented
python tools/build_hant.py
```

脚本会：

1. 用 OpenCC `s2twp` 转换文字与 `title / alt / aria-label / meta` 等属性；
2. 应用领域词修正（藏干、法律声明、工作台、后台等）；
3. 把内部链接改成繁体对应页，写入 `hreflang`、`canonical`、`og:url`；
4. 切换语言开关的 active 状态。

如果新增了领域词被 OpenCC 转错，在 `tools/build_hant.py` 的 `OVERRIDES` 里补一条。

## 字体

标题字体是 Noto Serif SC 的子集，只包含页面实际用到的字符（见 `assets/fonts/subset-chars.txt`）。新增标题 / 命盘文字后：

```bash
python tools/build_font.py
```

脚本会从 Google Fonts 拉取包含这些字符的 woff2 并写入 `assets/fonts/`。站点运行时不依赖 Google Fonts；如果构建环境访问不了 Google，可以保留现有字体，或自行用 fonttools 做子集。

## 上线前需要替换 / 确认

- **界面示意**：首屏命盘卡、界面预览里的排盘 / 大运 / 古籍三屏都是 HTML/CSS 做的示意稿（页面上已标注「界面示意 · 实际以客户端为准」）。上线前建议换成真实客户端截图；替换时保留外层的 `.chart-card` / `.app-frame` 比例与 `figure` 语义即可。
- **客服二维码**：`assets/img/wechat-qr.png` 来自旧站 `/icons/ios-qr.png`。旧站同一个文件既当 iOS 下载码又当微信客服码，至少有一处是错的；上线前请确认这张图确实是微信客服码，否则替换。
- **法务文本**：隐私政策 / 服务协议 / 法律声明从旧站原文迁移，只做了排版与繁简转换。上线前请让法务确认文本仍然有效，并补上「更新日期 / 生效日期」。
- **下载体积**：见上一节。
- **域名**：建议 `http://` 与裸域 `ydzz.cc` 都 301 到 `https://www.ydzz.cc/`，并确保裸域证书覆盖；旧站目前裸域证书不匹配。
- **微信分享**：`og:image` 已配好（1200×630），如需微信自定义分享标题/缩略图，还要接微信 JS-SDK。

## 可访问性与性能

- 语义结构：`h1` → `h2` → `h3`，`header/nav/main/footer`，跳转链接，Tabs 使用 `role="tablist"` 并支持方向键。
- 键盘：所有按钮 / 链接可聚焦，`:focus-visible` 有明确描边；移动菜单支持 Esc 关闭。
- 动效：星空闪烁、节气环旋转、滚动显现都遵循 `prefers-reduced-motion`。
- 对比度：正文 / 次要文字按 WCAG AA 选取；法务页 16px / 2.05 行高。
- 资源：无 JS 框架，CSS 约 52 KB、JS 约 14 KB、字体约 175 KB；手机端无横向溢出。

## 设计 token 速查

| Token | 值 | 用途 |
| --- | --- | --- |
| `--ink` | `#0B1512` | 首屏 / 深色区块 / 页脚 |
| `--paper` | `#F7F2E7` | 页面底色 |
| `--paper-2` | `#EFE7D6` | 关于区块 / 卡片 |
| `--jade` | `#1E6B47` | 主按钮 / 强调 |
| `--jade-300` | `#A9CDB8` | 深色底上的强调文字 |
| `--cinnabar` | `#A8402F` | 印章 / 小面积点缀 |
| `--text` | `#17231D` | 正文 |
| `--muted` | `#5B6A61` | 次要文字 |
| `--serif` | Noto Serif SC 子集 | 标题 / 命盘大字 |
| `--sans` | PingFang SC / HarmonyOS Sans / 微软雅黑 | 正文 / UI |
