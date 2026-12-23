const fs=require('fs');
const p=process.argv[2];
const fd=fs.openSync(p,'r'); const b=Buffer.alloc(16); fs.readSync(fd,b,0,16,0);
const total=b.readUInt32LE(4), jl=b.readUInt32LE(12); const hb=Buffer.alloc(total); fs.readSync(fd,hb,0,total,8);
const j=JSON.parse(hb.toString('utf8',8,8+jl));
const unp=[]; const dirs=[];
(function walk(node,rel){ if(node.files){ for(const [n,c] of Object.entries(node.files)) walk(c, rel?rel+'/'+n:n); return;} if(node.unpacked) unp.push(rel+' ('+node.size+')'); })(j,'');
console.log('unpacked count',unp.length); console.log(unp.join('\n'));
