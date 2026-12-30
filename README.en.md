<h1 align="center">LiteLoaderCC</h1>

<p align="center">
  <img src="docs/images/badge.en.jpg" alt="Claude, you've done nothing but evil! 😡" width="860">
</p>

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <img src="installer/src-tauri/icons/icon.png" alt="LiteLoaderCC" width="180" height="180">
</p>

<p align="center">
  <a href="https://trendshift.io/repositories/434630"><img src="https://trendshift.io/api/badge/trendshift/repositories/434630/daily?language=JavaScript" alt="Trendshift: #3 JavaScript repository of the day" width="250" height="55"></a>
  <a href="https://trendshift.io/repositories/434630"><img src="https://trendshift.io/api/badge/trendshift/repositories/434630/daily" alt="Trendshift: #17 repository of the day" width="250" height="55"></a>
</p>

<p align="center"><strong>Plugins for Claude Desktop. Fuck Claude!</strong></p>

<p align="center">📢 I'm the author of this project, and my X (Twitter) account is <strong><a href="https://x.com/SuperWJZ">@SuperWJZ</a></strong>, not <a href="https://x.com/WildVariable01">@WildVariable01</a>. I just want everyone to know who the author is. Thank you to everyone who helped spread the word and supported this project! (・ω・)ノ</p>

