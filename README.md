<h1 align="center">LiteLoaderCC</h1>

<p align="center">
  <img src="docs/images/badge.jpg" alt="Claude你坏事做尽！😡" width="860">
</p>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md">English</a></p>

<p align="center">
  <img src="installer/src-tauri/icons/icon.png" alt="LiteLoaderCC" width="180" height="180">
</p>

<p align="center">
  <a href="https://trendshift.io/repositories/434630"><img src="https://trendshift.io/api/badge/trendshift/repositories/434630/daily?language=JavaScript" alt="Trendshift JavaScript 日榜第 3 名" width="250" height="55"></a>
  <a href="https://trendshift.io/repositories/434630"><img src="https://trendshift.io/api/badge/trendshift/repositories/434630/daily" alt="Trendshift 全站日榜第 17 名" width="250" height="55"></a>
</p>

<p align="center"><strong>给 Claude Desktop 装上插件，Fuck Claude！</strong></p>

<p align="center">📢 本项目作者的推特（X）账号是 <strong><a href="https://x.com/SuperWJZ">@SuperWJZ</a></strong>，不是 <a href="https://x.com/WildVariable01">@WildVariable01</a>，希望大家知道我才是作者。感谢所有帮忙传播和支持的朋友！(・ω・)ノ</p>

