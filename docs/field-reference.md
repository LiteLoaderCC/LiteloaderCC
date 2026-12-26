# What does Claude collect?

<p align="center"><strong>English</strong> · <a href="field-reference.zh-CN.md">简体中文</a></p>

[Back to LiteLoaderCC](../README.en.md) · [Desktop](#desktop) · [CLI](#cli) · [Android](#android)

Three questions matter when reading this guide: Can the code read a value? Did the check run in a test? Did a particular device actually send the value? The evidence differs for each platform.

| Product | Evidence in this project |
| --- | --- |
| Claude Desktop | Code review of macOS 19.39161.7 and Windows 19.39161.4, plus a captured response and an offline run on Windows 20.3155.1 |
| Claude Code CLI | Static analysis of 2.1.308; string comparison only for 2.1.354 |
| Claude for Android | Static analysis of 1.261218.19, without a network capture |

## Desktop

| Channel | What it may include | User control found in the reviewed versions |
| --- | --- | --- |
| Usage analytics | Account, organization and installation IDs, CPU model, memory, OS version, and application resource usage | Analytics preference on claude.ai |
| Page performance | Timings and errors. The review found no screen recording in this channel. | Same preference |
| Anonymous fault reports | A few failures such as update errors, with the user ID set to `anonymous` | None found |
| Error and crash reports | Stack traces, installation ID, time zone, screen resolution, uptime, CPU and GPU information. A crash dump can include a memory snapshot. | None found |
| Device checks | System, hardware, activity and environment details listed below | No separate personal switch found |

### One captured response

The outer Windows component recognizes about 38 fields. The server specified **26 checks** in the captured response. The list can vary. Account type, server settings, and organization policies affect whether the check runs.

| Category | Examples from the code |
| --- | --- |
| System and preferences | OS version and build, architecture, language, region, and time zone |
| Hardware | CPU model and core count, RAM, GPU vendor, device ID and driver, display parameters, BIOS vendor and model, and capacity of the drive containing the home directory |
| Device state | Uptime, battery power, idle-time range, lock state, and remote session status |
| Input | When requested, a five-second count of keyboard and mouse events in the main window. This counter reads neither typed text nor pointer coordinates. |
| Application | Installation source, administrator privileges, launch at login, version, startup time, hardware acceleration, and developer tool status |
| Network and identity | Proxy resolution, certificate environment, hardware-backed signatures, local random values, and an application data path that can contain the OS username |

### One offline run

![One response requested 26 checks. A separate offline run made 153 local system queries and produced 136 report fields.](images/intro-evidence.en.svg)

The local `umber-finch.bin` file contains code blocks encrypted with AES-256-GCM. The server provides the key. In an isolated test process, the component issued **153 local system queries** and produced **136 report fields**. Neither number counts network requests or measures the amount of data sent by any individual user.

| Category | Queries observed offline |
| --- | --- |
| Device identifiers | Machine GUIDs, TPM public keys, hardware profile IDs, Windows product ID, install date, and boot identifier |
| Hardware | CPU topology, graphics drivers, disk models, motherboard, BIOS, firmware, displays, and audio devices |
| Runtime | Startup arguments, loaded modules, debugging state, and signs of virtualization or cloud hosting |
| System security | Secure Boot, disk encryption, security software, Windows licensing, and developer mode |
| Network and session | Network adapters, IP tables, listening TCP ports, DNS, time synchronization, proxy and name resolution, remote access, usernames, and environment variables |

In Chinese: [Illustrated overview](desktop-privacy-guide.md) · [Desktop analysis](claude-desktop-risk-control.md) · [Device check report](device-check-umber-finch-conclusions.md)

## CLI

Neither CLI sample contained a reference to `umber-finch` in the material reviewed. Claude Code has separate usage events. CPU and memory measurements there describe **process resource usage**, not the CPU model or installed RAM.

| Context | What the 2.1.308 code shows |
| --- | --- |
| Model requests | Device, account and session IDs, full working directory, OS version, and shell. Account sign-in can add the email address to model context. |
| Git context | Current branch, Git username, changed files, and recent commits |
| Usage events | Subscription type, terminal, package managers, process CPU and memory usage, current commit, and a hash of the remote repository address |
| Feature configuration | A custom service's domain name and gateway software type |

In Chinese: [Network comparison](images/network-checks.svg) · [CLI analysis](claude-code-risk-control.md)

## Android

The Android app has its own reporting channels. The reviewed version included the Android ID, model, carrier, current screen, and system state in events for Sift, a fraud prevention service. Other channels may report proxy or VPN status, purchase verification, and sign-in verification. The review found no chat text in the analytics and error reporting paths examined.

[Android review](../android/README.md) · [Illustrated guide (Chinese)](../android/PRIVACY-GUIDE.md) · [Full report (Chinese)](../android/REPORT-1.261218.19.md)

## Can text leave the computer before I press Send?

The [web code bundled with the desktop app (Chinese analysis)](claude-desktop-risk-control.md#还没按发送就可能上传网页代码) includes autocomplete and draft syncing. With autocomplete on, typing at least three characters and pausing for about 0.3 seconds can send the full contents of the input box. Code drafts may sync roughly once a second, and adding an attachment may start an upload. This finding comes from bundled code, not a separate test of the live website.