> [!IMPORTANT]
> **WJZ_P: Thank you all for your support and for spreading the word! (・ω・)ノ**
>
> | Time (UTC+8) | What happened |
> | --- | --- |
> | Dec 27, around 02:00 | I published my full breakdown of `umber-finch` on [LINUX DO](https://linux.do/t/topic/3436061) |
> | Dec 27, midday | It went up on [V2EX](https://www.v2ex.com/t/1267917) and [Bilibili](https://www.bilibili.com/opus/1286375454288117800), and people began spreading the word |
> | Dec 28, 11:03 | Anthropic uploaded **20.3155.2**, and `umber-finch` was **gone** |
>
> **From my post to its disappearance: about 33 hours.** Now, could that really be a coincidence? (¬‿¬)
>
> It's confirmed: Claude Desktop **20.3155.2** has **removed the `umber-finch` device-check module on both Windows and macOS**. The official packages no longer include `umber-finch.bin`, and all related code is gone from `app.asar`. None was found in the Linux build's `app.asar` either.
>
> **A note on Glistening Summit:** after the recent buzz about `cai_glistening_summit`, I also tore down the latest official packages. It was indeed present in the bundled web code of `20.3155.2` (the `SendBrowserReport` browser-report component, switched off in the shipped copy), but it now has zero hits in `app.asar` / `ion-dist.asar` from the latest macOS `20.10192.0` / `20.10192.1` / `20.10767.0` and Windows `20.10192.0` / `20.10192.1` packages. Third-party Sift configuration remains. See the [disclosure report](https://github.com/LiteLoaderCC/claude-risk-control-report).
>
> **The third-party Sift beacon is also still there, and I have now captured it live.** Desktop pages load the Sift script from `s-cdn.anthropic.com/js/s-122.js`: the login page (`claude.ai/login`) sends a 1×1 GIF beacon (77 parameters observed, no `ui`), and a new session page after sign-in sends another (79 parameters, now including the plaintext account UUID `ui`). Both carry the device UUID `uu` (from the `__ssid` cookie), session hash `S`, `bk`, `hc`/`fdm` (14 threads / 32 GB observed), `sw`/`sh` (2560×1440), and canvas/audio/WebGL/math/plugins/MIME fingerprint hashes; neither request carried a `Cookie` header, because `uu` is placed directly in the URL. Anti Check now has a **Rewrite Sift browser beacons** switch that replaces these fields before the beacon leaves. See the [sanitized capture](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/evidence/sift/capture-2026-12-30.json) and the [disclosure report](https://github.com/LiteLoaderCC/claude-risk-control-report).
>
> A word of caution, though: it's gone for now, but it could return in a future release, possibly in another form. Other data reporting still deserves attention too. I'll keep following new versions. ( •̀ω•́ )✧
>
> So once you're on 20.3155.2, there's not much point in downloading this plugin just to deal with `umber-finch`. But since you've read this far, **how about leaving a Star ⭐ before you go?** (๑•̀ㅂ•́)و✧
>
> **Full evidence: [20.3155.2 verification record](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/evidence/umber-finch/20.3155.2/verification.json)** · [Claude risk-control disclosure report](https://github.com/LiteLoaderCC/claude-risk-control-report) · [umber-finch raw evidence](https://github.com/LiteLoaderCC/claude-risk-control-report/tree/main/evidence/umber-finch)

<p align="center">
  <a href="#why-i-built-this">Why I built this</a> ·
  <a href="#what-claude-checks">Privacy findings</a> ·
  <a href="https://github.com/LiteLoaderCC/claude-risk-control-report">Disclosure report</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#plugins">Plugins</a> ·
  <a href="#build-a-plugin">Developers</a> ·
  <a href="#before-you-install">Risks</a>
</p>

> [!WARNING]
> **🪙 Promo time (yes, I get paid): community coins**
>
> My account got banned and my appeal went nowhere (╯°□°)╯︵ ┻━┻ so I built LiteLoaderCC. Then a lot of you showed up: filing issues, spreading the word, and even launching coins named after the project Σ(°△°|||)
>
> The creator of Liteloader CC asked if I'd list it here. It had the highest trading volume of the similar coins I found at the time, so I did. Then someone launched SUMMIT and set me as a fee recipient too, so here they both are! I'm just an ordinary open-source dev who'd like to earn a little from my work (〃▽〃)
>
> **Now the serious part (｀・ω・´)ゞ**
>
> - 🙅 **I didn't make any of these coins!** I can't control their prices, and the software works exactly the same without them.
> - 💰 **You trade, I get paid!** The creator of Liteloader CC gave me 100% of the creator fees, and I collect creator fees from SUMMIT too, so I'm not neutral. Don't take this as advice to buy (¬‿¬)
> - 📉 **It could be dumped or go to zero at any time!** High volume doesn't mean safe, and coins like this can vanish within a day. If you can't afford to lose it, just watch (＞﹏＜)
> - 🧊 **You may not be able to sell!** Coins like these are often so thinly traded that a few sellers can wipe out the price. The market cap on the page is not money you can actually get (´-﹏-`；)
> - 🔍 **Being listed here is not an endorsement!** I haven't vetted the creators or who holds the supply. Copycats are common, and I will never DM you to buy a coin or ask for your seed phrase (｀へ´)
>
> **You don't need a coin to fight back!** Turn off telemetry, see what Claude checks on your machine, file an issue, or tell a friend. Any of those helps more than buying (๑•̀ㅂ•́)و✧ **Fuck Claude!**
>
> | Icon | pump.fun link |
> | :---: | :--- |
> | <a href="https://pump.fun/coin/448BLauyZz8SxTw9g2SofnC1aVNq63JiNeKjajqppump"><img src="docs/images/community-coin.png" alt="Icon of the community coin Liteloader CC" width="56"></a> | **Liteloader CC**<br>[https://pump.fun/coin/448BLauyZz8SxTw9g2SofnC1aVNq63JiNeKjajqppump](https://pump.fun/coin/448BLauyZz8SxTw9g2SofnC1aVNq63JiNeKjajqppump) |
> | <a href="https://pump.fun/coin/BrNxH7JUjbqFkWeZKCtEvDHVCiaES8dK8Y97MgUjpump"><img src="docs/images/community-coin-summit.png" alt="Icon of the community coin Glistening Summit (SUMMIT)" width="56"></a> | **Glistening Summit (SUMMIT)**<br>[https://pump.fun/coin/BrNxH7JUjbqFkWeZKCtEvDHVCiaES8dK8Y97MgUjpump](https://pump.fun/coin/BrNxH7JUjbqFkWeZKCtEvDHVCiaES8dK8Y97MgUjpump) |
>
> <sub>Not investment advice. Follow the laws where you live.</sub>

<p align="center">
  <img src="docs/images/panel.png" alt="LiteLoaderCC plugin loader home: versions, plugin switches and update checks" width="860">
</p>
<p align="center"><sub>Plugin loader home UI: versions, plugin switches and update checks</sub></p>

<p align="center">
  <img src="docs/images/installer.png" alt="LiteLoaderCC installer: Claude Desktop injection switch and live logs" width="520">
</p>
<p align="center"><sub>Installer UI: one-click injection / restore with live logs</sub></p>

## Why I built this

Long story short: Fuck Claude!

Around July this year, I went to buy a Claude subscription. When I signed in, I was told my account had been banned back in 2024. I deleted it and signed up again. To my surprise, that worked, so I kept using it.

Then on December 16, after five months on the Ultra plan, that account was banned too. It was a little after 8 p.m. and I was in the middle of debugging when the input box suddenly locked and said something like "organization is on hold". I appealed, but they wouldn't lift the ban. I was so angry that I signed up for a new Pro account the next day. It lasted three days, and I couldn't get a refund through Google either. Anthropic, you're heartless! So just for you, I'm building a plugin framework and an anti-detection plugin to go with it 😡!

That's why I wrote **LiteLoaderCC**, an open-source plugin framework for Claude Desktop. Its core [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.en.md) plugin shows the checks and the values observed locally. You can manage your own plugins in the same panel.

<p align="center">
  <img src="docs/images/大肥鱼玩弄Claude.webp" alt="The big fat fish toys with Claude: a blue-haired maid holds a small orange-haired doll and plays with its hands" width="288">
</p>
<p align="center"><sub>The big fat fish toys with Claude: DeepSeek gives the orders, Opus writes the code (¬‿¬)</sub></p>

## Technical write-ups

### [Bilibili article (Chinese)](https://www.bilibili.com/opus/1286375454288117800)
### [V2EX (Chinese)](https://www.v2ex.com/t/1267917)
### [LINUX DO (Chinese)](https://linux.do/t/topic/3436061)

See the posts above ⬆️ for the details.

## What Claude checks

![Claude Desktop 20.3155.1 for Windows: one captured response requested 26 checks. In a separate offline run, 153 local queries produced a report with 136 fields.](docs/images/intro-evidence.en.svg)

### The data shows Anthropic collecting some pretty outrageous things:
* Keyboard and mouse event counts over 5 seconds

My guess is that this checks whether a real person is signing in. If the count is 0, the account is more likely to be part of an account pool?

* Whether you use Clash

Here's a fun one. If Claude sees that something on your computer is listening on port 7890, it adds a "Clash" label to the report. That's because 7890 is the default port for Clash and many other proxy apps. (I use NekoBox, which is also on 7890.) So if your proxy app uses 7890 by default and you never changed it, congratulations: Anthropic will label you as a proxy user! 😡

Some reported fields people had long suspected, which I can now confirm:

* Time zone (d21)
* System regional format, or locale (d18)
* Country code (d19)
* Preferred system languages (d20, up to 4)

**Coming from the video?** The filenames and line numbers on screen refer to [commit `d826989`](https://github.com/LiteLoaderCC/LiteloaderCC/tree/d82698985b7819eb05f5b5c3f8cd050687759be4).

## Get started

**[Download the latest release](https://github.com/LiteLoaderCC/LiteloaderCC/releases/latest)** · Windows, macOS (Intel and Apple silicon), and Linux (Ubuntu, Debian) · [Installer guide](installer/README.en.md) · [Before you install](#before-you-install)

The installer has its own window for status and logs. To view checks or manage plugins, open the panel inside Claude.

<p align="center">
  <img src="docs/images/login.png" alt="The Set up LiteLoaderCC plugins button on the sign-in screen" width="420">
</p>
<p align="center">The LiteLoaderCC entry below the Claude sign-in form</p>

1. **Open the panel.** Choose **Set up LiteLoaderCC plugins** on the sign-in screen. Already signed in? Look for **LiteLoaderCC** in Claude's settings.
2. **View device checks.** [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.en.md) comes with the installer. Select **Anti Check** in the sidebar. By default, the panel shows the original values observed on your computer. It's not a record of what the server received.
3. **Turn off Claude Code telemetry.** On first launch, LiteLoaderCC turns off usage statistics, error reports, surveys, `/feedback`, and other nonessential traffic. This also stops automatic updates and Remote Control. The settings are saved in `~/.claude/settings.json`, and you can change each one under **Claude Code privacy**. Restoring the original Claude doesn't undo them, so switch them off in the panel first if you don't want to keep them.
4. **Manage plugins.** Return to **LiteLoaderCC** to see loaded plugins and **Check for updates**. Fully quit and reopen Claude after adding, updating, or disabling a plugin.

## Plugins

| Plugin | What it does |
| --- | --- |
| `liteloader-home` · Built in | Adds the sign-in shortcut, plugin panel, version information, update checks, and Claude Code privacy switches. |
| [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck/blob/main/README.en.md) · Built in | Shows device checks and their original values; can also rewrite Sift browser beacons. |
| [Network Inspector](https://github.com/LiteLoaderCC/LiteloaderCC-NetworkInspector/blob/main/README.en.md) | Shows network requests made by Claude Desktop. |
| [DevTools on F12](https://github.com/LiteLoaderCC/LiteloaderCC-Devtools/blob/main/README.en.md) | Opens Developer Tools with F12. |

[Browse the plugin directory →](https://github.com/LiteLoaderCC/plugin-list/blob/main/README.en.md)

## Build a plugin

To add a settings page, start with the [plugin developer guide](loader/plugin-host/README.en.md). The host lives in [`loader/`](loader/) and the built-in plugins in [`builtin-plugins/`](builtin-plugins/). See the [installer guide](installer/README.en.md) for platform differences and build notes.

## Before you install

LiteLoaderCC is an independent project, not affiliated with Anthropic. The installer modifies local application files. The Windows and Linux installers are unsigned. The macOS installer uses an ad hoc signature and lacks Apple notarization. Plugins run with main-process privileges, so install only plugins you trust. Changing reported data may violate the service's terms. LiteLoaderCC cannot guarantee your account will remain in good standing.

## License

[AGPL-3.0 + No-Claude Addendum](LICENSE). Claude code excerpts quoted for analysis in `docs/`, `android/`, and `lab/` belong to Anthropic and are not covered by this license. Claude is a trademark of Anthropic.

---

<p align="center"><strong>Community links</strong> · <a href="https://linux.do/">LINUX DO</a></p>

## It all comes down to one sentence:

<p align="center">
  <img src="docs/images/Fxxx%20Claude.jpg" alt="Fuck Claude! I hate it, so I wrote a plugin framework for it." width="100%">
</p>
