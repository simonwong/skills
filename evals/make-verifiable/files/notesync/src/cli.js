'use strict';

const readline = require('node:readline');
const remote = require('./remote');
const { Syncer } = require('./syncer');

const noteId = process.argv[2] || 'scratch';
const startedAt = Date.now();
const syncer = new Syncer();

function stamp() {
  const seconds = (Date.now() - startedAt) / 1000;
  return `[${seconds.toFixed(1).padStart(5)}s]`;
}

syncer.on('status', (id, status) => {
  console.log(`${stamp()} ${id}: ${status}`);
});

syncer.on('retry', (id, err, wait) => {
  console.log(`${stamp()} ${id}: ${err.message}, retrying in ${(wait / 1000).toFixed(1)}s`);
});

console.log(`Editing "${noteId}". Type a line to replace the note, Ctrl+D to flush and exit.`);

const rl = readline.createInterface({ input: process.stdin });

rl.on('line', (line) => {
  syncer.edit(noteId, line);
});

rl.on('close', async () => {
  console.log(`${stamp()} flushing`);
  await syncer.flush();
  const saved = await remote.load(noteId);
  console.log(`${stamp()} remote has v${saved.version}: ${JSON.stringify(saved.content)}`);
  process.exit(0);
});
