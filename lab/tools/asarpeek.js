const fs=require('fs');
const p=process.argv[2];
const fd=fs.openSync(p,'r');
const b=Buffer.alloc(16); fs.readSync(fd,b,0,16,0);
const total=b.readUInt32LE(4), jl=b.readUInt32LE(12);
const hb=Buffer.alloc(total); fs.readSync(fd,hb,0,total,8);
let s=hb.toString('utf8',8,8+jl); let j;
try{ j=JSON.parse(s);}catch(e){ console.log('parse fail',e.message,'total',total,'jl',jl,'head',JSON.stringify(hb.toString('utf8',0,40))); process.exit(0);}
console.log('top-level entries:',Object.keys(j.files).length);
console.log('top-level:',Object.keys(j.files).slice(0,80).join(', '));
const node=j.files['package.json'];
if(node&&node.offset){ const off=8+total+Number(node.offset); const buf=Buffer.alloc(node.size); fs.readSync(fd,buf,0,node.size,off); let pj=JSON.parse(buf.toString('utf8')); console.log('pkg:',JSON.stringify({name:pj.name,productName:pj.productName,version:pj.version,main:pj.main,description:pj.description}).slice(0,500)); }
