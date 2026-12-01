# 技术架构

适用版本：1.0.14。本文描述当前代码结构，不代表未列出的功能已经完成跨平台验收。

## 技术栈

- Electron 45.2.3，主进程、preload 与渲染进程分离。
- electron-vite 5、Vue 3 与 TypeScript；渲染层从单一入口按需打开功能面板。
- Zod 校验 IPC 命令与设置结构；Vitest 与 Playwright 提供单元及 Electron 集成测试。
- 邮件索引使用 Node.js 内置 `node:sqlite`；其他业务状态以 JSON 文件和内存模块保存。
- electron-builder 生成 macOS arm64 DMG 与 Windows x64 NSIS 安装包。

## 目录与进程

```text
src/
  main/       窗口、托盘、提醒、IPC、凭据、邮箱、转换、更新与本地服务
  preload/    通过 contextBridge 暴露给渲染层的受限 API
  renderer/   桌宠、面板、状态、样式与本地素材
  shared/     协议、类型、Zod schema 与无副作用的业务规则
resources/    宠物、图标、技能、转换引擎与许可证
scripts/      构建、资源生成、校验与更新清单工具
tests/        unit / integration / e2e
```

`src/main/index.ts` 负责应用生命周期和窗口注册，业务能力拆分到 `src/main/` 下的独立模块；`src/main/agent/` 包含智能体运行时、工具、技能和供应商适配器。

## 窗口与 IPC

- 应用窗口启用 `contextIsolation`、`sandbox`，关闭 `nodeIntegration`；preload 只向渲染层提供命名方法。
- 共享通道集中在 `src/shared/protocol.ts`，主进程使用 `ipcMain.handle` 与 Zod schema 校验请求，并核对发送窗口。
- 桌宠与跟宠浮层负责透明、置顶和拖动；普通功能面板使用系统窗口层级，不跨所有桌面空间显示。
- 邮件 HTML 经过清洗后显示；外部品牌页面与文件操作通过主进程受限入口处理。

## 本地数据

首个窗口创建前，应用显式设置 `userData`：

