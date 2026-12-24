// Read-only probe of BR exports: generate a public key, then try encapsulate.
const fs = require('fs');
const path = require('path');
(async () => {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(__dirname, 'BR-embedded.wasm')), {});
  const e = instance.exports;
  console.log('public_key() ->', e.public_key());
  const io = e.io();
  const mem = new Uint8Array(e.memory.buffer, io, 1408);
  console.log('io() ->', io);
  console.log('after public_key first 32:', Buffer.from(mem.subarray(0, 32)).toString('hex'));
  console.log('bytes 1152..1216:', Buffer.from(mem.subarray(1152, 1216)).toString('hex').slice(0, 64), '...');
  const nonzero = mem.subarray(0, 1216).reduce((a, b) => a + (b ? 1 : 0), 0);
  console.log('nonzero in first 1216:', nonzero);
  // Fill 64 random bytes after pk, as the JS wrapper does.
  let x = 0x9e3779b9;
  for (let i = 1216; i < 1280; i++) { x = (x * 1664525 + 1013904223) >>> 0; mem[i] = x & 255; }
  // public_key() may have moved io; get it again.
  const io2 = e.io();
  console.log('io after public_key ->', io2);
  const m2 = new Uint8Array(e.memory.buffer, io2, 1408);
  const nz2 = m2.subarray(0, 1216).reduce((a, b) => a + (b ? 1 : 0), 0);
  console.log('nonzero first 1216 at new io:', nz2, 'first32:', Buffer.from(m2.subarray(0, 32)).toString('hex'));
  console.log('encapsulate() ->', e.encapsulate());
  const out = new Uint8Array(e.memory.buffer, e.io(), 1152);
  console.log('out enc prefix:', Buffer.from(out.subarray(0, 16)).toString('hex'));
})();
