import os
src = r"lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js"
out = r"lab/reports/umber-finch-re/wrapper-tmp/raw-offsets.txt"
os.makedirs(os.path.dirname(out), exist_ok=True)
s = open(src, encoding="utf-8").read()
lines = []
for i in range(0, len(s), 200):
    lines.append("%06d | %s" % (i, s[i:i + 200]))
open(out, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
print(len(s), "chars ->", len(lines), "lines")
