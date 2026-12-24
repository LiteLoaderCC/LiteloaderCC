import sys, re, pathlib
# usage: defs.py <name> [<name> ...] ; searches current main bundle for definition-like occurrences
src = r"lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js"
s = pathlib.Path(src).read_text("utf-8", errors="replace")
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
names = sys.argv[1:]
for name in names:
    parts = []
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
            if any(abs(m.start() - x) < 100 for x in seen):
                continue
            seen.append(m.start())
    seen.sort()
    parts.append("######## %s : %d candidates" % (name, len(seen)))
    for pos in seen[:8]:
        a = max(0, pos - 150)
        b = min(len(s), pos + 1400)
        parts.append("--- %s at %d ---" % (name, pos))
        for i in range(a, b, 180):
            parts.append("%08d | %s" % (i, s[i:min(i + 180, b)]))
    (root / ("defs-%s.txt" % name.replace("$", "D"))).write_text("\n".join(parts), encoding="utf-8", newline="\n")
    print(name, len(seen), "candidates ->", root / ("defs-%s.txt" % name.replace("$", "D")))
