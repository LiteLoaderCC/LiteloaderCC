# Claude for Android: privacy review

<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

[LiteLoaderCC](../README.md) · [Android findings in English](../docs/field-reference.md) · [Illustrated guide (Chinese)](PRIVACY-GUIDE.md) · [Full report for 1.261218.19 (Chinese)](REPORT-1.261218.19.md)

This is a static review of the Android app, separate from the desktop plugin loader. The version-specific directory contains the APK extracted from a phone, raw analysis records, and supplementary checks. These files are kept locally and excluded from Git.

## Verify the archive

If you have the full local archive, run this command from `android/` to check the report and sample files against [SHA256SUMS](SHA256SUMS):

```sh
shasum -a 256 -c SHA256SUMS
```

A Git checkout alone does not include the sample files. The checksums and samples were stored on the same machine, so this check detects changes but does not independently establish an archive date or third-party provenance.
