import sys, pathlib
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
outname = sys.argv[1]
names = sys.argv[2:]
parts = []
for name in names:
    f = root / ("defs-%s.txt" % name.replace("$", "D"))
    if f.exists():
        parts.append("\n\n" + "=" * 100)
        parts.append("FILE " + f.name)
        parts.append(f.read_text(encoding="utf-8"))
(root / outname).write_text("\n".join(parts), encoding="utf-8", newline="\n")
print("->", root / outname, sum(len(p) for p in parts), "chars")
