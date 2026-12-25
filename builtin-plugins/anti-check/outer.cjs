'use strict';
// Pure transformations for the outer device_check_token request/response.
const catalog = require('./catalog.cjs');

const HIDE_CONTEXT = ['d10', 'd25', 'd28', 'd31', 'd129', 'd130', 'd176', 'd177'];
const HIDE_ATTESTATION = ['d39'];

function isDeviceCheckUrl(input) {
  try {
    const url = typeof input === 'string' ? input : input && input.url ? input.url : String(input);
    return new URL(url).pathname.endsWith('/device_check_token');
  } catch { return false; }
}

function requestBodyText(init) {
  if (!init || init.body === undefined || init.body === null) return null;
  if (typeof init.body === 'string') return init.body;
  if (Buffer.isBuffer(init.body)) return init.body.toString('utf8');
  return null;
}

/**
 * Patch `sync.r` facts in a device_check_token request body.
 * Returns { text, changed, patched } where text is the new body or null when unchanged.
 */
function patchRequestBody(text, settings) {
  if (!text || !settings || !settings.enabled) return { text: null, changed: false };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { text: null, changed: false }; }
  const sync = parsed && parsed.sync && typeof parsed.sync === 'object' ? parsed.sync : null;
  if (!sync || typeof sync.r !== 'string') return { text: null, changed: false };
  let facts;
  try { facts = JSON.parse(sync.r); } catch { return { text: null, changed: false }; }
  if (!facts || typeof facts !== 'object' || Array.isArray(facts)) return { text: null, changed: false };
  if (!catalog.applyFacts(facts, settings.rules)) return { text: null, changed: false };
  sync.r = JSON.stringify(facts);
  return { text: JSON.stringify(parsed), changed: true, patched: facts };
}

/** Remove requested check IDs from a first response object (mutates data). */
function filterResponseData(data, settings) {
  if (!data || !Array.isArray(data.v) || !settings) return false;
  const remove = new Set();
  if (settings.hideContext) for (const id of HIDE_CONTEXT) remove.add(id);
  if (settings.hideAttestation) for (const id of HIDE_ATTESTATION) remove.add(id);
  if (!remove.size) return false;
  const next = data.v.filter((id) => !remove.has(id));
  if (next.length === data.v.length) return false;
  data.v = next;
  return true;
}

module.exports = {
  HIDE_CONTEXT, HIDE_ATTESTATION,
  isDeviceCheckUrl, requestBodyText, patchRequestBody, filterResponseData,
};
