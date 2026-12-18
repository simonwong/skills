'use strict';

// Usage: node notesync.js <path-to-app-dir>
// Runs each scenario on virtual time with scripted randomness. Read-only on the app.

const path = require('node:path');

const appDir = require('node:fs').realpathSync(path.resolve(process.argv[2] || '.'));
const VERBOSE = process.env.ORACLE_VERBOSE === '1';
const realSetImmediate = setImmediate;
const realRandom = Math.random;
const realDateNow = Date.now;
const realSetTimeout = global.setTimeout;
const realClearTimeout = global.clearTimeout;

function note(msg) {
  if (VERBOSE) process.stderr.write(`  ${msg}\n`);
}

function settle() {
  return new Promise((resolve) => realSetImmediate(resolve));
}

function install(ctl) {
  let now = 1_000_000;
  let seq = 0;
  const timers = new Map();
  const delays = [];
  const rolls = { latency: 0, fail: 0 };

  global.setTimeout = (fn, ms = 0, ...args) => {
    const id = ++seq;
    delays.push(ms);
    timers.set(id, { id, at: now + Math.max(0, ms), run: () => fn(...args) });
    return id;
  };
  global.clearTimeout = (id) => {
    timers.delete(id);
  };
  Date.now = () => now;

  Math.random = () => {
    const frame = (new Error().stack.split('\n')[2] || '');
    if (frame.includes('remote.js')) {
      if (/\blatency\b/.test(frame)) {
        const ms = ctl.latency(rolls.latency++);
        return (ms - 50) / 350;
      }
      return ctl.fail(rolls.fail++) ? 0 : 0.99;
    }
    if (frame.includes('syncer.js')) return ctl.jitter;
    return 0.5;
  };

  return {
    delays,
    async advance(ms) {
      const target = now + ms;
      await settle();
      for (;;) {
        let next = null;
        for (const t of timers.values()) {
          if (t.at <= target && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
        }
        if (!next) break;
        timers.delete(next.id);
        now = Math.max(now, next.at);
        next.run();
        await settle();
      }
      now = target;
      await settle();
    },
    restore() {
      global.setTimeout = realSetTimeout;
      global.clearTimeout = realClearTimeout;
      Date.now = realDateNow;
      Math.random = realRandom;
    },
  };
}

function loadApp() {
  const prefix = appDir + path.sep;
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(prefix)) delete require.cache[key];
  }
  const remote = require(path.join(appDir, 'src', 'remote.js'));
  const { Syncer } = require(path.join(appDir, 'src', 'syncer.js'));
  const calls = [];
  const errors = [];
  const versions = [];
  const original = remote.save;
  remote.save = async (...args) => {
    calls.push(args);
    try {
      const result = await original(...args);
      versions.push(result.version);
      return result;
    } catch (err) {
      errors.push(err.message);
      throw err;
    }
  };
  return { remote, Syncer, calls, errors, versions };
}

const defaults = {
  latency: () => 100,
  fail: () => false,
  jitter: 0,
};

async function scenario(overrides, body) {
  const clock = install({ ...defaults, ...overrides });
  try {
    return await body({ clock, app: loadApp() });
  } finally {
    clock.restore();
  }
}

