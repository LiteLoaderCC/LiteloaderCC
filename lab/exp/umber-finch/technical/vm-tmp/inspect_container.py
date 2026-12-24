# -*- coding: utf-8 -*-
"""Read-only structural report for resources/umber-finch.bin.

No decryption is attempted. The AEAD format is taken from Jde() in the worker:
  file := repeated { u32_be(len) || nonce[12] || ciphertext[len-28] || tag[16] }
Writes only to lab/reports/umber-finch-re/vm-tmp/.
"""
import base64
import hashlib
import json
import math
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
BIN = ROOT / "lab/unpacked/app/resources/umber-finch.bin"
OUT = Path(__file__).resolve().parent / "container-facts.json"
b = BIN.read_bytes()

def b64url_decoded_len(chars: int) -> int:
    """Decoded byte length of unpadded base64url of `chars` characters."""
    return chars * 6 // 8

def entropy(chunk: bytes) -> float:
    if not chunk:
        return 0.0
    counts = [0] * 256
    for x in chunk:
        counts[x] += 1
    n = len(chunk)
    return -sum((c / n) * math.log2(c / n) for c in counts if c)

chunks = []
off = 0
while off < len(b):
    assert off + 4 <= len(b), off
    length = struct.unpack(">I", b[off:off + 4])[0]
    payload_off = off + 4
    payload_end = payload_off + length
    assert payload_end <= len(b), (off, length, len(b))
    p = b[payload_off:payload_end]
    assert length >= 28, length
    chunks.append({
        "index": len(chunks),
        "header_offset": off,
        "header_offset_hex": hex(off),
        "length_prefix_u32_be": length,
        "payload_offset": payload_off,
        "payload_end": payload_end,
        "next_offset": payload_end,
        "nonce_offset": payload_off,
        "nonce_hex": p[:12].hex(),
        "ciphertext_offset": payload_off + 12,
        "ciphertext_len": length - 28,
        "tag_offset": payload_end - 16,
        "tag_hex": p[-16:].hex(),
        "aes_gcm_plaintext_len": length - 28,
        "payload_entropy_bits_per_byte": round(entropy(p), 4),
    })
    off = payload_end

facts = {
    "path": "lab/unpacked/app/resources/umber-finch.bin",
    "size": len(b),
    "sha256": hashlib.sha256(b).hexdigest(),
    "chunk_count": len(chunks),
    "contiguous_exact_end": off == len(b),
    "chunks": chunks,
    "raw_plaintext_markers": {
        "wasm_magic_0061736d": b.find(bytes.fromhex("0061736d")),
        "json_c_colon": b.find(b'{"c":'),
        "descriptor_c_key": b.find(b'"c":{"'),
    },
    "base64url_size_checks": {
        "grant_chars_min_131_decoded_len": b64url_decoded_len(131),
        "next_chars_1623_decoded_len": b64url_decoded_len(1623),
        "grant_chars_max_4096_decoded_len": b64url_decoded_len(4096),
    },
}
OUT.write_text(json.dumps(facts, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(json.dumps(facts, indent=2, ensure_ascii=False))
