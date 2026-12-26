<h1 align="center">anti-check</h1>

<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center">
  <img src="../../docs/images/anti-check-mark.svg" width="180" height="180" alt="anti-check">
</p>

<p align="center"><strong>If Claude checks my computer, I want to see what it checks.</strong></p>

<p align="center">
  <a href="#why-i-wrote-this-plugin">Why I built it</a> ·
  <a href="#open-the-panel">Open the panel</a> ·
  <a href="#read-the-values">Read the values</a> ·
  <a href="#evidence">Evidence</a> ·
  <a href="../../README.md">Back to LiteLoaderCC</a>
</p>

## Why I wrote this plugin

My graphics driver, my motherboard, how long my computer has been running… I came to Claude with a programming question. It turns out Claude had a few questions about my computer, too.

What bothered me most was **`umber-finch`**. In the Windows version I examined, part of the device check code is stored locally in encrypted form. The server supplies the key. To see what the component actually queried, I had to run it separately.

**Fuck Claude!** I wanted those checks out in the open.

That's why I wrote **anti-check** for [LiteLoaderCC](../../README.md). The loader manages plugins. This plugin shows device checks and the values observed on your computer. **anti-check** is the name in the sidebar; **Anti-block** is a switch in its settings. Leave the defaults in place to view original values.

## Open the panel

<table>
  <tr>
    <td width="40%"><img src="../../docs/images/login.png" alt="Set up LiteLoaderCC plugins on the sign-in screen"></td>
    <td width="60%"><img src="../../docs/images/panel.png" alt="The shield icon next to anti-check in the LiteLoaderCC sidebar"></td>
  </tr>
  <tr>
    <td align="center">① Open the panel before signing in</td>
    <td align="center">② Look for the shield next to anti-check</td>
  </tr>
</table>

1. **Open LiteLoaderCC.** Choose **Set up LiteLoaderCC plugins** on the sign-in screen, or open **LiteLoaderCC** in Claude's settings.
2. **Select anti-check** in the sidebar. It comes with the framework, so there's nothing else to download.
3. **Start with Desktop device check.** Pick something familiar, such as your operating system version, and compare it with the version shown in your system settings.

## Read the values

| Label in the panel | Meaning |
| --- | --- |
| Passthrough | The original value is left unchanged. The read-only box shows what the plugin observed. |
| Real value not observed yet | The plugin hasn't seen a value for this item. A blank field doesn't mean zero. |
| Umber Finch module | Information about the desktop device check component. |
| Claude Code CLI | A separate section for the command line. CPU and memory figures in usage events describe the process's resource use. |

**Before sharing screenshots, hide usernames, full paths, and device identifiers.** The panel can display real values from your computer.

## Evidence

![One captured response requested 26 checks. A separate offline run made 153 local queries and produced 136 report fields.](../../docs/images/intro-evidence.en.svg)

In one captured response, the server requested **26 checks**. When I ran the same version of the component offline, it made **153 queries** to the local system and produced a report with **136 fields**. That's 153 local queries, not 153 network requests.

[Field guide](../../docs/field-reference.md) · [Desktop privacy guide (Chinese)](../../docs/desktop-privacy-guide.md) · [UI labels](renderer.js) · [LiteLoaderCC home](../../README.md)
