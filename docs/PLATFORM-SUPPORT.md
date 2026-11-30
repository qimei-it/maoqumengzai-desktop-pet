# 平台支持

更新日期：2026-11-30。适用版本：1.0.12。

## 支持目标

| 平台 | 架构 | 最低系统 | 当前状态 |
| --- | --- | --- | --- |
| macOS | Apple Silicon / arm64 | macOS 13 | 支持目标；已在 macOS 27.0.1 arm64 构建并运行，macOS 13 待实机验证 |
| Windows | x64 | Windows 10 22H2 | 支持目标；GitHub Actions 打包通过，Windows 实机与最低系统待验证 |
| Windows 11 | x64 | — | 与 Windows 10 22H2 同属支持目标，实机验证待补齐 |

不构建或承诺 macOS Intel、Windows ARM 或其他架构。构建成功不等于目标设备运行通过。

## 当前证据

- macOS arm64：1.0.12 DMG 已在本机构建并通过 `hdiutil verify`；开发构建已完成内置桌宠切换与名称检查。
- Windows x64：1.0.12 NSIS 安装包由 GitHub Actions 在 Windows 上构建，原生二进制检查、打包、校验和及资产上传通过。
- 两个安装包的 GitHub Release 资产大小与 SHA-256 已核对，见 [发布记录](RELEASES/V1.0.12.md)。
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
