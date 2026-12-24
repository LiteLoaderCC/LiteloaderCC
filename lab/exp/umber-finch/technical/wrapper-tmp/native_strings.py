import pathlib, re
b = pathlib.Path(r"lab/unpacked/app/node_modules/@ant/claude-native/claude-native-binding.node").read_bytes()
root = pathlib.Path(r"lab/reports/umber-finch-re/wrapper-tmp")
out = []
pos = [m.start() for m in re.finditer(b"umberFinch", b)]
out.append("positions: " + str(pos))
for p in pos:
    seg = b[max(0, p - 200):p + 500]
    # extract printable runs >=4
    runs = re.findall(rb"[ -~]{4,}", seg)
    out.append("=== at %d ===" % p)
    for r in runs:
        out.append(r.decode("latin1"))
# also search all ascii strings containing 'Finch' or 'finch'
out.append("### all Finch runs")
for m in re.finditer(rb"[ -~]{4,}", b):
    s = m.group(0)
    if b"inch" in s or b"Finch" in s or b"finch" in s:
        if len(s) < 400:
            out.append("%d: %s" % (m.start(), s.decode("latin1")))
(root / "native-umber-strings.txt").write_text("\n".join(out), encoding="utf-8", newline="\n")
print("done", len(pos))
