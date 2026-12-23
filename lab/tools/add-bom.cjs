const fs=require('fs');
const p=process.argv[2];
let s=fs.readFileSync(p,'utf8');
if(s.charCodeAt(0)!==0xFEFF) s='\uFEFF'+s;
fs.writeFileSync(p,s,'utf8');
console.log('BOM added, bytes', fs.statSync(p).size);
