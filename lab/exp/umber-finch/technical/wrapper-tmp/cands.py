import sys, re, pathlib
s = pathlib.Path(r"lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js").read_text("utf-8", errors="replace")
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
out = []
for name in sys.argv[1:]:
    n = re.escape(name)
    pats = [
        r"(?:async\s+)?function\s+" + n + r"\s*\(",
        r"(?:var|let|const)\s+" + n + r"\s*=",
        r"(?<![.\w$])" + n + r"\s*=\s*(?:async\s*)?(?:function\b|\()",
        r"(?<![.\w$])" + n + r"\s*=\s*class\b",
    ]
    seen = []
    for p in pats:
        for m in re.finditer(p, s):
            if not any(abs(m.start() - x) < 80 for x in seen):
                seen.append(m.start())
    seen.sort()
    out.append("######## %s : %d defs at %s" % (name, len(seen), seen[:80]))
    for pos in seen[:40]:
        a = max(0, pos - 60)
        b = min(len(s), pos + 330)
        body = s[a:b].replace("\n", " ")
        out.append("%08d | %s" % (pos, body))
    out.append("")
(root / "cands.txt").write_text("\n".join(out), encoding="utf-8", newline="\n")
print("written", sum(len(x) for x in out))
