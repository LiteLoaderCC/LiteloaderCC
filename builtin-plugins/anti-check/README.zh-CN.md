<h1 align="center">anti-check</h1>

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

<p align="center">
  <img src="../../docs/images/anti-check-mark.svg" width="180" height="180" alt="anti-check">
</p>

<p align="center"><strong>Claude 在查我的电脑，我也要看它查了什么。</strong></p>

<p align="center">
  <a href="#为什么写这个插件">为什么写</a> ·
  <a href="#打开面板">打开面板</a> ·
  <a href="#读懂原样值">读懂原样值</a> ·
  <a href="#查看证据">查看证据</a> ·
  <a href="../../README.zh-CN.md">回到 LiteLoaderCC</a>
</p>

## 为什么写这个插件

显卡驱动、主板型号、电脑开了多久……我本来只想问 Claude 一个编程问题，没想到它对我的电脑也有这么多问题。

最让我火大的是 **`umber-finch`**。在我分析的 Windows 版本里，一部分设备检查代码加密存放在本机，密钥由服务端提供。想弄清它在查什么，我还得先把这段代码单独跑一遍。

**Fuck Claude!** 我想把这些检查项摆到用户眼前。

所以我给 [LiteLoaderCC](../../README.zh-CN.md) 写了 **anti-check**。加载器负责管理插件，anti-check 负责展示设备检查项和本机取值。插件列表里找 `anti-check`，设置里写的 **Anti-block** 是它的功能开关。只看原始值，保持默认设置就行。

## 打开面板

<table>
  <tr>
    <td width="40%"><img src="../../docs/images/login.png" alt="登录页的设置 LiteLoaderCC 插件入口"></td>
    <td width="60%"><img src="../../docs/images/panel.png" alt="LiteLoaderCC 面板左侧，盾牌图标旁是 anti-check"></td>
  </tr>
  <tr>
    <td align="center">① 登录页就有插件入口</td>
    <td align="center">② 左侧找到盾牌图标和 anti-check</td>
  </tr>
</table>

1. **进入 LiteLoaderCC。** 在登录页点「设置 LiteLoaderCC 插件」，或在 Claude 的设置里打开「LiteLoaderCC」。
2. **点左侧的 anti-check。** 它是框架自带的插件，不用另外下载。
3. **先看「桌面端设备检查」。** 挑一条你熟悉的信息，例如系统版本，和电脑设置里的版本号对照一下。

## 读懂原样值

| 你在面板里看到的 | 它是什么意思 |
| --- | --- |
| 原样 | 这一项保留本机的取值。旁边的只读框用来显示观察到的值。 |
| 尚未观察到原样值 | 插件还没看到这一项的取值。先留空，别把它当成数字 0。 |
| Umber Finch 模块 | 桌面端设备检查组件相关的信息。 |
| Claude Code CLI | 命令行端的单独分区。比如 CPU 和内存，使用事件里记录的是进程用量。 |

**发截图前，先遮住用户名、完整路径和机器标识。** 面板里能看到的是真实的本机信息。

## 查看证据

![一次抓包中服务端指定 26 项检查；另一次离线运行中程序发起 153 次系统查询，生成 136 个报告字段。](../../docs/images/intro-evidence.svg)

我在一次抓包里看到，服务器指定了 **26 项检查**。把同一版本的检查组件单独跑一遍，它向本机系统查询了 **153 次**，最后生成一份包含 **136 个字段**的报告。图里的 153 数的是本机查询次数。

[三端字段清单](../../docs/field-reference.zh-CN.md) · [桌面端隐私图解](../../docs/desktop-privacy-guide.md) · [插件界面文案](renderer.js) · [项目首页](../../README.zh-CN.md)
