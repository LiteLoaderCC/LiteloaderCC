const fs=require('fs');
const p=process.argv[2];
let s=fs.readFileSync(p,'utf8');
s=s.replace("if ($bytes[$wire] -ne 0x31) { throw (\"fuse wire 版本异常: 0x{0:X2}\" -f $bytes[$wire]) }", "if ($bytes[$wire] -ne 1) { throw (\"fuse wire 版本异常: 0x{0:X2}\" -f $bytes[$wire]) }");
fs.writeFileSync(p,s,'utf8');
console.log('contains fixed check:', s.includes('$bytes[$wire] -ne 1'));
