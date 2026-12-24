import re, pathlib
s = pathlib.Path(r"lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js").read_text("utf-8", errors="replace")
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
queries = [
    ("fA", r"(?<![.\w$])fA(?![.\w$])", 300, 20),
    ("dollar_sn", r"(?<![.\w$])\$sn(?![.\w$])", 350, 20),
    ("DEVICE_ID_KEY", r"DEVICE_ID_KEY", 240, 10),
    ("hue_call", r"\bhue\(", 400, 10),
    ("getMainWindowUrl", r"getMainWindowUrl", 300, 10),
    ("func_ap", r"(?:async\s+)?function\s+ap\s*\(", 500, 5),
    ("func_D2t", r"function\s+D2t\s*\(", 600, 5),
    ("W_assign", r"(?<![.\w$])W\s*=\s*[^=]", 200, 30),
    ("W_var", r"(?:var|let|const)\s+W\s*[;=,]", 250, 10),
]
out = []
for label, pat, rad, limit in queries:
    ms = list(re.finditer(pat, s))
    out.append("######## %s : %d matches" % (label, len(ms)))
    if len(ms) > limit:
        out.append("POSITIONS(first 60): " + str([m.start() for m in ms[:60]]))
    for m in ms[:limit]:
        a = max(0, m.start() - rad)
        b = min(len(s), m.end() + rad)
        out.append("--- %s at %d ---" % (label, m.start()))
        for i in range(a, b, 180):
            out.append("%08d | %s" % (i, s[i:min(i + 180, b)]))
(root / "probe2.txt").write_text("\n".join(out), encoding="utf-8", newline="\n")
print("written", sum(len(x) for x in out))