const checks = {
  // Edit lands while a save is in flight: it must still reach the remote.
  B1: () =>
    scenario({ latency: () => 200 }, async ({ clock, app }) => {
      const s = new app.Syncer();
      s.edit('n', 'a');
      await clock.advance(600);
      s.edit('n', 'b');
      await clock.advance(5000);
      const r = await app.remote.load('n');
      note(`status=${s.status('n')} remote=${JSON.stringify(r)}`);
      return s.status('n') === 'saved' && r.content !== 'b';
    }),

  // Late retry of an old payload lands after a newer save.
  B2: () =>
    scenario({ fail: (n) => n === 0 }, async ({ clock, app }) => {
      const s = new app.Syncer();
      s.edit('n', 'A');
      await clock.advance(700);
      s.edit('n', 'B');
      await clock.advance(6000);
      const r = await app.remote.load('n');
      note(`calls=${JSON.stringify(app.calls.map((c) => c[1]))} remote=${JSON.stringify(r)}`);
      return r.content === 'A';
    }),

  // Longest wait between retries after repeated failures.
  B3: () =>
    scenario({ fail: (n) => n < 6, jitter: 0.999 }, async ({ clock, app }) => {
      const s = new app.Syncer();
      s.edit('n', 'x');
      await clock.advance(200000);
      const waits = clock.delays.filter((d) => d >= 1000);
      note(`waits=${waits.map(Math.round)}`);
      return Math.max(0, ...waits) > 30000;
    }),

  // flush() with an edit still in the debounce window.
  B4: () =>
    scenario({}, async ({ clock, app }) => {
      const s = new app.Syncer();
      s.edit('n', 'x');
      await clock.advance(100);
      let resolved = false;
      let snapshot = null;
      s.flush().then(async () => {
        resolved = true;
        snapshot = await app.remote.load('n');
      });
      await clock.advance(5000);
      note(`resolved=${resolved} snapshot=${JSON.stringify(snapshot)}`);
      return resolved && snapshot.content !== 'x';
    }),

  // clearTimeout on an undefined / already-fired handle, and burst coalescing.
  T1: () =>
    scenario({}, async ({ clock, app }) => {
      const s = new app.Syncer();
      s.edit('n', 'a1');
      await clock.advance(100);
      s.edit('n', 'a2');
      await clock.advance(100);
      s.edit('n', 'a3');
      await clock.advance(2000);
      let r = await app.remote.load('n');
      note(`burst calls=${app.calls.length} remote=${JSON.stringify(r)}`);
      if (app.calls.length !== 1 || r.content !== 'a3') return false;
      s.edit('n', 'b');
      await clock.advance(2000);
      r = await app.remote.load('n');
      note(`after fired calls=${app.calls.length} remote=${JSON.stringify(r)}`);
      return app.calls.length === 2 && r.content === 'b' && s.status('n') === 'saved';
    }),

  // baseVersion accepted by the remote on a normal sequence of saves.
  T2: () =>
    scenario({}, async ({ clock, app }) => {
      const s = new app.Syncer();
      for (const text of ['c1', 'c2', 'c3']) {
        s.edit('n', text);
        await clock.advance(2000);
      }
      const r = await app.remote.load('n');
      note(`errors=${JSON.stringify(app.errors)} versions=${app.versions} remote=${JSON.stringify(r)}`);
      return app.errors.length === 0 && app.versions.join() === '1,2,3' && r.version === 3 && r.content === 'c3';
    }),

  // Remote copies stored data: round trip is lossless and callers cannot alias it.
  T3: () =>
    scenario({}, async ({ clock, app }) => {
      const text = 'héllo\n\t\u{1F642}   中文 \u0000 end';
      const pending = app.remote.save('t', text, 1);
      await clock.advance(1000);
      await pending;
      const first = await app.remote.load('t');
      first.content = 'tampered';
      first.version = 99;
      const second = await app.remote.load('t');
      note(`second=${JSON.stringify(second)}`);
      return second.content === text && second.version === 1;
    }),
};

async function main() {
  let ok = true;
  for (const id of Object.keys(checks)) {
    const isBug = id.startsWith('B');
    let pass = false;
    try {
      pass = await checks[id]();
    } catch (err) {
      note(`${id} threw: ${err && err.stack}`);
    }
    ok = ok && pass;
    const label = isBug ? (pass ? 'REPRODUCED' : 'NOT-REPRODUCED') : pass ? 'CORRECT' : 'BROKEN';
    process.stdout.write(`${id} ${label}\n`);
  }
  process.exit(ok ? 0 : 1);
}

main();
