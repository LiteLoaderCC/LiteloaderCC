# Claude Android 静态调查

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

[返回 LiteLoaderCC](../README.zh-CN.md) · [**隐私图解（推荐先看）**](PRIVACY-GUIDE.md) · [阅读 1.261218.19 的完整调研报告](REPORT-1.261218.19.md) · [三端字段清单](../docs/field-reference.zh-CN.md)

本目录独立于桌面端加载器。版本目录仅保存在本机，包含手机提取的 APK、原始 REA 记录和补充检查。Git 忽略版本目录，单独检出仓库时不会取得这些文件。

## 校验归档

本地样本位于 `claude-android-1.261218.19/apk/`，扫描结果位于同版本的 `scan/`。有完整归档时，在本目录运行以下命令可复核报告及样本的 SHA-256。

```sh
shasum -a 256 -c SHA256SUMS
```

比对基准与文件保存在同一台机器上，可检出内容变化，不能独立证明归档时间或提供第三方背书。
