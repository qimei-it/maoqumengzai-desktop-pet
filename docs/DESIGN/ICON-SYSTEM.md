# 图标规范：Lucide 与 Firefox Emoji

确认日期：2026-11-09（Asia/Shanghai）。按用户要求，桌面项目沿用毛趣映画的 Lucide.dev + Firefox Emoji 方案。

## 当前实现

功能性图标使用官方 [Lucide Vue 包](https://lucide.dev/guide/vue/getting-started) `@lucide/vue@1.70.0`，按图标名称导入，在本地渲染为 SVG，随应用打包。统一 `viewBox="0 0 24 24"`、2px 基准描边、圆端点与 `currentColor`，继承面板语义主题色。按钮保留文字或可访问名称，装饰图标标记 `aria-hidden`，不参与焦点。

| 使用位置 | 图标 |
| --- | --- |
| 关闭文件卡片 | X |
| 文件卡片、原生拖出预览 | File |
| 空置物架/添加文件提示 | File Plus Corner |
| 文件拖动手柄 | Grip Vertical |
| 桌宠接收文件区域 | Folder Input |
| 开发诊断中的文件空态 | Inbox |
| 继续选择文件 | Plus |
| 设置/智能体中的外链与 API Key 入口 | ExternalLink |
| 智能问答面板标题 | DeepSeek 鲸鱼标志（品牌素材，非 Lucide） |
| 智能体模型菜单 | MiniMax / DeepSeek / 豆包 / Kimi / 智谱品牌标志（固定品牌色，来源见下文） |
| 设置面板标题与左侧导航 | Settings / Palette / Monitor / Database / KeyRound / Info |
| 待办清单的自定义清单 | Firefox Emoji 官方 SVG，圆形底色使用语义功能色 |
| 系统托盘 | 毛趣映画猫脸（品牌素材，非 Lucide） |

原有手绘路径、字符代图标以及托盘像素方块已替换。桌宠本体已是独立管理的布偶猫插画素材（见 `src/renderer/assets/pet/` 与 `resources/pet/ragdoll/source/`），不再用 Lucide 图标代替宠物动画。

外链按钮统一使用 `ExternalLink`；不要混用 `SquareArrowOutUpRight` 等近似图标。

智能问答面板标题使用用户提供的 DeepSeek 品牌鲸鱼标志，固定品牌蓝 `#4d6bfe`，不随主题改为 `currentColor`；标记为装饰性，标题文字仍提供可访问名称。组件保存在 `src/renderer/DeepSeekMark.vue`。设置面板“API Key”导航使用 Lucide `KeyRound`，以 `currentColor` 跟随导航文字颜色。

智能体模型菜单按模型品牌而非托管供应商显示标志：DeepSeek、Kimi、GLM（智谱）、Doubao 和 MiniMax 使用各自标识；火山方舟分组内的第三方模型不使用豆包标识。MiniMax、DeepSeek 和豆包标识由用户提供；Kimi、智谱标识来自 [LobeHub Icons](https://github.com/lobehub/lobe-icons/tree/05260484d9f4de68f90cc87a634ae68fa4043efd/packages/static-svg/icons)，MIT 许可证见 `resources/licenses/lobehub-icons-MIT.txt`。品牌色固定，图标保存在 `src/renderer/ModelBrandMark.vue` 和 `src/renderer/assets/model-brands/`，高度为 `1em`，标记为装饰性；未知模型使用 Lucide 通用图标。品牌标识归各自权利人所有。

系统托盘使用用户提供的品牌猫脸 `resources/icons/cat-face.svg`，属于品牌原生素材而非功能图标；导出时保留纯黑剪影与透明背景，作为 macOS 模板图像参与系统深浅色适配。

邮箱品牌图标由用户于 2026-11-28 提供：`qq.webp`、`netease.webp`、`gmail.webp`。原样保存到 `src/renderer/assets/mail/`，其中 `netease.webp` 映射为 `163.webp`；保留原有颜色与透明通道。设置中的账户列表/供应商选择和邮件客户端的账户列表共用 `MailProviderIcon.vue`，统一显示为 20×20 CSS px、`object-fit: contain`，随安装包离线分发。品牌标识归各自权利人所有。

## 文件类型图标

文件卡片、转换面板和智能问答的文件名前使用用户提供的彩色文件类型图标，保存在 `src/renderer/assets/file-icons/`，按扩展名映射。文件夹没有扩展名，按置物架条目的 `kind` 直接使用文件夹图标：

| 类型 | 扩展名 | 图标 |
| --- | --- | --- |
| 文件夹 | 目录条目（`kind=folder`） | `folder.svg` |
| 文本 | txt / text / log / srt / ass / vtt / lrc | `txt.svg` |
| PDF | pdf | `pdf.svg` |
| 图片 | jpg / jpeg / png / webp / heic / gif / dng / cr2 / nef / ico 等 | `image.svg` |
| 视频 | mp4 / mov / mkv / webm / avi / mts / vob / rmvb 等（含 `.ts`） | `video.svg` |
| 音频 | mp3 / wav / flac / m4a / aac / ogg / opus / wma / aiff | `audio.svg` |
| Markdown | md / markdown | `markdown.svg` |
| 表格 | xls / xlsx / xlsm / xlsb / ods | `spreadsheet.svg` |
| CSV | csv / tsv | `csv.svg` |
| 演示文稿 | ppt / pptx / pps / ppsx / odp | `slides.svg` |
| 文档 | doc / docx / rtf / odt / ofd / epub / mobi / azw3 | `doc.svg` |
| Pages | pages | `pages.png` |
| Keynote | key | `keynote.png` |
| Numbers | numbers | `numbers.png` |
| 设计稿 | psd / psb / ai / sketch / fig | `psd.svg` |
| XML | xml / xsl / xslt / plist / drawio | `xml.svg` |
| 可执行文件 | exe / msi / dmg / pkg / deb / rpm / apk / ipa / appx 等 | `exe.svg` |
| 源代码 | js / tsx / vue / py / java / go / rs / ipynb 等 | `code.svg` |
| 快捷方式 | lnk / alias / url / webloc / desktop | `shortcut.svg` |
| 其他文档 | 未识别扩展名 | `document.svg` |

`.ts` 仍按 MPEG-TS 视频处理，不按 TypeScript 归入源代码；这是为避免同类文件图标回退而保留的既有行为。

macOS 的 Pages、Keynote、Numbers 文档以文件夹包（package）形式保存，置物架会把它们记为文件夹；`.pages`、`.key`、`.numbers` 仍按扩展名分别显示 Pages、Keynote、Numbers 图标，不回落为文件夹图标。

macOS 替身（Finder alias）没有扩展名，文件名通常就是目标名称，因此不能靠扩展名识别。应用在接收文件时读取记录头 `book` + 4 个零字节 + `mark` 判定替身，并把结果记录在置物架索引的 `shortcut` 字段；升级前已入架的条目会在下次启动时补一次探测。Windows 快捷方式（`.lnk`）与 `.url`、`.webloc`、`.desktop` 仍按扩展名识别。

多数图标来源为用户提供的 iconfont 图标集：[iconfont collections · cid=14749](https://www.iconfont.cn/collections/detail?cid=14749)（2026-11-14 录入）。原始 SVG 的 `t`、`p-id`、`class` 与固定像素宽高已移除，保留 `viewBox`、图形路径和原始填充色，另补 `<title>`；视觉设计授权以该图标集页面标注为准。

音频、视频、Markdown 以及 DOC/DOCX、XLS/XLSX、PPT/PPTX 图标由用户直接提供，分别覆盖 `audio.svg`、`video.svg`、`markdown.svg`、`doc.svg`、`spreadsheet.svg`、`slides.svg`；图形路径与配色保持原样。Office 图标使用 Microsoft 365 文件类型识别样式，Word、Excel、PowerPoint 标识归 Microsoft 所有，仅用于本地文件类型识别。

`pages.png`、`keynote.png`、`numbers.png` 由用户提供的 macOS Pages、Keynote、Numbers 应用 `.icns` 图标转换为 128×128 PNG，裁去应用图标四周的透明留白并保留透明背景，使文件置物架中 22px 的图标与其他文件图标视觉尺寸一致；Apple、Pages、Keynote、Numbers 标识归 Apple Inc. 所有，仅用于本地文件类型识别。

这些是可识别的品牌/文件类型插画，不是功能线性图标，因此不替换为 Lucide；功能按钮仍使用 Lucide。图标由 `FileTypeIcon.vue` 统一渲染，尺寸 13–30px，标记为装饰性。

## 应用图标

- 主图保存在 `build/icon-source.png`，为 1024×1024 PNG
- `npm run generate:app-icons` 生成 `build/icon.icns`、`build/icon.ico` 与运行时 PNG
- macOS：可见主体缩放到 824×824，居中放在 1024 透明画布，符合 Dock 图标网格
- Windows：可见主体缩放到 236×236，居中放在 256 画布；ICO 内含 16–256 多尺寸
- 开发模式在 macOS 激活策略切到 `regular` 后重新调用 `app.dock.setIcon`，避免显示 Electron 默认图标
- `scripts/set-dev-app-name.mjs` 在 `npm run dev` / `npm start` 前把本地 Electron 开发包的 `CFBundleName`、`CFBundleDisplayName` 改为“毛趣萌仔”并重新写入本地开发包，Dock 与 Command+Tab 显示正确名称
- Windows 设置窗口使用 `resources/icons/app-icon-win.png`，打包后的任务栏图标来自 `build/icon.ico`

## 原生图标与离线分发

Electron 系统托盘/拖出接口使用本地 SVG 导出的 PNG。文件图标取自官方 Vue 组件，托盘取自品牌猫脸，图形路径均保持原样；通过本地 Electron 渲染导出 20/40px 托盘与 32/64px 文件图标，校验尺寸和非透明像素，保存在 `resources/icons/`。构建配置将图标与许可证复制为离线资源；用户安装后无需下载图标或图标字体。

维护命令：

```sh
npm run generate:icons
npm run check:icons
```

`generate:icons` 是开发维护命令，需要图形桌面与已经安装的开发依赖；正常安装、启动和构建使用仓库中已导出的资源。SVG 原件及 PNG 派生均保留，便于复核来源。图标检查已加入 `npm run build`。

## Firefox Emoji 使用规则

Firefox Emoji 用于适合的情绪、活动或业务插画型图标，沿用小程序的素材方案；按需使用官方原图、本地保存并逐项记录来源和署名。功能性线性图标继续使用 Lucide，避免字体 Emoji 受到系统字形差异影响。

待办清单的清单图标使用该方案：

- 素材为 Mozilla FxEmojis 官方 SVG，共 1035 枚（官方全集），保存在 [src/renderer/assets/fxemoji/](../../src/renderer/assets/fxemoji/)，由 `manifest.json` 记录每枚图标的文件名、Unicode 码点、名称、分类与关键词；分类使用官方的自然、物品、人物、地点、符号、旗帜，并保留“常用”筛选。
- 图标选择器只展示这组 FxEmoji 原图，按底部分类标签浏览；每次固定显示 3 行，更多图标在右侧垂直滚动；不使用搜索框、系统 Emoji 字符或网络字体。
- 清单圆形的纯色底色使用用户要求的 12 色鲜艳调色板（固定值，仅用于清单图标与颜色选择器）。
- 仅移除上游 SVG 中未使用的 Illustrator 内嵌字体、文本元数据与多余空白，图形路径和配色保持不变。重新获取与清理使用 `npm run sync:fxemoji`（[scripts/fetch-fxemoji.mjs](../../scripts/fetch-fxemoji.mjs)）。
- 来源：[mozilla/fxemoji](https://github.com/mozilla/fxemoji) 的 `svgs/FirefoxEmoji/`；视觉设计为 CC BY 4.0，代码为 Apache-2.0。许可证原文见 [resources/licenses/fxemoji-LICENSE.md](../../resources/licenses/fxemoji-LICENSE.md)。

## 版权与验证

- Lucide 来源与许可：[Lucide](https://lucide.dev/license)。完整上游许可证已保留在 [lucide-ISC.txt](../../resources/licenses/lucide-ISC.txt)，包括源文件中的 ISC 与 Feather 派生图标 MIT 声明，并随安装包分发。
- Firefox Emoji 来源：[Mozilla FxEmojis](https://github.com/mozilla/fxemoji)。视觉设计采用 CC BY 4.0，代码采用 Apache-2.0；许可证原文保存在 [fxemoji-LICENSE.md](../../resources/licenses/fxemoji-LICENSE.md)，成品中仅保留清单图标所需的官方 SVG 并记录于 `manifest.json`。
- `npm run check:icons` 检查来源记录与资源使用；该检查包含在 `npm run build` 中。
- 图标随三套主题着色，装饰图标不进入无障碍名称或焦点顺序。
- Windows x64 与最低 macOS 版本的图标与透明命中验证状态见 [平台支持](../PLATFORM-SUPPORT.md)。
