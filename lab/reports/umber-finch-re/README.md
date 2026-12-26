# Device check review: `umber-finch` on Windows 19.39161.4

<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

[Lab archive](../../README.md) · [Field guide](../../../docs/field-reference.md) · [Follow-up report (Chinese)](../../../docs/device-check-umber-finch-conclusions.md)

**Scope:** This is the English summary of the initial review, dated December 25, 2026. It describes Claude Desktop for Windows **19.39161.4**. A later test used **20.3155.1**. The two sets of findings should not be combined into one run.

## Initial findings

The desktop app includes a device check called `umber-finch`. The server requests a set of items, and the client collects information about the local environment. The checks depend on the account, deployment, and server-side configuration.

The initial review identified categories of information in the outer component:

- Operating system, processor architecture, memory, graphics and display information.
- Locale, time zone, uptime, power source, and session state.
- Installation details, application startup information, and local paths.
- When requested, counts of keyboard and mouse events in the main window over five seconds. That counter does not collect typed text or pointer coordinates.

Some values enter a separate encrypted component. The first review did not establish a complete list of what it queried or what any particular user sent.

## Later findings

The [follow-up investigation](../../../docs/device-check-umber-finch-conclusions.md) included one captured response and a separate offline test of **20.3155.1**. The response requested 26 items. During the offline run, the component made 153 local queries and generated a report with 136 fields. The numbers measure different stages of the process.

The offline test does not establish which values a particular client uploaded, how long a server retained them, or whether they influenced an account decision. The [field guide](../../../docs/field-reference.md) compares the evidence across Desktop, CLI, and Android.
