<h1 align="center">LiteLoaderCC</h1>

<p align="center">
  <img src="docs/images/badge.jpg" alt="Claude你坏事做尽！😡" width="860">
</p>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a></p>

<p align="center">
  <img src="installer/src-tauri/icons/icon.png" alt="LiteLoaderCC" width="180" height="180">
</p>

<p align="center"><strong>给 Claude Desktop 装上插件，Fuck Claude！</strong></p>

<p align="center">
  <a href="#为什么做这个">为什么做这个</a> ·
  <a href="#claude-采集了什么">隐私调查</a> ·
  <a href="#安装">下载与使用</a> ·
  <a href="#插件">插件</a> ·
  <a href="#写一个插件">开发</a> ·
  <a href="#风险">风险</a>
</p>

<p align="center">
  <img src="docs/images/panel.png" alt="LiteLoaderCC 插件加载器首页：版本信息、插件开关与检查更新" width="860">
</p>
<p align="center"><sub>插件加载器首页 UI：版本、插件开关与检查更新</sub></p>

<p align="center">
  <img src="docs/images/installer.png" alt="LiteLoaderCC 安装器：Claude Desktop 注入开关与运行日志" width="520">
</p>
<p align="center"><sub>安装器 UI：一键注入 / 恢复，实时查看运行日志</sub></p>

## 为什么做这个

不多说了，Fuck Claude！

我写了 **LiteLoaderCC**，一个给 Claude Desktop 用的开源插件框架。我做的核心插件叫 [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.md)，把设备检查项和本机取值放到面板里。你也可以在这里管理自己的插件。

## Claude 采集了什么

![Windows 版 Claude Desktop 20.3155.1：一次抓包中服务端指定了 26 项检查；一次离线测试中组件向系统查询 153 次，生成含 136 个字段的报告。](docs/images/intro-evidence.svg)

最让我意外的是**键鼠计数**。服务端要求时，桌面端会在主窗口里数 5 秒，记下键盘和鼠标事件各发生了几次。这段代码只计次数，不读你打的字或鼠标坐标。[看代码分析](docs/desktop-privacy-guide.md#设备检查是什么)

机器标识、磁盘型号、监听中的 TCP 端口，也都出现在[离线测试](docs/device-check-umber-finch-conclusions.md#6-离线运行内层程序)里。想看某一项具体来自哪里，直接翻[三端字段清单](docs/field-reference.zh-CN.md)，不必安装任何东西。

**从视频过来的？** 画面上标的文件名和行号对应[拍摄时的仓库版本 `d826989`](https://github.com/LiteLoaderCC/LiteloaderCC/tree/d82698985b7819eb05f5b5c3f8cd050687759be4)。

## 安装

**[下载最新版](https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest)** · Windows / macOS（Apple 芯片） · [安装器说明](installer/README.md) · [使用前须知](#风险)

安装器是独立窗口，用来看安装状态和运行日志。平时看数据、管理插件，打开 Claude 里的面板就行。

<p align="center">
  <img src="docs/images/login.png" alt="Claude 登录页下方的「设置 LiteLoaderCC 插件」按钮" width="360">
</p>
<p align="center">登录页下方的 LiteLoaderCC 入口</p>

1. **打开面板。** 登录页点「设置 LiteLoaderCC 插件」。已经登录了，就在 Claude 设置里找「LiteLoaderCC」。
2. **查看检查项。** [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.md) 随安装器自带，左侧选 **Anti Check**，默认只展示原始值。这里看到的是本机取值，不是服务器的接收记录。
3. **关闭 Claude Code 的遥测。** 首次启动时会自动关闭使用统计、错误报告、满意度调查、`/feedback` 和其他非必要联网，自动更新和远程控制也会随之停用。这些设置写在 `~/.claude/settings.json`，可在「Claude Code 隐私」里逐项改回。恢复原版 Claude 不会撤销它们，不想保留请先在面板里关掉。
4. **管理插件。** 回到「LiteLoaderCC」看已加载的插件，点「检查更新」。新增、更新或停用插件后，完全退出再打开 Claude。

## 插件

| 插件 | 用途 |
| --- | --- |
| `liteloader-home` · 内置 | 登录页入口、插件面板、版本和更新、Claude Code 隐私开关 |
| [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.md) · 内置 | 查看设备检查项及原始值 |
| [Network Inspector](https://github.com/LiteLoaderCC/LiteloaderCC-NetworkInspector/blob/main/README.md) | 查看桌面端发出的网络请求 |
| [DevTools on F12](https://github.com/LiteLoaderCC/LiteloaderCC-Devtools/blob/main/README.md) | 按 F12 打开开发者工具 |

[浏览更多插件 →](https://github.com/LiteLoaderCC/plugin-list/blob/main/README.md)

## 写一个插件

想做自己的设置页？从[插件开发文档](loader/plugin-host/README.md)开始。插件宿主在 [`loader/`](loader/)，内置插件在 [`builtin-plugins/`](builtin-plugins/)，平台差异、构建和发布见[安装器说明](installer/README.md)。

## 风险

这是非官方项目，与 Anthropic 无关。安装器没有代码签名，会修改本地应用文件。插件拥有主进程权限，请只使用你信任的插件。修改上报内容可能违反服务条款，本项目不承诺防封。

## 许可证

[AGPL-3.0 + No-Claude Addendum](LICENSE)。`docs/`、`android/` 和 `lab/` 中为分析而引用的 Claude 代码片段版权归 Anthropic 所有，不在此许可范围内。Claude 是 Anthropic 的商标。

---

<p align="center"><strong>友情链接</strong> · <a href="https://linux.do/">LINUX DO</a></p>
