#!/usr/bin/env node
/*
 * Offline static extractor for lab/unpacked/app/resources/umber-finch.bin.
 *
 * SAFETY / SCOPE
 * - This tool performs NO network access and does NOT generate, forge, or
 *   obtain a grant. It only accepts a grant that the caller already obtained
 *   through an authorized, normal flow.
 * - It only decrypts the static container and statically compiles the extracted
 *   wasm (WebAssembly.Module) to list imports/exports. It never calls the wasm
 *   entry points, never runs the anti-fraud program, and never contacts any
 *   server. Do not use it on production accounts or as an evasion aid.
 * - Outputs go under the --out directory (default: ./unlocked).
 *
 * Usage:
 *   node unlock_with_grant.mjs --grant <base64url> [--next <base64url>] [--out dir]
 *   node unlock_with_grant.mjs --grant-file <path> [--out dir]
 *   node unlock_with_grant.mjs --selftest
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../../..');
const DEFAULT_BIN = path.join(ROOT, 'lab/unpacked/app/resources/umber-finch.bin');
const DEFAULT_OUT = path.join(__dirname, 'unlocked');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    if (k === 'selftest' || k === 'force') { out[k] = true; continue; }
    const v = argv[++i];
    if (v === undefined) throw new Error(`missing value for --${k}`);
    out[k] = v;
  }
  return out;
}

function decryptPayload(payload, key) {
  // Jde(): AES-256-GCM; 12-byte nonce; 16-byte tag; no AAD.
  if (payload.length < 28) return undefined;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, payload.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(payload.subarray(-16));
    return Buffer.concat([d.update(payload.subarray(12, -16)), d.final()]);
  } catch {
    return undefined;
  }
}

function splitChunks(file) {
  const chunks = [];
  let off = 0;
  while (off < file.length) {
    if (off + 4 > file.length) throw new Error(`truncated length prefix at ${off}`);
    const len = file.readUInt32BE(off);
    const payloadOff = off + 4;
    const end = payloadOff + len;
    if (end > file.length) throw new Error(`chunk at ${off} claims ${len} bytes, past EOF`);
    chunks.push({ index: chunks.length, headerOffset: off, length: len, payload: file.subarray(payloadOff, end) });
    off = end;
  }
  return chunks;
}

function inspectPlain(plain) {
  if (plain.length < 4) throw new Error('decrypted container shorter than 4 bytes');
  const headerLen = plain.readUInt32BE(0);
  if (4 + headerLen > plain.length) throw new Error(`descriptor length ${headerLen} exceeds container ${plain.length}`);
  const jsonBytes = plain.subarray(4, 4 + headerLen);
  const wasm = plain.subarray(4 + headerLen);
  let descriptor;
  try {
    descriptor = JSON.parse(jsonBytes.toString('utf8'));
  } catch (e) {
    throw new Error(`descriptor is not valid JSON: ${e.message}`);
  }
  const info = {
    containerBytes: plain.length,
    headerLen,
    descriptorKeys: Object.keys(descriptor),
    cKeys: descriptor.c && typeof descriptor.c === 'object' ? Object.keys(descriptor.c).sort() : null,
    nKeys: descriptor.n && typeof descriptor.n === 'object' ? Object.keys(descriptor.n).sort() : null,
    wasmBytes: wasm.length,
    wasmStartsAt: 4 + headerLen,
    wasmMagicOk: wasm.length >= 8 && wasm.subarray(0, 8).equals(Buffer.from('0061736d01000000', 'hex')),
    wasmImports: null,
    wasmExports: null,
    wasmCompileError: null,
  };
  if (info.wasmMagicOk) {
    try {
      const mod = new WebAssembly.Module(wasm);
      info.wasmImports = WebAssembly.Module.imports(mod);
      info.wasmExports = WebAssembly.Module.exports(mod);
    } catch (e) {
      info.wasmCompileError = String(e && e.message || e);
    }
  }
  return { descriptor, wasm, info };
}

function reportAndExtract(hits, chooseIndex, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const chosen = hits[chooseIndex];
  const { descriptor, wasm, info } = inspectPlain(chosen.plain);
  fs.writeFileSync(path.join(outDir, 'container.plain.bin'), chosen.plain);
  fs.writeFileSync(path.join(outDir, 'descriptor.json'), JSON.stringify(descriptor, null, 2) + '\n');
  fs.writeFileSync(path.join(outDir, 'program.wasm'), wasm);
  const summary = {
    authenticatedChunks: hits.map((h) => ({ index: h.index, headerOffset: h.headerOffset, lengthPrefix: h.length, plaintextBytes: h.plain.length })),
    firstAuthenticatedIndex: hits[0].index,
    extraction: info,
    note: 'Static extraction only. Program wasm was compiled for inspection but no export was called; no network used.',
  };
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
}

function runReal(args) {
  if (!args.grant && !args['grant-file']) throw new Error('provide --grant or --grant-file (a legitimately obtained grant)');
  const grantStr = args['grant-file']
    ? fs.readFileSync(args['grant-file'], 'utf8').trim()
    : args.grant;
  let grant;
  try {
    grant = Buffer.from(grantStr, 'base64url');
  } catch {
    throw new Error('grant is not valid base64url');
  }
  if (grant.length < 32) throw new Error(`grant decodes to ${grant.length} bytes; at least 32 are needed for the AES key`);
  const key = grant.subarray(0, 32);
  const file = fs.readFileSync(args.bin || DEFAULT_BIN);
  const chunks = splitChunks(file);
  const hits = [];
  for (const c of chunks) {
    const plain = decryptPayload(c.payload, key);
    if (plain) hits.push({ ...c, plain });
  }
  if (hits.length === 0) {
    console.error(`locked: none of ${chunks.length} chunks authenticated under grant[0:32]. Wrong/incomplete grant, wrong file, or this build is not keyed by this grant.`);
    process.exitCode = 2;
    return;
  }
  console.log(`authenticated chunks: ${hits.length}/${chunks.length} (${hits.map((h) => h.index).join(', ')})`);
  console.log(`grant decoded bytes: ${grant.length}; post-98 bytes as 8-hex groups: ${(grant.subarray(98).toString('hex').match(/.{8}/g) || []).length}`);
  if (chunks.length > 1) {
    console.log('If more than one chunk authenticates, inspect whether they are identical/variants; loader uses the first authenticated chunk only.');
  }
  reportAndExtract(hits, 0, args.out || DEFAULT_OUT);
}

function runSelftest() {
  // Build an in-memory synthetic 3-chunk file with the real chunk framing:
  // chunk 0 is encrypted under a wrong key, chunk 1 under the test grant,
  // chunk 2 under another wrong key. Confirms the loader's first-success loop.
  const key = crypto.randomBytes(32);
  const wrong = crypto.randomBytes(32);
  const grant = Buffer.concat([key, Buffer.from([4]), Buffer.from('11'.repeat(65), 'hex').subarray(0, 32)]);
  const wasm = fs.readFileSync(path.join(__dirname, 'BR-embedded.wasm'));
  const descriptor = Buffer.from(JSON.stringify({
    c: { A: 100, B: 108, C: 116, OUT: 124, STAGE: 128, T_STRING: 65529, TEXT: 1, ARRAY: 2, BYTES: 3 },
    n: { memory: 'memory', hostAct: 'hostAct', hostGrew: 'hostGrew', hostRaise: 'hostRaise', receive: 'receive', enter: 'enter', attempt: 'attempt', unpack: 'unpack', module: 'env' },
  }));
  const hdr = Buffer.alloc(4); hdr.writeUInt32BE(descriptor.length, 0);
  const plain = Buffer.concat([hdr, descriptor, wasm]);
  const enc = (k, p) => {
    const nonce = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', k, nonce, { authTagLength: 16 });
    const ct = Buffer.concat([c.update(p), c.final()]);
    return Buffer.concat([nonce, ct, c.getAuthTag()]);
  };
  const parts = [enc(wrong, plain), enc(key, plain), enc(wrong, plain)];
  const fileParts = [];
  for (const p of parts) {
    const len = Buffer.alloc(4); len.writeUInt32BE(p.length, 0);
    fileParts.push(len, p);
  }
  const file = Buffer.concat(fileParts);
  const testDir = path.join(__dirname, 'selftest');
  fs.mkdirSync(testDir, { recursive: true });
  const binPath = path.join(testDir, 'synthetic.bin');
  fs.writeFileSync(binPath, file);
  const grantFile = path.join(testDir, 'synthetic-grant.txt');
  fs.writeFileSync(grantFile, grant.toString('base64url'));
  console.log(`selftest: synthetic ${file.length}-byte file; only chunk 1 should authenticate`);
  runReal({ 'grant-file': grantFile, bin: binPath, out: path.join(testDir, 'out') });
  const summary = JSON.parse(fs.readFileSync(path.join(testDir, 'out/summary.json'), 'utf8'));
  if (summary.firstAuthenticatedIndex !== 1) throw new Error('selftest: wrong chunk selected');
  if (summary.extraction.wasmBytes !== wasm.length) throw new Error('selftest: wasm extraction size mismatch');
  if (!summary.extraction.wasmMagicOk) throw new Error('selftest: wasm magic mismatch');
  console.log('selftest PASSED: framing, AES-256-GCM, chunk scan, header/split, wasm compile inspection');
}

const args = parseArgs(process.argv.slice(2));
if (args.selftest) runSelftest();
else runReal(args);
