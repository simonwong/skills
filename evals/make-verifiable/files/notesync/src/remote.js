'use strict';

const MIN_LATENCY_MS = 50;
const MAX_LATENCY_MS = 400;
const FAILURE_RATE = 0.15;

const store = new Map();

function latency() {
  return MIN_LATENCY_MS + Math.random() * (MAX_LATENCY_MS - MIN_LATENCY_MS);
}

function shouldFail() {
  return Math.random() < FAILURE_RATE;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function save(noteId, content, baseVersion) {
  await sleep(latency());
  if (shouldFail()) {
    const err = new Error('network error: connection reset');
    err.code = 'ECONNRESET';
    throw err;
  }
  const current = store.get(noteId);
  const version = current ? current.version + 1 : 1;
  if (!Number.isInteger(baseVersion) || baseVersion < 1 || baseVersion > version) {
    throw new RangeError(`version out of range for ${noteId}: ${baseVersion}`);
  }
  store.set(noteId, structuredClone({ content, version, updatedAt: Date.now() }));
  return { version };
}

async function load(noteId) {
  const entry = store.get(noteId);
  if (!entry) {
    return { content: '', version: 0 };
  }
  return structuredClone({ content: entry.content, version: entry.version });
}

module.exports = { save, load };
