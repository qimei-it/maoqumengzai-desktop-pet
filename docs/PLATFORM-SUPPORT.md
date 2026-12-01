# 平台支持

更新日期：2026-12-01。适用版本：1.0.14。

## 支持目标

| 平台 | 架构 | 最低系统 | 当前状态 |
| --- | --- | --- | --- |
| macOS | Apple Silicon / arm64 | macOS 13 | 支持目标；已在 macOS 27.0.1 arm64 构建并运行，macOS 13 待实机验证 |
| Windows | x64 | Windows 10 22H2 | 支持目标；GitHub Actions 打包通过，Windows 实机与最低系统待验证 |
| Windows 11 | x64 | — | 与 Windows 10 22H2 同属支持目标，实机验证待补齐 |

不构建或承诺 macOS Intel、Windows ARM 或其他架构。构建成功不等于目标设备运行通过。

## 当前证据

- macOS arm64：1.0.13 DMG 已在本机构建并通过 `hdiutil verify`；编译含设计、图标与类型检查均通过。
- Windows x64：1.0.13 NSIS 安装包由 GitHub Actions 在 Windows 上构建，原生二进制检查、打包与校验和通过。
- 两个安装包的 GitHub Release 资产大小与 SHA-256 已核对，见 [发布记录](RELEASES/V1.0.13.md)；Windows 实机验证待补齐。
- 尚未在 Windows 实机、macOS 13 或干净的离线系统中完成整套功能验收；macOS DMG 未进行 Developer ID 签名或公证。

## 构建与运行要求

开发环境需要 Node.js 24+ 和图形桌面会话。安装用户不需要 Node.js。

- macOS 安装包：`npm run pack:mac`
- Windows 安装包：`npm run pack:win`，必须在 Windows 上执行
- Windows CI：`.github/workflows/build-win.yml`

`sharp` 与 `@napi-rs/canvas` 等原生依赖必须匹配目标平台和架构。跨平台构建或复制其他架构二进制不能替代目标平台验证。

## 验证口径

按系统版本、CPU 架构和安装方式分别记录结果。涉及窗口、缩放、权限、媒体和更新的项目需要在对应真实系统上操作；虚拟机结果应注明环境。失败或缺少设备时保持“待验证”，不以构建产物推断兼容性。

官方参考：

- [Electron 支持计划](https://releases.electronjs.org/schedule)
- [Electron 安装](https://www.electronjs.org/docs/latest/tutorial/installation)
- [Windows 10 生命周期](https://learn.microsoft.com/en-us/lifecycle/products/windows-10-home-and-pro)

## 本地语音识别验证（开发中）

- 内置 base 模型：macOS arm64 的 Electron 定向测试覆盖首次启动自动复制并应用、卸载后重启保持卸载、已有模型选择保留；使用真实 base 权重校验。Windows x64 实机及最终安装包验证尚未运行。
- 随包 whisper-cli 与本地模型目录（2026-12-01）：macOS arm64 使用项目内引擎与真实 base 权重完成中文转写，并通过模型目录选择、应用及语音任务定向 Electron 测试；Windows x64 已准备官方 CPU 引擎和运行库，但未在 Windows 实机验证，也未验证最终安装包。

- macOS arm64：whisper.cpp 1.8.3 CPU / Accelerate 构建与多语言 base 模型已使用中文合成音频验证转写。模型 SHA-1 与官方清单一致；临时音频在调用结束后删除。
- Electron 定向用例使用真实本地引擎、音频文件与受控智能体响应验证未分组/完全访问会话及面板不自动打开；这不代表真实供应商接口或真实麦克风通过验收。
- Windows x64、macOS 13、实际麦克风、口音/噪声环境、真实供应商端到端任务执行尚待验证。引擎由用户选择本地程序，Windows 需要匹配的 x64 CLI 及依赖。

### 多模型管理验证（2026-11-30，macOS arm64）

- `tests/unit/voice-model-store.test.ts`、`voice-whisper.test.ts`、`settings.test.ts`：31 项通过；其中本地转写使用真实 base 引擎及中文合成音频。官方下载用例单独运行，完成官方 Hugging Face base 文件的实际下载与 SHA-1 校验（约 12 分钟）；不是以本地模拟响应替代外部下载验收。
- `tests/e2e/voice-model-settings.spec.ts`、`voice-task.spec.ts`：2 项通过。模型卡片以本地 HTTP 传输真实 base 权重，验证进度条、下载完成后可用、应用后正在使用/绿色描边、未安装时禁用应用、应用选择持久化、卸载目录隔离及语音后台任务回归。
- 其余四个模型已配置独立官方文件和校验值，共用转写代码；未实际下载这些大模型进行识别质量或性能验证。Windows x64 实机验证未运行。

## 智能体设置接管与外观设置归并验证

- macOS arm64：`npx vitest run tests/unit/agent-tools.test.ts tests/unit/services-contract.test.ts`，22 项通过，覆盖语音和更新工具权限、参数校验、服务路由及错误返回。
- macOS arm64：`npx playwright test tests/e2e/voice-model-settings.spec.ts --workers=1 -g 'speech settings explain'`，1 项通过；本机 Electron 验证桌面入口移除、开机启动和气泡开关归入外观、开关交互与向上展开的说明、语音模型卡片。
- macOS arm64：`npx playwright test tests/e2e/a11y.spec.ts --workers=1`，5 项通过。`npm run build`（含设计、图标与类型检查）、`npm run check:contrast` 通过。
- 本次未运行真实供应商驱动的智能体工具调用、远端模型下载、更新下载与安装；这些结果不能由工具单元测试或构建代替。Windows x64 与其他架构未实机验证。未运行全量测试或打包。

- 语音自定义快捷键（2026-12-01，macOS arm64）：`tests/e2e/voice-shortcut.spec.ts` 验证组合录入、系统注册成功、已有快捷键冲突时保留原值以及重启恢复。Windows x64 实机验证未运行；注册成功不代表与所有应用的局部快捷键无冲突。