- macOS：`~/Library/Application Support/mqmz-desktop/`
- Windows：`%LOCALAPPDATA%\mqmz-desktop\`
- 开发或特殊部署可用绝对路径环境变量 `MQMZ_DATA_DIR` 覆盖。

本地数据包括设置、宠物档案、待办、提醒、置物架、剪贴板、截图设置、智能体会话、邮件缓存、歌词缓存、更新安装包与备份。原始文件默认保留原处，置物架只保存引用。

邮箱与第三方服务凭据优先使用 Electron `safeStorage`，对应 macOS Keychain 与 Windows DPAPI；不可用时停止相关认证，不写入明文。其他本地文件不等同于加密存储。

自动备份位于 `snapshots/`，采用 ZIP 与 `manifest.json`，默认保留最近 7 份；凭据、引擎和运行期文件不纳入备份。恢复先进入待恢复目录，重启后替换，并保留一份回滚数据。

## 联网边界

日常动画、提醒、待办、置物架、剪贴板、截图、文件转换和已安装引擎不调用模型，也不自动上传内容。以下能力仅在用户配置或主动操作时联网：

- 邮箱 IMAP / SMTP；
- BYOK 智能体对话与工具调用；
- 宠物图像生成及模型额度查询；
- 在线歌词、封面和专辑信息；
- 技能包下载与应用更新。

具体服务与发送内容见 [PRIVACY-POLICY.md](PRIVACY-POLICY.md)。客户端不包含服务端管理凭据；身份、归属与限流由服务端负责。

## 语音任务

语音入口在 Windows 使用 `Alt+Shift+V`、macOS 使用 `Option+Shift+V` 开始/结束录音（Electron 的 `Alt` 在 macOS 映射为 Option）。设置页支持按住至少两个修饰键并按字母、数字或 F1–F12 自定义组合；按键时逐步显示组合，满足条件即临时检测注册并释放，保存时再次注册；失败保留原快捷键并提示冲突，成功后保存并释放原组合。设置页显示实际注册失败状态，注册成功不代表不会覆盖其他应用的局部快捷键，也会在说话后检测到约 2.5 秒静音时结束。录音时显示思考姿态与持续更新的识别文字；提交任务后恢复默认姿态，处理提示持续至任务完成或失败；其他提示可暂时覆盖，消失后恢复，任务结果到达时立即覆盖当前提示。`src/renderer/voice-recorder.ts` 采集单声道音频，`src/main/voice-whisper.ts` 调用本地 whisper.cpp CLI。支持多语言 base、small、medium、large-v3-turbo-q5_0 与 large-v3-turbo，共用一套识别链路。设置页可下载、校验、卸载及应用模型，下载过程显示实际进度。实时转写、最终提交文本和语音结果气泡通过已有 OpenCC 转为简体；仅转换字形，不翻译方言或修正识别错词。

模型独立存放于 `engines/whisper/models/<model-id>/ggml-<model-id>.bin`，按官方 SHA-1 校验；旧版 base 文件自动迁移。base 随安装包分发，新用户首次启动时校验并复制到数据目录后自动应用；卸载后不会再次自动安装，现有用户选择不变。下载采用独立网络会话和临时文件，完整校验后才发布为可用。卸载只删除该模型目录，卸载当前模型会清空选择；录音或执行语音任务期间不能切换或卸载。whisper-cli 随 macOS arm64 与 Windows x64 安装包分发，旧设置中的自选引擎路径仍兼容。模型目录可由用户选择，识别并校验支持的官方模型后以本地模型显示；应用后直接读取原文件，不复制或删除。音频临时文件在每次识别后清除。录音不上云；用户启动并结束语音输入后，最终文本自动发送给已配置的智能体供应商。

语音会话进入“未分组”，采用完全访问，语音轮次内跳过工具审批（包括消耗额度的媒体工具）；普通会话审批策略沿用原规则。有任务运行时拒绝新语音任务，不中断已有任务。完成或失败用气泡反馈，不自动打开智能体面板。增量预览使用最长 8 秒的滑动窗口，窗口每 6 秒移动并保留约 2 秒重叠；跨窗口文本通过重叠字符拼接，仅供预览，最终使用完整录音重新识别后提交。当前每次预览仍会启动 CLI 并重新加载模型，不是常驻推理服务；真实麦克风下的延迟、拼接效果、停顿阈值和准确率仍需实测；目前 macOS arm64 验证了中文合成音频的本地转写，Windows x64 待实机验证。

## 转换与打包

转换模块位于 `src/main/convert-*.ts`，资源清单位于 `src/shared/conversion-engines.ts`。qpdf 与 FFmpeg 按平台和架构放入 `extraResources`，安装后离线执行；原生 Node 依赖按目标平台核验，避免把其他架构二进制打入安装包。

构建入口与主要配置：

- [electron.vite.config.ts](../electron.vite.config.ts)
- [electron-builder.yml](../electron-builder.yml)
- [package.json](../package.json)
- [CONTRIBUTING.md](../CONTRIBUTING.md)

应用更新读取官方 `latest.json`，下载后校验 SHA-256，再由用户启动安装程序；不使用 Squirrel 式后台替换。

## 安全参考

- [Electron 安全建议](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage)
- [electron-vite](https://electron-vite.org/guide/)
- [electron-builder](https://www.electron.build/)

智能体可通过 `speech_status` 查询语音模型目录、大小、介绍、校验状态、当前选择和快捷键，通过 `speech_manage` 下载、检测、应用、卸载或打开本地引擎选择器。与设置页复用模型管理函数；`settings_update` 支持语音开关。`update_status` 查询真实更新状态，`update_manage` 执行检查、下载、取消与安装；智能体安装入口另行弹出退出确认，仍保留未保存内容检查。`settings_open` 可直达语音和关于页面。开机启动、状态提示气泡归入外观页，桌面入口已移除。
