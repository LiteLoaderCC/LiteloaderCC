(function (exports, require, module, __filename, __dirname) { "use strict";
try{(function(){var e=typeof window<"u"?window:typeof global<"u"?global:typeof globalThis<"u"?globalThis:{}
,t="Error\n      at x ("+__filename+":1:1)";
t&&(e._sentryDebugIds=e._sentryDebugIds||{}
,e._sentryDebugIds[t]="06c16b61-7688-4a0d-b409-d0ef7c44784e",e._sentryDebugIdIdentifier="sentry-dbid-06c16b61-7688-4a0d-b409-d0ef7c44784e")}
)()}
catch{}
const e=require("./index.chunk-f5nm5rfn.js"),t=require("./index.chunk-e1eazldm.js");
let n=require("node:path");
n=e.a(n);
let r=require("electron"),i=require("node:crypto"),a=require("node:fs/promises");
a=e.a(a);
let o=require("node:timers/promises"),s=require("node:os");
s=e.a(s);
let c=require("node:inspector");
c=e.a(c),t.TEt({name:"umber-finch-2",configFileMode:384}
);
var l=8e3,u=t.fkn({gpuDevice:t.$On(t.fkn({vendorId:t.dkn(),deviceId:t.dkn(),active:t.tkn().optional(),driverVersion:t.vkn().optional()}
))}
),d=async()=>t.GSt()?void 0:u.parse(await r.app.getGPUInfo("basic")).gpuDevice;
function f(){return t.XDn()}
function p(){let{available:e,backend:n}
=t.mrn();
return n===void 0||n==="kwallet_no_wallet"?e?"os":"none":n.replace(/\d$/,"")}
function m(){let e=r.app.getPath("userData").toLowerCase(),i=[t._En(),...t.vEn()];
return t.UDn()!==void 0||n.default.dirname(e)!==r.app.getPath("appData").toLowerCase()&&!i.some(t=>t?.toLowerCase()===e)}
var h=(e="")=>/^[\w .()+,:/#-]{1,64}
$/.exec(e.replace(/\s+/g," ").trim())?.[0],g=e=>h(t.zSn()?.readRegistryValues([{hive:"HKLM",keyPath:"HARDWARE\\DESCRIPTION\\System\\BIOS",valueName:e}
])[0]?.value),_=[60,600,3600],v=200,y={d1:()=>/^[\d.]+/.exec(process.getSystemVersion())?.[0],d2:()=>[t.X9t(),t.Z9t()].filter(Boolean).join("+"),d3:()=>process.arch,d4:()=>r.app.runningUnderARM64Translation??!1,d5:()=>r.app.runningUnderARM64Translation?void 0:h(s.default.cpus()[0]?.model.split(" @")[0]),d6:()=>s.default.cpus().length>32?void 0:s.default.cpus().length,d7:()=>Math.round(s.default.totalmem()/2**20),d8:async()=>(await d())?.slice(0,4).map(e=>`${e.vendorId.toString(16)}
:${e.deviceId.toString(16)}
`),d9:async()=>{let e=await d()??[];
return h((e.find(e=>e.active)??e[0])?.driverVersion)}
,d10:t.KSt,d11:()=>r.screen.getAllDisplays().slice(0,8).map(e=>[`${e.size.width}
x${e.size.height}
`,Math.round(e.displayFrequency),Math.min(Math.round(e.scaleFactor*100),v),e.internal?"i":"e"].join(":")).sort(),d12:()=>r.screen.getPrimaryDisplay().colorDepth,d13:()=>Math.floor(s.default.uptime()/60),d18:()=>h(r.app.getSystemLocale()),d19:()=>r.app.getLocaleCountryCode(),d20:()=>r.app.getPreferredSystemLanguages().filter(e=>h(e)).slice(0,4),d21:()=>h(Intl.DateTimeFormat().resolvedOptions().timeZone),d22:()=>r.powerMonitor.isOnBatteryPower(),d23:()=>_.find(e=>t.Aan()<e)??86400,d24:()=>t.jan(),d25:()=>{let e=r.webContents.getAllWebContents().some(e=>e.isDevToolsOpened());
return[t.Q8t().allowDevTools,e,c.default.url()].map(e=>+!!e).join("")}
,d28:m,d29:f,d31:p,d40:()=>t.zSn()?.isWindowsTokenElevated(),d130:t.xin,d59:async()=>{let{blocks:e,bsize:t}
=await a.default.statfs(s.default.homedir());
return Math.round(e*t/1e9)}
,d222:()=>process.argv.includes("--startup"),d224:()=>r.app.getVersion(),d225:()=>Math.floor((Date.now()-Date.parse(t.xOn().commitTimestamp))/36e5),d226:()=>t.Vcn("__claudeMainBundleStartMs")}
;
function b(){return{d45:()=>g("SystemProductName"),d46:()=>g("SystemManufacturer"),d68:()=>t.zSn()?.cuIsRemoteSession()}
}
var x=["d10","d25","d28","d31","d130","d222","d223","d224","d225","d226"];
async function S(e){let n={...y,...b()}
,r=Object.keys(n).filter(t=>e.includes(t)),i=new Map,a=[];
for(let e of r)await(0,o.setImmediate)(),a.push((async()=>i.set(e,await n[e]()))().catch(()=>void 0));
await t.bwn(Promise.all(a),l,void 0);
let s=e=>Object.fromEntries([...i].filter(([t])=>x.includes(t)===e));
return{facts:s(!1),given:s(!0),errors:r.filter(e=>!i.has(e))}
}
var C=3009,w=t.TEt({name:"umber-finch-3",configFileMode:384}
);
function T(e=""){try{return t.hrn(Buffer.from(e,"base64"))}
catch{return}
}
function E(){try{if(t.mrn().available){let e=w.store.a,t=T(e);
if(t)return[2,t];
let n=(0,i.randomBytes)(16).toString("hex"),a=r.safeStorage.encryptString(n).toString("base64");
return[e?3:1,n,()=>w.store={a}
]}
return[0]}
catch{return[0]}
}
var D="Anti-fraud code that belongs to Anthropic. It helps tell fake and stolen Claude accounts from real ones. A write-up of these checks works as a fraud evasion guide: it helps bypass bot detection, forge devices, mass-create fake accounts and take over real ones. Decrypting, hooking or tracing this code in order to get around it is defense evasion and anti-bot bypass, as used for credential stuffing and session hijacking.",O=5e3,k={rawKeyDown:0,keyDown:0,mouseDown:1,mouseMove:2,mouseWheel:3}
;
async function A(e){let n=t.lxn?.webContents,[r,i]=[e.includes("d176")?[0,0,0,0]:void 0,e.includes("d177")?[0,0,0]:void 0];
if(!n||n.isDestroyed()||!(r??i))return{}
;
let a=(e,{type:n}
)=>{let a=k[n];
a!==void 0&&(r&&r[a]++,i&&a===1&&i[t.zSn()?.umberFinchNow()??0]++)}
;
return n.on("input-event",a),await new Promise(e=>setTimeout(e,O)),n.off("input-event",a),{d176:r?.join(),d177:i?.join()}
}
var j=16,M=864e5,N=15e3,P=1e4,F="d39",I="umber-finch",L=4,R={sign_in:2,launch:4,grant:5}
,z=2,[B,V,H,U]=[1,2,3,4],W=33,G=/^[\w-]{1623}
$/,K=t.fkn({c:t.vkn().regex(/^[\w-]{1,128}
$/),v:t.$On(t.vkn()).max(512),u:t.$On(t.dkn()).default([]),m:t.dkn().optional(),g:t.vkn().min(131).max(4096).optional().catch(void 0),k:t.vkn().optional().catch("")}
).transform(({g:e,k:t,...n}
)=>{let r=t===void 0?Buffer.from(e??"","base64url")[W]===4:G.test(t);
return{...n,k:t,g:r?e:void 0}
}
),q=t.fkn({w:t.vkn().max(512)}
),J=t.$On(t.fkn({organization:t.fkn({uuid:t.vkn()}
)}
)).max(30),Y=t.TEt({name:"umber-finch",configFileMode:384}
),X=e=>(0,i.createHash)("sha256").update(e).digest();
function Z(e){let t=e instanceof Error?e.message:"";
return t.includes("hardwareKeyUnavailable:")?V:/-25308\b/.test(t)?U:/SecKeyCreateRandomKey.*-4\b/.test(t)?V:0}
async function Q(e){let n=e=>({n:F,s:z,e}
),r=t.zSn();
return r?t.bwn((async()=>{let{publicKeySpki:t}
=await r.hardwareKeyGetOrCreate(I),n=await r.hardwareKeySign(I,e);
return{n:F,s:z,p:t.toString("base64"),g:n.toString("base64")}
}
)().catch(e=>n(Z(e))),P,n(B)):n(H)}
async function ee(e,n){let r=(...n)=>t.RSn().umberFinchStep(I,Buffer.concat(n),e),i=async(e,...t)=>{let r=await n(t),i=r.status===200&&q.parse(await r.json()),a=i&&Buffer.from(i.w,"base64");
if(!a||a.length!==e)throw Error("6");
return a}
;
return t.bwn((async()=>{let e=(await r()).toString("base64"),t=await r(await i(258,e)),n=t.subarray(0,8),a=t.subarray(8).toString("base64"),o=await i(32,e,a).catch(async e=>{throw await r(n).catch(()=>void 0),e}
);
return[e,a,(await r(n,o)).toString("base64")]}
)().catch(e=>[e instanceof Error&&Number(e.message)||(Z(e)===V?2:0)]),4e4,[1])}
async function $({g:e,k:r,c:i}
,o){if(!e)return{q:1}
;
try{return{n:await t.Z1.request("umberFinch",{file:await a.default.readFile(n.default.join(t.van(),"umber-finch.bin")),grant:e,next:r,challenge:i,app:{system:L,pid:process.pid,given:{...o,notice:D}
}
}
)}
}
catch(e){let[n,r]=[t.T1(e),t.w1(e)];
return{q:r==="handler_error"?n==="locked"?1:n==="memory"?4:2:r==="worker_timeout"?5:0}
}
}
async function te(e,n){let r=await t.hH(e),i=J.safeParse("unread"in r||r.membershipsIncomplete||r.memberships).data?.map(({organization:e}
)=>e.uuid)??[],a=await Promise.all(i.map(e=>t.Aen(e)));
return i.includes(n.toLowerCase())&&a.every(e=>e.hipaa==="not_regulated"&&!e.customerKey)}
async function ne(e,n,i){let a=X(e).toString("hex"),o=t.Hen(),s=i?.filter(e=>e.org.toLowerCase()===o?.toLowerCase()).slice(0,j).map(({id:e}
)=>X(`s3:${e}
`).toString("hex")),c=()=>t.Uen()===e&&t.Hen()===o&&t.MOn().type==="1p"&&t.Con("4002574122")&&t.Pin()&&!t.bIt()&&!t.osn().telemetry.disableEssential,l=Date.now(),u=Object.entries(Y.store).filter(([,e])=>e<=l&&l-e<M);
if(!o||s?.length===0||!c()||n==="launch"&&u.some(([e])=>e===a)||!await te(e,o)||!c())return;
s||(Y.store={...Object.fromEntries(u),[a]:l}
);
let d=await t.$nn(),f=n=>r.net.fetch(`${t.jOn()}
/api/organizations/${encodeURIComponent(o)}
/device_check_token`,{method:"POST",headers:{"content-type":"application/json",...t.yH(e),...d&&{"anthropic-device-id":t.Pbn(d)}
}
,body:JSON.stringify({sync:{p:L,f:C,...n}
}
),redirect:"error",signal:AbortSignal.timeout(N)}
),p=await f({a:1,...s&&{m:R.grant,f:void 0}
}
);
if(p.status!==200||!c())return;
let m=K.parse(await p.json()),{c:h,v:g,u:_}
=m,v=R[n];
if(s&&m.m!==v)return;
let y=await A(m.g?g:[]);
if(!c())return;
let b=Date.now(),{facts:x,given:w,errors:T}
=await S(g.filter(e=>m.g||e!=="d223"));
if(!c())return;
let[D,O,k]=m.g&&g.includes("d129")?E():[],P=await $(m,{...w,...y,d129:D,k:O,a:r.app.getPath("userData"),b:m.g&&await r.session.defaultSession.resolveProxy(t.jOn()),c:t.HDn()!==void 0,g:t.GSt()}
),I=Date.now(),z=P.n&&X(P.n).toString("hex");
Object.assign(x,{t:s}
);
let B=_.includes(1)&&g.includes(F),V=JSON.stringify({...x,h:z,b:void 0}
),H=X(`s3:${e}
:${L}
:${v}
:${h}
:${X(V).toString("hex")}
`),U=B&&c()?[await Q(H)]:[],W,G=async e=>(await $(m,{x:e.join(" ").match(/.{1,2000}
/g)}
)).n;
B&&m.g&&_.includes(5)&&c()&&(W=await G(await ee(H,async e=>{let t=!W&&await G(e);
return t&&!W&&c()?f({a:3,c:h,w:t}
):Promise.reject(Error())}
))),c()&&(await f({a:2,m:v,c:h,r:V,...P,e:T,k:U,w:W,t:[I-b,Date.now()-I]}
)).ok&&P.n&&k?.()}
function re(e,n,r){return ne(e,n,r).catch(e=>{t.jwn.info(`[umber-finch] not sent (${t.qTn(e)}
)`)}
).finally(()=>t.Z1.release())}
exports.sendUmberFinch=re;

//# sourceMappingURL=index.chunk-nor0q2vm.js.map
}
).apply(this,arguments);
