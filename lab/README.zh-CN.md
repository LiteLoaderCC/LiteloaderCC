# lab — 本地实验场与归档

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

[返回 LiteLoaderCC](../README.zh-CN.md) · [三端字段清单](../docs/field-reference.zh-CN.md) · [安装器说明](../installer/README.zh-CN.md)

本目录记录 LiteLoaderCC 开发过程中的分析报告、Opus 5.6 任务脚本、运行日志与构建产物。

## 入库内容

- `reports/`：M2/M4/H1–H7/T2 等静态分析与实现报告
- `exp/umber-finch/`：设备检查（umber-finch）逆向的技术附录和中间文件
- `tools/`：解包/分析工具、Opus 任务调度脚本（API Key 已改为读取环境变量 `OPUS_API_KEY`，不包含任何密钥）
- `logs/`：Opus 批次运行输出与测试日志
- `dist/LiteLoaderCC-Installer.zip`：可直接分发的 Tauri 安装器便携包（约 59 MB，内含 `LiteLoaderCC-Installer.exe` 与 `resources/`）

## 本地保留、未入库（体积超出 GitHub 单文件 100 MB 限制）

| 目录 | 内容 | 约大小 |
| --- | --- | --- |
| `lab/runtime/` | Claude 沙箱测试副本（含已改 fuse 的 exe 与运行日志） | 1.2 GB |
| `lab/unpacked/` | 原版 `app.asar` 解包产物 | 393 MB |
| `lab/backup/orig-19.39161.4/` | 改造前原版 `claude.exe`、`app.asar` 与 ACL 导出 | 376 MB |
| `lab/build/` | 重打包 asar、Tauri target、依赖缓存 | 2.4 GB |
| `lab/dist/LiteLoaderCC-Installer/` | 解压后的便携目录（资源 asar 单文件 149 MB） | 216 MB |

需要原始二进制时请从本机备份取用；源码与安装器构建说明见仓库根目录与 `installer/README.zh-CN.md`。
