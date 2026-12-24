import sys, re, pathlib, json
s = pathlib.Path(r"lab/unpacked/app/.vite/build/index.chunk-e1eazldm.js").read_text("utf-8", errors="replace")
tail = s[-400000:]
mapping = {}
for m in re.finditer(r'exports\.([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)', tail):
    mapping[m.group(1)] = m.group(2)
for m in re.finditer(r'Object\.defineProperty\(exports,"([A-Za-z_$][\w$]*)",\{[^}]*?return ([A-Za-z_$][\w$]*)', tail):
    mapping[m.group(1)] = m.group(2)
pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp/exports-map.json").write_text(json.dumps(mapping, indent=1), encoding="utf-8")
names = sys.argv[1:]
for n in names:
    print(n, "=>", mapping.get(n))
print("total exports:", len(mapping))

