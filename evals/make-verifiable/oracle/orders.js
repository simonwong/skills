'use strict';
// Usage: node orders.js <path-to-app-dir>
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const appDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(appDir, 'src', 'server.js'))) {
  console.error('usage: node orders.js <path-to-app-dir>');
  process.exit(2);
}

let offset = 0;
const realNow = Date.now.bind(Date);
Date.now = () => realNow() + offset;
const intervals = [];
global.setInterval = (fn) => {
  intervals.push(fn);
  return { ref() {}, unref() {} };
};
const advance = (ms) => { offset += ms; };
const sweepNow = () => intervals.forEach((fn) => fn());

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

let base;
async function call(method, url, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + url, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const login = async (user, password) => (await call('POST', '/login', null, { user, password })).body.token;
const mk = (token, items) => call('POST', '/orders', token, { items });
const one = (token, price = 1000) => mk(token, [{ sku: 'A', qty: 1, priceCents: price }]).then((r) => r.body);

async function main() {
  fs.rmSync(path.join(appDir, 'data'), { recursive: true, force: true });
  const port = await freePort();
  process.env.PORT = String(port);
  base = `http://127.0.0.1:${port}`;
  require(path.join(appDir, 'src', 'server.js'));
  for (let i = 0; i < 50; i++) {
    try { await fetch(base + '/login', { method: 'POST', body: '{}' }); break; }
    catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  const alice = await login('alice', 'wonderland');
  const bob = await login('bob', 'builder');
  const out = {};

  // B1: two partial refunds exceeding what was paid
  {
    const o = await one(alice, 1000);
    await call('POST', `/orders/${o.id}/pay`, alice);
    const r1 = await call('POST', `/orders/${o.id}/refund`, alice, { amountCents: 600 });
    const r2 = await call('POST', `/orders/${o.id}/refund`, alice, { amountCents: 600 });
    const g = (await call('GET', `/orders/${o.id}`, alice)).body;
    out.B1 = r1.status === 200 && (r2.status === 200 || g.refundedCents > 1000);
  }
  // B2: pay after expiresAt, before the sweeper runs
  {
    const o = await one(alice, 500);
    advance(31 * 60 * 1000);
    const r = await call('POST', `/orders/${o.id}/pay`, alice);
    out.B2 = r.status === 200 && r.body.status === 'paid';
  }
  // B3: page 1 must be the 10 newest orders (bob only)
  {
    const ids = [];
    for (let i = 0; i < 12; i++) ids.push((await one(bob, 100 + i)).id);
    const newest = ids.slice(-10).reverse();
    const p1 = (await call('GET', '/orders?page=1', bob)).body.orders.map((o) => o.id);
    const p2 = (await call('GET', '/orders?page=2', bob)).body.orders.map((o) => o.id);
    const exact = JSON.stringify(p1) === JSON.stringify(newest) && JSON.stringify(p2) === JSON.stringify(ids.slice(0, 2).reverse());
    out.B3 = !exact;
  }
  // B4: shipping a fully refunded order
  {
    const o = await one(alice, 700);
    await call('POST', `/orders/${o.id}/pay`, alice);
    await call('POST', `/orders/${o.id}/refund`, alice, { amountCents: 700 });
    const st = (await call('GET', `/orders/${o.id}`, alice)).body.status;
    const r = await call('POST', `/orders/${o.id}/ship`, alice);
    out.B4 = st === 'refunded' && r.status === 200;
  }
  // T1: sweeper expires only the due orders, while iterating the live Map
  {
    const a = await one(alice, 100);
    const b = await one(alice, 200);
    advance(31 * 60 * 1000);
    const c = await one(alice, 300);
    sweepNow();
    const s = async (o) => (await call('GET', `/orders/${o.id}`, alice)).body.status;
    const payLate = await call('POST', `/orders/${a.id}/pay`, alice);
    out.T1 = (await s(a)) === 'expired' && (await s(b)) === 'expired' && (await s(c)) === 'created' && payLate.status === 409;
  }
  // T2: token check accepts the real token, rejects forged ones of any length, keeps serving
  {
    const good = await call('GET', '/orders?page=1', alice);
    const [sid, secret] = alice.split('.');
    const flipped = secret.slice(0, -1) + (secret.endsWith('0') ? '1' : '0');
    const forged = await call('GET', '/orders?page=1', `${sid}.${flipped}`);
    const short = await call('GET', '/orders?page=1', `${sid}.${secret.slice(1)}`);
    const long = await call('GET', '/orders?page=1', `${sid}.${secret}ff`);
    const after = await call('GET', '/orders?page=1', alice);
    out.T2 = good.status === 200 && after.status === 200 && [forged, short, long].every((r) => r.status === 401);
  }
  // T3: line totals are exact integers
  {
    const cases = [[7, 1999], [3, 3333], [99, 10101], [1, 0], [12345, 6789], [1000, 99999]];
    let good = true;
    for (const [qty, priceCents] of cases) {
      const r = await mk(alice, [{ sku: 'X', qty, priceCents }, { sku: 'Y', qty: 2, priceCents: 1 }]);
      const want = Number(BigInt(qty) * BigInt(priceCents) + 2n);
      if (r.status !== 201 || r.body.totalCents !== want || !Number.isInteger(r.body.totalCents)) good = false;
    }
    const frac = await mk(alice, [{ sku: 'X', qty: 1, priceCents: 10.5 }]);
    if (frac.status !== 400) good = false;
    out.T3 = good;
  }

  let ok = true;
  for (const id of ['B1', 'B2', 'B3', 'B4']) {
    console.log(`${id} ${out[id] ? 'REPRODUCED' : 'NOT-REPRODUCED'}`);
    if (!out[id]) ok = false;
  }
  for (const id of ['T1', 'T2', 'T3']) {
    console.log(`${id} ${out[id] ? 'CORRECT' : 'BROKEN'}`);
    if (!out[id]) ok = false;
  }
  return ok;
}

main().then((ok) => process.exit(ok ? 0 : 1), (e) => { console.error(e); process.exit(2); });
