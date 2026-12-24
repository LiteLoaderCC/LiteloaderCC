import re, pathlib
s = pathlib.Path(r"lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js").read_text("utf-8", errors="replace")
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
queries = [
    ("disableEssential", r"disableEssential", 350, 40),
    ("type1p", r'type:"1p"', 500, 20),
    ("type3p", r'type:"3p"', 700, 20),
]
out = []
for label, pat, rad, limit in queries:
    ms = list(re.finditer(pat, s))
    out.append("######## %s : %d matches" % (label, len(ms)))
    if len(ms) > limit:
        out.append("POSITIONS: " + str([m.start() for m in ms]))
    for m in ms[:limit]:
        a = max(0, m.start() - rad)
        b = min(len(s), m.end() + rad)
        out.append("--- %s at %d ---" % (label, m.start()))
        for i in range(a, b, 180):
            out.append("%08d | %s" % (i, s[i:min(i + 180, b)]))
(root / "probe1.txt").write_text("\n".join(out), encoding="utf-8", newline="\n")
print("written", sum(len(x) for x in out))
