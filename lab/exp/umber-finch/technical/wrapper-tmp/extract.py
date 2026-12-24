import sys, re, pathlib

# usage: extract.py <file> <regex> [radius] [outname]
path = sys.argv[1]
pat = sys.argv[2]
radius = int(sys.argv[3]) if len(sys.argv) > 3 else 1200
outname = sys.argv[4] if len(sys.argv) > 4 else "extract.out.txt"
s = pathlib.Path(path).read_text("utf-8", errors="replace")
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
out = []
for m in re.finditer(pat, s):
    a = max(0, m.start() - radius)
    b = min(len(s), len(s) if radius < 0 else m.end() + radius)
    out.append("=== match %r at %d (window %d..%d) ===" % (pat, m.start(), a, b))
    for i in range(a, b, 180):
        out.append("%08d | %s" % (i, s[i:min(i + 180, b)]))
    out.append("")
(root / outname).write_text("\n".join(out), encoding="utf-8", newline="\n")
print("matches:", len(re.findall(pat, s)), "->", root / outname, "bytes:", sum(len(x) for x in out))
