import pathlib
s = pathlib.Path(r"lab/unpacked/app/.vite/build/index.chunk-nor0q2vm.js").read_text("utf-8", errors="replace")
ts = [
    "f=n=>r.net.fetch",
    "/device_check_token",
    'headers:{"content-type"',
    "body:JSON.stringify({sync",
    "signal:AbortSignal.timeout(N)",
    "p=await f({a:1",
    "f({a:3,c:h,w:t})",
    "await f({a:2",
    "let t=await r(await i(258,e))",
    "o=await i(32,e,a)",
    "return[e,a,(await r(n,o))",
    "bwn((async()=>{let{publicKeySpki",
    "t.RSn().umberFinchStep",
    't.Z1.request("umberFinch"',
    "readFile(n.default.join(t.van()",
    "notice:D",
    'a:r.app.getPath("userData")',
    "b:m.g&&await r.session",
    "c:t.HDn()!==void 0",
    "g:t.GSt()",
    'x:e.join(" ").match',
]
for t in ts:
    print(s.find(t), repr(t))
