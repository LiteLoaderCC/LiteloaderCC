<p align="center">
  <img src="docs/images/hero.png" alt="Claude 的设备检查，会问你的电脑 153 个问题。右侧是查询内容，取值已遮盖" width="100%">
</p>

<p align="center">
  <a href="https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest"><img src="https://img.shields.io/github/v/release/LiteLoaderCC/LiteloaderCC?style=for-the-badge&label=%E4%B8%8B%E8%BD%BD&color=e2623c" alt="下载最新版"></a>
  <img src="https://img.shields.io/badge/Windows%20%7C%20macOS-2b2523?style=for-the-badge" alt="Windows 和 macOS">
  <a href="LICENSE"><img src="https://img.shields.io/badge/AGPL--3.0-2b2523?style=for-the-badge" alt="AGPL-3.0 许可证"></a>
</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="#插件">插件</a> ·
  <a href="#claude-采集了什么">Claude 采集了什么</a> ·
  <a href="#写一个插件">写一个插件</a> ·
  <a href="#风险">风险</a>
</p>

你的显卡驱动、主板型号、TPM 公钥、正在监听的端口、hosts 有没有改过、5 秒内敲了几次键盘。这些都在 Claude 桌面端设备检查的查询范围里，而 App 里没有找到关闭它的个人开关。

