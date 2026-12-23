// Minimal ASAR extractor (read-only on source, writes to target dir)
import fs from 'node:fs';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: extract-asar.mjs <app.asar> <outDir>'); process.exit(2); }

const fd = fs.openSync(src, 'r');
const first = Buffer.alloc(16);
fs.readSync(fd, first, 0, 16, 0);
const total = first.readUInt32LE(4);
const jl = first.readUInt32LE(12);
const hb = Buffer.alloc(total);
fs.readSync(fd, hb, 0, total, 8);
const header = JSON.parse(hb.toString('utf8', 8, 8 + jl));
const base = 8 + total;

const unpackedSrc = src.replace(/\.asar$/, '.asar.unpacked');
let files = 0, dirs = 0, unpacked = 0, bytes = 0;

function walk(node, rel) {
  if (node.files) {
    for (const [name, child] of Object.entries(node.files)) {
      walk(child, rel ? rel + '/' + name : name);
    }
    return;
  }
  const dest = path.join(out, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (node.unpacked) {
    unpacked++;
    const us = path.join(unpackedSrc, rel);
    if (fs.existsSync(us)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(us, dest);
    }
  } else if (node.size !== undefined && node.offset !== undefined) {
    const buf = Buffer.alloc(node.size);
    fs.readSync(fd, buf, 0, node.size, base + Number(node.offset));
    fs.writeFileSync(dest, buf);
    bytes += node.size;
  }
  files++;
  if (node.link) {
    try { fs.symlinkSync(node.link, dest); } catch {}
  }
}
fs.mkdirSync(out, { recursive: true });
walk(header, '');
fs.closeSync(fd);
console.log(JSON.stringify({ src, out, files, unpacked, bytes }));
