# LiteLoaderCC lab archive

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

[LiteLoaderCC](../README.en.md) · [Privacy findings](../docs/field-reference.md) · [Installer guide](../installer/README.en.md)

This directory holds development reports, scripts, logs, and build artifacts. The reports describe specific versions, not necessarily the version installed on your computer.

## Repository contents

| Path | Contents |
| --- | --- |
| `reports/` | Design notes, implementation reviews, and static analysis reports. |
| `exp/` | Supplementary material for individual experiments. |
| `tools/` | Local analysis and task orchestration utilities. |
| `logs/` | Batch output and test logs. |
| `dist/` | Archived installer builds. See the [project homepage](../README.en.md) for current releases. |

## Local files

Large working directories are excluded from Git. The sizes below describe the original development machine.

| Local directory | Contents | Approximate size |
| --- | --- | ---: |
| `runtime/` | Test copy of Claude and runtime logs | 1.2 GB |
| `unpacked/` | Extracted application files | 393 MB |
| `backup/orig-19.39161.4/` | Original application files and access-control records | 376 MB |
| `build/` | Build outputs, Tauri targets, and caches | 2.4 GB |
| `dist/LiteLoaderCC-Installer/` | Unpacked portable installer | 216 MB |

A clean clone will not contain these files. Use the original local backup if you need the archived binaries.
