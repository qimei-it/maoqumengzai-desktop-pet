# 技术架构

适用版本：1.0.11。本文描述当前代码结构，不代表未列出的功能已经完成跨平台验收。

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