**LiteLoaderCC 是 Claude Desktop 的插件加载器。** 它在 Claude 启动时接管入口，把你的插件装进主进程和页面，再交还给原应用。我们也拆开了 Claude 的桌面端、命令行和安卓版，把它们采集的数据[逐项列在下面](#claude-采集了什么)。

<table>
  <tr>
    <td width="60%"><img src="docs/images/panel.png" alt="LiteLoaderCC 面板：运行环境版本和插件列表"></td>
    <td width="40%"><img src="docs/images/login.png" alt="Claude 登录页上的 LiteLoaderCC 提示和插件入口"></td>
  </tr>
  <tr>
    <td align="center">在 Claude 里管理插件</td>
    <td align="center">没登录也能打开</td>
  </tr>
</table>

## 安装

1. 完全退出 Claude。
2. 从 [Releases](https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest) 下载安装器并运行。Windows 会请求管理员权限。
3. 打开开关，等日志显示完成，然后启动 Claude。

登录页出现“LiteLoaderCC 注入成功”就是装好了。想恢复原版，把开关关掉。

- 安装器没有代码签名，系统可能提示发布者未知。macOS 版目前只支持 Apple 芯片。
- Windows 上 Claude 更新后注入会失效，重新打开一次开关即可。
- macOS 可以修改原版（更新前要先关掉开关），也可以生成独立副本，区别见[安装器说明](installer/README.md#macos)。

## 插件

| 插件 | 作用 | 安装方式 |
|---|---|---|
| `liteloader-home` | 插件面板、登录页入口和背景、检查更新 | 内置，不能停用 |
| [`anti-check`](builtin-plugins/anti-check/README.md) | 查看设备检查各项的原始值，并可替换上报内容 | 内置，替换功能默认关闭 |
| [`network-inspector`](https://github.com/LiteLoaderCC/LiteloaderCC-network-inspector) | 记录 Claude 发出的网络请求 | 单独安装 |
| [`devtools-plugin`](https://github.com/LiteLoaderCC/LiteloaderCC-devtools) | 按 `F12` 打开 DevTools | 单独安装 |

更多插件见 [plugin-list](https://github.com/LiteLoaderCC/plugin-list)。把插件文件夹放进下面的目录，重启 Claude 就会加载：

- Windows：`%APPDATA%\LiteLoaderCC\plugins\`
- macOS：`~/Library/Application Support/LiteLoaderCC/plugins/`

> [!WARNING]
> `anti-check` 装好后只显示原始值，不改动上报内容。在它的设置页打开总开关后，才会生成一套随机配置并替换上报值。打开前请先看[风险](#风险)。

## Claude 采集了什么

> [!NOTE]
> 结论来自安装包代码分析，以及 Windows 上的一次抓包和离线运行。**代码会查，不等于你的电脑一定发过**：设备检查由服务端远程开关控制，只在账号登录模式下运行。服务端怎么使用这些数据，我们看不到。

### 桌面端：五条上报通道

| 通道 | 带了什么 | 能关吗 |
|---|---|---|
| 使用统计 | 账号和组织 ID、安装 ID、CPU 型号、内存、系统版本、应用占用 | 能，在 claude.ai 隐私设置里 |
| 网页性能 | 页面性能和错误，不录屏 | 能，同上 |
| 匿名故障记录 | 几类固定故障，用户 ID 写死为 `anonymous` | 没找到开关 |
| 错误与崩溃报告 | 错误堆栈、安装 ID、时区、分辨率、开机时间、CPU 和 GPU。崩溃时可能附带**未脱敏的内存快照** | 没找到开关 |
| 设备检查 | 见下面两节 | 没找到个人开关 |

统计的默认状态看 IP 所在国家：欧盟、英国、韩国等默认关，美国、台湾等默认开。

### 设备检查外层：约 38 个字段

代号 `umber-finch`。每次由服务端点名要哪些，那次抓包点了 26 项。

| 类别 | 字段 |
|---|---|
| 系统 | 系统版本和构建号、架构、语言、地区、时区 |
| 硬件 | CPU 型号和核数、内存、GPU 厂商、设备 ID 和驱动、显示器参数、BIOS 厂商和型号、主目录所在磁盘容量 |
| 状态 | 开机时长、电池、空闲时长分档、是否锁屏、是否远程会话 |
| 操作 | 5 秒内键盘和鼠标事件的**次数**，不含按键内容和鼠标位置 |
| 应用 | 安装渠道、是否管理员、是否开机自启、版本发布了多久、启动耗时 |
| 调试 | DevTools 和 inspector 状态、是否关闭 GPU 加速、数据目录是否被改过 |
| 网络 | 系统代理解析结果、是否存在非公共根证书 |
| 身份 | 硬件密钥签名、本地随机值、数据目录完整路径（可能含系统用户名） |

其中一部分直接上报，一部分先交给加密程序处理。

### 设备检查内层：153 次原生查询

真正的检查藏在加密的 `umber-finch.bin` 里，密钥由服务端下发。我们解开了 Windows 20.3155.1 版本并离线运行：它向系统查询了 **153 次**，生成一份 **136 个字段**的报告，加密后只有服务端能解。

| 类别 | 查什么 |
|---|---|
| 机器标识 | MachineGuid、SQM MachineId、TPM 背书公钥和存储根公钥、硬件配置文件 GUID、Windows 产品 ID、安装日期、开机 ID |
| 硬件细节 | CPU 修订号、处理器拓扑、GPU 驱动、磁盘型号、主板和 BIOS、固件表、显示器、音频设备 |
| 调试器 | 是否有远程调试器、多类系统信息、进程命令行 |
| 注入和 Hook | 枚举已加载模块，比对 Frida、MinHook、EasyHook、Detours、Dobby、libsubstrate、ellekit |
| 沙箱和重定向 | Sandboxie、proxychains、Proxifier、faketime |
| 启动参数 | `no_sandbox`、`headless`、`proxy_server`、`user_data_dir`、`ELECTRON_RUN_AS_NODE` 等 |
| 虚拟机和云主机 | VMware、VirtualBox、QEMU、Parallels、Xen、AWS、GCE、Azure |
| 系统安全 | Secure Boot、TPM、BitLocker、Defender 各项状态、代码完整性策略、测试签名、第三方安全服务 |
| 系统许可 | Windows 激活、KMS、开发者模式、Insider |
| 网络 | 网卡和 IP 表、**正在监听的 TCP 端口**、DNS、NTP |
| 代理软件 | 按端口猜测。监听 `7890` 就会标成 `clash`，不管实际是什么程序 |
| hosts 改写 | Anthropic、Claude、Cloudflare、Sentry、Datadog、Statsig、Stripe 的域名 |
| 远程访问和域 | RDP、sshd、域或 AAD 加入信息 |
| 用户和会话 | 会话类型、用户名和管理员名、环境变量 |

已执行的查询里，没有看到读取聊天正文、按键内容或鼠标位置。离线运行用的是测试进程，所以这张表说明它**会查什么**，不代表真实 Claude 报告了什么值。

### 命令行：Claude Code

| 数据 | 内容 | 能关吗 |
|---|---|---|
| 每次模型请求 | 设备 ID、账号 ID、会话 ID、**工作目录完整路径**、系统版本、shell | 不能 |
| 登录邮箱 | 用账号登录时，写进发给模型的上下文 | 不能 |
| git 状态 | 分支、git 用户名、改动文件、最近 5 条提交 | 能，`CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS` |
| 使用事件 | 设备和账号 ID、订阅类型、终端、包管理器、内存和 CPU 占用、HEAD commit、仓库地址哈希 | 能，`DISABLE_TELEMETRY=1` |
| 中转地址 | 功能开关请求里带自定义地址的**域名原文** | 能，`DISABLE_TELEMETRY=1` |
| 中转软件 | 识别 LiteLLM、Helicone、Portkey、Kong 等，只报类型 | 能，`DISABLE_TELEMETRY=1` |

设置 `ANTHROPIC_BASE_URL` 不会关掉遥测，使用事件仍发往 `api.anthropic.com`。没有找到识别中国大陆用户、VPN 或 DNS 泄漏的代码。以上基于 2.1.308。

### 安卓版

| 数据 | 内容 |
|---|---|
| 反欺诈事件 | **Android ID 原值**、机型、运营商、当前页面名称、系统改动迹象，发给第三方公司 Sift，没登录也发 |
| 网络状态 | 可能上报是否开了 VPN、是否设了代理，不含代理地址 |
| 登录和购买 | 附带 Google Play 完整性证明 |
| 使用统计 | 消息只记长度和编号，不记内容。App 里没找到个人开关 |

没有发现读取已装应用列表、短信或广告 ID。

### 容易忽略的几处

- **没按发送也可能上传。** 输入框自动补全开启后，满 3 个字、停顿 0.3 秒就会发送输入框全文。Code 草稿约 1 秒同步一次，附件加入时就上传。这几条只在随应用附带的网页代码里核对过。
- **没有找到 WebRTC 泄漏或 DNS 泄漏检测**，三端都一样。
- **封号和地区限制由服务端决定**，客户端代码里看不到判断规则。

### 看图和看证据

| | 图解 | 完整分析 |
|---|---|---|
| 桌面端 | [隐私图解](docs/desktop-privacy-guide.md) | [代码分析](docs/claude-desktop-risk-control.md)、[设备检查全过程](docs/device-check-umber-finch-conclusions.md) |
| 命令行 | [三端对比图](docs/images/network-checks.svg) | [代码分析](docs/claude-code-risk-control.md) |
| 安卓版 | [隐私图解](android/PRIVACY-GUIDE.md) | [调研报告](android/REPORT-1.261218.19.md) |

## 写一个插件

一个文件夹，两个文件：

```json
{ "id": "hello", "name": "Hello", "version": "1.0.0", "main": "main.cjs", "renderer": "renderer.js" }
```

```js
// main.cjs，运行在 Claude 主进程
module.exports = (ctx) => {
  ctx.rpc.handle('ping', () => ({ ok: true }));
  ctx.onReady(() => ctx.log('ready'));
};
```

页面脚本 `renderer.js` 用 `claudePlugins.invoke('hello', 'ping')` 调用主进程，还可以注册自己的设置页。插件发布到 GitHub 并打上版本标签后，用户能在面板里直接更新。

完整接口和发布方法见[插件开发文档](loader/plugin-host/README.md)。

## 风险

- 这是非官方项目，与 Anthropic 没有关系。
- 它会修改 Claude 的程序文件。使用它，尤其是用 `anti-check` 替换上报值，可能违反 Anthropic 的服务条款，后果由你自己承担。
- **LiteLoaderCC 会不会被识别，我们不能确定。** 设备检查会查注入和 Hook 特征，已解开的部分没有看到针对它的规则，但没看到不等于没有。
- 本项目不保证账号安全，也不承诺防封。
- 插件拥有 Claude 主进程的全部权限，只安装你信任的插件。

## 参与开发

```
loader/            入口垫片和插件宿主
builtin-plugins/   内置插件，编译进安装器
installer/         Tauri v2 安装器
docs/  android/    隐私图解和分析报告
tests/             插件更新逻辑的测试
```

- 构建、部署形态和各平台细节见[安装器说明](installer/README.md)。
- 改动内置插件时要提高它的 `version`，否则已安装的用户收不到新文件。
- 发布安装器：修改 `installer/src-tauri/tauri.conf.json` 的 `version`，提交后推送同名标签（如 `v0.2.0`），GitHub Actions 会构建并创建 Release。

## 许可证

本项目以 [AGPL-3.0](LICENSE) 发布。`docs/`、`android/` 和 `lab/` 中为分析而引用的 Claude 代码片段版权归 Anthropic 所有，不在此许可范围内。Claude 是 Anthropic 的商标。