> [!IMPORTANT]
> **WJZ_P：感谢大家的传播与支持！(・ω・)ノ**
>
> | 时间（UTC+8） | 发生了什么 |
> | --- | --- |
> | 12 月 27 日 约 02:00 | 我在 [Linux Do](https://linux.do/t/topic/3436061) 发帖公开 `umber-finch` 的完整拆解 |
> | 12 月 27 日 中午 | [V2EX](https://www.v2ex.com/t/1267917)、[B站](https://www.bilibili.com/opus/1286375454288117800) 相继发布，大家开始扩散 |
> | 12 月 28 日 11:03 | 官方上传新版 **20.3155.2**，`umber-finch` **消失了** |
>
> **从发帖到模块消失，只过了约 33 小时。** 这到底是不是巧合呢？(¬‿¬)
>
> 现已确认：Claude 桌面端 **20.3155.2** 的 **Windows 和 macOS 版均已移除 `umber-finch` 设备检查模块**。官方安装包中不再包含 `umber-finch.bin`，`app.asar` 中的相关代码也已全部消失；Linux 版的 `app.asar` 中同样没有发现。
>
> **顺带说一下 Glistening Summit：** 针对最近外网热议的 `cai_glistening_summit`，我也拆了最新官方包。它确实出现在 `20.3155.2` 的随包网页代码里（`SendBrowserReport` 浏览器上报组件，随包副本中默认关闭），但在最新版 macOS `20.10192.0` / `20.10192.1` / `20.10767.0` 与 Windows `20.10192.0` / `20.10192.1` 的 `app.asar` / `ion-dist.asar` 中已经零命中。第三方 Sift 配置仍在。详见[披露报告](https://github.com/LiteLoaderCC/claude-risk-control-report)。
>
> **第三方 Sift 信标也还在，而且已经实机抓到。** 桌面端页面会从 `s-cdn.anthropic.com/js/s-122.js` 加载 Sift 脚本：登录页（`claude.ai/login`）先发一次 1×1 GIF 信标（实测 77 个参数，无 `ui`），登录后的新会话页再发一次（79 个参数，含明文账户 UUID `ui`）。两次都带着设备 UUID `uu`（来自 `__ssid` cookie）、会话哈希 `S`、`bk`，以及 `hc`/`fdm`（实测 14 线程 / 32 GB）、`sw`/`sh`（2560×1440）和 canvas/音频/WebGL/math/插件/MIME 指纹哈希；请求没有 `Cookie` 头，`uu` 直接拼在 URL 里。Anti Check 已加入「改写 Sift 浏览器上报」开关，可在信标发出前改写这些字段。抓包见[脱敏记录](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/evidence/sift/capture-2026-12-30.json)，字段与脚本分析见[披露报告](https://github.com/LiteLoaderCC/claude-risk-control-report)。
>
> 不过还是要提醒大家：现在下掉了，不代表以后不会再加回来，也可能换一种形式出现，其他数据上报也仍需留意。后续版本我会继续关注。( •̀ω•́ )✧
>
> 所以，升级到 20.3155.2 之后，再为了应对 `umber-finch` 下载本插件，意义已经不大了。不过既然你都看到这里了，**点个 Star ⭐ 再走吧！**(๑•̀ㅂ•́)و✧
>
> **完整证据：[20.3155.2 核验记录](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/evidence/umber-finch/20.3155.2/verification.json)** · [Claude 风控上报披露报告](https://github.com/LiteLoaderCC/claude-risk-control-report) · [umber-finch 原始证据](https://github.com/LiteLoaderCC/claude-risk-control-report/tree/main/evidence/umber-finch)

<p align="center">
  <a href="#为什么做这个">为什么做这个</a> ·
  <a href="#claude-采集了什么">隐私调查</a> ·
  <a href="https://github.com/LiteLoaderCC/claude-risk-control-report">风控披露报告</a> ·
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

主播我在今年的七月份左右准备购买A/订阅，一登上去告诉我说我的账号24年就被封了，接着我把账号删除，然后重新注册，没想到注册上了，就一直用了下来。

结果这个五个月的Ultra号在12月16日被封了，当时是晚上八点多，我还在debug代码呢，突然输入框就被锁定了，告诉我organization is on hold什么的，后面去申诉也不给解封。我气不过，第二天又注册了个pro的，只活了三天，走谷歌退款也不给我退。。。A/你不是人啊！为了你，我要搓一个插件框架+对应插件来反检测:😡！

所以我写了 **LiteLoaderCC**，一个给 Claude Desktop 用的开源插件框架。我做的核心插件叫 [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.md)，把设备检查项和本机取值放到面板里。你也可以在这里管理自己的插件。

<p align="center">
  <img src="docs/images/大肥鱼玩弄Claude.webp" alt="大肥鱼玩弄 Claude：蓝发女仆抱着橙发小人，摆弄它的双手" width="288">
</p>
<p align="center"><sub>大肥鱼玩弄 Claude：本项目由 DeepSeek 指挥 Opus 开发 (¬‿¬)</sub></p>

## 相关技术贴

### [B站专栏](https://www.bilibili.com/opus/1286375454288117800)
### [V2ex](https://www.v2ex.com/t/1267917)
### [Linux Do](https://linux.do/t/topic/3436061)

有兴趣详细了解的可以看⬆️的帖子

## Claude 采集了什么

![Windows 版 Claude Desktop 20.3155.1：一次抓包中服务端指定了 26 项检查；一次离线测试中组件向系统查询 153 次，生成含 136 个字段的报告。](docs/images/intro-evidence.svg)

### 从数据上能看到，A/有做一些比较丧心病狂的数据上报：
* 5s内键鼠计数
我猜A÷搞这个是用来检测是否为真人登录，为0的话号池的概率就比较大这样？

* 是否使用了Clash

还有一个很好玩的点，当Claude检测到你监听了本地的7890端口时，就会在上报数据里给你加个“Clash”标记，因为Clash等许多代理软件的默认监听端口就是7890(我用的NekoBox，也是7890)，所以如果你恰好用了这类默认端口为7890的代理，并且没有改监听端口的话，恭喜你，A÷就会把你标记为使用了代理的用户！😡

一些大家之前都猜测过，现在我实锤了的上报字段：

* 时区（d21）
* 系统区域格式设置（locale）（d18）
* 国家代码（d19）
* 首选系统语言列表（d20，最多 4 个）

**从视频过来的？** 画面上标的文件名和行号对应[拍摄时的仓库版本 `d826989`](https://github.com/LiteLoaderCC/LiteloaderCC/tree/d82698985b7819eb05f5b5c3f8cd050687759be4)。

## 安装

**[下载最新版](https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest)** · Windows / macOS（Intel 和 Apple 芯片） / Linux（Ubuntu、Debian） · [安装器说明](installer/README.md) · [使用前须知](#风险)

安装器是独立窗口，用来看安装状态和运行日志。平时看数据、管理插件，打开 Claude 里的面板就行。

<p align="center">
  <img src="docs/images/login.png" alt="Claude 登录页下方的「设置 LiteLoaderCC 插件」按钮" width="420">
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
| [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.md) · 内置 | 查看设备检查项及原始值，支持改写 Sift 浏览器上报 |
| [Network Inspector](https://github.com/LiteLoaderCC/LiteloaderCC-NetworkInspector/blob/main/README.md) | 查看桌面端发出的网络请求 |
| [DevTools on F12](https://github.com/LiteLoaderCC/LiteloaderCC-Devtools/blob/main/README.md) | 按 F12 打开开发者工具 |

[浏览更多插件 →](https://github.com/LiteLoaderCC/plugin-list/blob/main/README.md)

## 写一个插件

想做自己的设置页？从[插件开发文档](loader/plugin-host/README.md)开始。插件宿主在 [`loader/`](loader/)，内置插件在 [`builtin-plugins/`](builtin-plugins/)，平台差异、构建和发布见[安装器说明](installer/README.md)。

## 更新：适配 Sift 浏览器上报（v1.3.5）

最新版 **LiteLoaderCC v1.3.5** 内置的 **Anti Check 1.12.0** 已适配 Sift 风控上报：提供「改写 Sift 浏览器上报」独立开关（默认关闭），可逐项改写 Sift 1×1 GIF 信标里的 38 个设备/环境字段（设备 UUID、CPU/内存、屏幕/窗口、时区/语言、Canvas/音频/WebGL/数学/插件/MIME 哈希等），并与随机配置配套轮换 `__ssid` cookie。

> [!WARNING]
> **尚未经过严格测试，请谨慎使用。** Sift 是第三方反欺诈/风控服务，改写其上报字段可能触发额外验证、限制或账号风险，也可能违反服务条款；本项目不保证绕过检测或防封。该功能只改写客户端发出的 1×1 GIF 信标参数，不覆盖服务端事件、账号/会话字段（`ui`、`S` 等）与平台锚点字段。是否开启请自行评估并承担风险。

## 风险

这是非官方项目，与 Anthropic 无关。安装器会修改本地应用文件。Windows 版未签名，macOS 版使用临时签名（ad hoc），未经 Apple 公证，Linux 版未签名。插件拥有主进程权限，请只使用你信任的插件。修改上报内容可能违反服务条款，本项目不承诺防封。

## 许可证

[AGPL-3.0 + No-Claude Addendum](LICENSE)。`docs/`、`android/` 和 `lab/` 中为分析而引用的 Claude 代码片段版权归 Anthropic 所有，不在此许可范围内。Claude 是 Anthropic 的商标。

---

<p align="center"><strong>友情链接</strong> · <a href="https://linux.do/">LINUX DO</a></p>

## 千言万语，归成一句：

<p align="center">
  <img src="docs/images/Fxxx%20Claude.jpg" alt="无语子" width="100%">
</p>


