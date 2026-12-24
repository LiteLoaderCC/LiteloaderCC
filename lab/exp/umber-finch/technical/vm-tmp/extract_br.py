# -*- coding: utf-8 -*-
"""Extract the embedded data: URL wasm (BR) from the shipped worker bundle.

Read-only analysis helper. Writes only into lab/reports/umber-finch-re/vm-tmp/.
"""
import base64
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
worker = ROOT / "lab/unpacked/app/.vite/build/heavy-work-worker/heavyWorkWorker.js"
outdir = Path(__file__).resolve().parent

s = worker.read_text(encoding="utf-8")
marker = 'BR="data:application/wasm;base64,'
i = s.index(marker)
j = s.index('"', i + len(marker))
data_url = s[i + 3:j]
b64 = data_url.split(",", 1)[1]
raw = base64.b64decode(b64)
out = outdir / "BR-embedded.wasm"
out.write_bytes(raw)
print("BR source offset:", i)
print("data URL chars:", len(data_url), "base64 chars:", len(b64))
print("wasm bytes:", len(raw), "sha256:", hashlib.sha256(raw).hexdigest())
print("first 16 bytes:", raw[:16].hex())
print("next chars after BR literal:", repr(s[j:j + 24]))

# A small heuristic scan of the wasm binary for printable names (for evidence only).
for pat in [b"X-Wing", b"x_wing", b"encapsulate", b"decapsulate", b"memory", b"io"]:
    hits = [m.start() for m in re.finditer(re.escape(pat), raw)]
    print(pat, hits[:10])
