'use strict';
// Locate and decrypt the umber-finch payload used by the running Claude app.
const crypto = require('node:crypto');

const WASM_MAGIC = Buffer.from([0x00, 0x61, 0x73, 0x6d]);

function digest(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readChunks(buf) {
  const chunks = [];
  let offset = 0;
  while (offset + 4 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const end = offset + 4 + length;
    if (length < 28 || end > buf.length) break;
    chunks.push({
      index: chunks.length,
      headerOffset: offset,
      lengthPrefix: length,
      payload: buf.subarray(offset + 4, end),
    });
    offset = end;
  }
  return { chunks, contiguousEnd: offset === buf.length };
}

function openChunk(payload, key) {
  const nonce = payload.subarray(0, 12);
  const tag = payload.subarray(payload.length - 16);
  const ciphertext = payload.subarray(12, payload.length - 16);
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    return null;
  }
}

function parseContainer(plain) {
  if (!plain || plain.length < 8) return { ok: false, error: 'container too short' };
  const headerLength = plain.readUInt32BE(0);
  if (headerLength <= 0 || 4 + headerLength > plain.length) return { ok: false, error: 'invalid descriptor length' };
  let descriptor;
  try {
    descriptor = JSON.parse(plain.subarray(4, 4 + headerLength).toString('utf8'));
  } catch (err) {
    return { ok: false, error: 'descriptor JSON failed: ' + (err && err.message ? err.message : err) };
  }
  const wasm = plain.subarray(4 + headerLength);
  if (wasm.length < 8 || !wasm.subarray(0, 4).equals(WASM_MAGIC)) {
    return { ok: false, error: 'did not find wasm magic after descriptor' };
  }
  return {
    ok: true,
    descriptor,
    descriptorKeys: descriptor && typeof descriptor === 'object' ? Object.keys(descriptor) : [],
    headerLength,
    wasm,
    wasmSize: wasm.length,
    wasmSha256: digest(wasm),
  };
}

/**
 * Try every candidate chunk of a payload with a 32-byte AES-256-GCM key.
 * Returns the authenticated and parsed container, or a descriptive failure.
 */
function decryptPayload(payload, key) {
  const base = {
    ok: false,
    checkedAt: Date.now(),
  };
  if (!Buffer.isBuffer(payload) || !payload.length) return { ...base, error: 'empty payload' };
  base.payloadSize = payload.length;
  base.payloadSha256 = digest(payload);
  if (!Buffer.isBuffer(key) || key.length !== 32) return { ...base, error: 'key must be 32 bytes' };
  const { chunks, contiguousEnd } = readChunks(payload);
  base.chunkCount = chunks.length;
  if (!chunks.length) return { ...base, error: 'invalid chunk framing' };
  const failures = [];
  for (const chunk of chunks) {
    const plain = openChunk(chunk.payload, key);
    if (!plain) continue;
    const parsed = parseContainer(plain);
    if (!parsed.ok) {
      return {
        ...base,
        error: parsed.error,
        chunkIndex: chunk.index,
        headerOffset: chunk.headerOffset,
        plaintextBytes: plain.length,
      };
    }
    return {
      ...base,
      ok: true,
      chunkIndex: chunk.index,
      headerOffset: chunk.headerOffset,
      lengthPrefix: chunk.lengthPrefix,
      contiguousEnd,
      plaintextBytes: plain.length,
      headerLength: parsed.headerLength,
      descriptorKeys: parsed.descriptorKeys,
      wasmSize: parsed.wasmSize,
      wasmSha256: parsed.wasmSha256,
      plaintextSha256: digest(plain),
      wasm: parsed.wasm,
      descriptor: parsed.descriptor,
      plaintext: plain,
    };
  }
  return {
    ...base,
    error: 'no candidate chunk authenticated with this key',
    framingValid: contiguousEnd,
  };
}

/** Public subset safe to send to the settings page. */
function summary(result) {
  if (!result) return null;
  const { wasm, descriptor, plaintext, ...rest } = result;
  return rest;
}

module.exports = { readChunks, decryptPayload, parseContainer, summary };
