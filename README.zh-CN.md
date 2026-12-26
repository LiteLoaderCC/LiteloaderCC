<h1 align="center">LiteLoaderCC</h1>

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

<p align="center">
  <img src="installer/src-tauri/icons/icon.png" alt="LiteLoaderCC" width="180" height="180">
</p>

<p align="center"><strong>给 Claude Desktop 装上插件，把设备检查摆到明面上。</strong></p>

<p align="center">
  <a href="#为什么做这个">为什么做这个</a> ·
  <a href="#claude-采集了什么">隐私调查</a> ·
  <a href="#安装">下载与使用</a> ·
  <a href="#插件">插件</a> ·
  <a href="#写一个插件">开发</a> ·
  <a href="#风险">风险</a>
</p>

## 为什么做这个

我装了个 AI 助手，为什么它要查我的主板型号、显卡驱动，甚至我在窗口里敲了几次键盘？

我在 Claude Desktop 里找到了[五条上报途径](docs/desktop-privacy-guide.md#五种上报通道)。最让我火大的是那套叫 **`umber-finch`** 的设备检查：它把一部分采集逻辑放在本地加密文件里，密钥由服务端下发。我翻遍了这个版本的设置，也没找到能单独关掉它的地方。

**Fuck Claude!** 想知道自己的电脑被查了什么，凭什么还得先学会读代码？

所以我写了 **LiteLoaderCC**，一个给 Claude Desktop 用的开源插件框架。我做的核心插件叫 [`anti-check`](https://github.com/LiteLoaderCC/LiteloaderCC-anti-check/blob/main/README.zh-CN.md)，把设备检查项和本机取值放到面板里。你也可以在这里管理自己的插件。

## Claude 采集了什么

![Windows 版 Claude Desktop 20.3155.1：一次抓包中服务端指定了 26 项检查；一次离线测试中组件向系统查询 153 次，生成含 136 个字段的报告。](docs/images/intro-evidence.svg)

最让我意外的是**键鼠计数**。服务端要求时，桌面端会在主窗口里数 5 秒，记下键盘和鼠标事件各发生了几次。这段代码只计次数，不读你打的字或鼠标坐标。[看代码分析](docs/desktop-privacy-guide.md#设备检查是什么)

机器标识、磁盘型号、监听中的 TCP 端口，也都出现在[离线测试](docs/device-check-umber-finch-conclusions.md#6-离线运行内层程序)里。想看某一项具体来自哪里，直接翻[三端字段清单](docs/field-reference.zh-CN.md)，不必安装任何东西。

**从视频过来的？** 画面上标的文件名和行号对应[拍摄时的仓库版本 `d826989`](https://github.com/LiteLoaderCC/LiteloaderCC/tree/d82698985b7819eb05f5b5c3f8cd050687759be4)。

## 安装

**[下载最新版](https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest)** · Windows / macOS（Apple 芯片） · [安装器说明](installer/README.zh-CN.md) · [使用前须知](#风险)

安装器是独立窗口，用来看安装状态和运行日志。平时看数据、管理插件，打开 Claude 里的面板就行。

<table>
  <tr>
    <td width="40%"><img src="docs/images/login.png" alt="Claude 登录页下方的「设置 LiteLoaderCC 插件」按钮"></td>
    <td width="60%"><img src="docs/images/panel.png" alt="LiteLoaderCC 面板上方是运行环境版本，下方是已加载的插件"></td>
  </tr>
  <tr>
    <td align="center">① 登录前就能打开</td>
    <td align="center">② 在 Claude 里看版本、管理插件</td>
  </tr>
</table>

1. **打开面板。** 登录页点「设置 LiteLoaderCC 插件」。已经登录了，就在 Claude 设置里找「LiteLoaderCC」。
2. **查看检查项。** 把 [`anti-check`](https://github.com/LiteLoaderCC/LiteloaderCC-anti-check/blob/main/README.zh-CN.md) 放进插件目录后，左侧选 `anti-check`，默认只展示原始值。这里看到的是本机取值，不是服务器的接收记录。
3. **管理插件。** 回到「LiteLoaderCC」看已加载的插件，点「检查更新」。新增、更新或停用插件后，完全退出再打开 Claude。

## 插件

| 插件 | 用途 |
| --- | --- |
| `liteloader-home` · 内置 | 登录页入口、插件面板、版本和更新 |
| [`anti-check`](https://github.com/LiteLoaderCC/LiteloaderCC-anti-check/blob/main/README.zh-CN.md) | 查看设备检查项及原始值 |
| [`network-inspector`](https://github.com/LiteLoaderCC/LiteloaderCC-network-inspector/blob/main/README.zh-CN.md) | 查看桌面端发出的网络请求 |
| [`devtools-plugin`](https://github.com/LiteLoaderCC/LiteloaderCC-devtools/blob/main/README.zh-CN.md) | 按 F12 打开开发者工具 |

[浏览更多插件 →](https://github.com/LiteLoaderCC/plugin-list/blob/main/README.zh-CN.md)

## 写一个插件

想做自己的设置页？从[插件开发文档](loader/plugin-host/README.zh-CN.md)开始。插件宿主在 [`loader/`](loader/)，内置插件在 [`builtin-plugins/`](builtin-plugins/)，平台差异、构建和发布见[安装器说明](installer/README.zh-CN.md)。

## 风险

这是非官方项目，与 Anthropic 无关。安装器没有代码签名，会修改本地应用文件。插件拥有主进程权限，请只使用你信任的插件。修改上报内容可能违反服务条款，本项目不承诺防封。

## 许可证

[AGPL-3.0](LICENSE)。`docs/`、`android/` 和 `lab/` 中为分析而引用的 Claude 代码片段版权归 Anthropic 所有，不在此许可范围内。Claude 是 Anthropic 的商标。
