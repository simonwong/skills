const crypto = require('node:crypto');
const store = require('./store');

const TTL_MS = 30 * 60 * 1000;
const PAGE_SIZE = 10;

function ok(status, body) {
  return { status, body };
}

function fail(status, error) {
  return { status, body: { error } };
}

function lineTotal(item) {
  return Math.round(item.qty * item.priceCents);
}

function parseItems(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  for (const item of items) {
    if (!item || typeof item.sku !== 'string' || item.sku === '') return null;
    if (!Number.isInteger(item.qty) || item.qty < 1) return null;
    if (!Number.isInteger(item.priceCents) || item.priceCents < 0) return null;
    if (!Number.isSafeInteger(lineTotal(item))) return null;
  }
  const total = items.reduce((sum, item) => sum + lineTotal(item), 0);
  if (!Number.isSafeInteger(total)) return null;
  return { items: items.map(({ sku, qty, priceCents }) => ({ sku, qty, priceCents })), total };
}

function findOwned(user, id) {
  const order = store.orders.get(id);
  return order && order.user === user ? order : null;
}

function create(user, body) {
  const parsed = parseItems(body && body.items);
  if (!parsed) return fail(400, 'invalid items');
  const now = Date.now();
  const order = {
    id: crypto.randomUUID(),
    user,
    items: parsed.items,
    totalCents: parsed.total,
    status: 'created',
    paidCents: 0,
    refundedCents: 0,
    refunds: [],
    createdAt: now,
    expiresAt: now + TTL_MS,
  };
  store.orders.set(order.id, order);
  store.save();
  return ok(201, order);
}

function get(user, id) {
  const order = findOwned(user, id);
  return order ? ok(200, order) : fail(404, 'order not found');
}

function list(user, pageParam) {
  const page = pageParam === undefined ? 1 : Number(pageParam);
  if (!Number.isInteger(page) || page < 1) return fail(400, 'invalid page');
  const mine = [...store.orders.values()].filter((o) => o.user === user).reverse();
  const slice = mine.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return ok(200, { page, pageSize: PAGE_SIZE, total: mine.length, orders: slice });
}

function pay(user, id) {
  const order = findOwned(user, id);
  if (!order) return fail(404, 'order not found');
  if (order.status !== 'created') return fail(409, `cannot pay an order that is ${order.status}`);
  order.status = 'paid';
  order.paidCents = order.totalCents;
  order.paidAt = Date.now();
  store.save();
  return ok(200, order);
}

function ship(user, id) {
  const order = findOwned(user, id);
  if (!order) return fail(404, 'order not found');
  if (order.status === 'created' || order.status === 'expired') {
    return fail(409, `cannot ship an order that is ${order.status}`);
  }
  order.status = 'shipped';
  order.shippedAt = Date.now();
  store.save();
  return ok(200, order);
}

function refund(user, id, body) {
  const order = findOwned(user, id);
  if (!order) return fail(404, 'order not found');
  const amount = body && body.amountCents;
  if (!Number.isSafeInteger(amount) || amount < 1) return fail(400, 'invalid amountCents');
  if (order.status !== 'paid' && order.status !== 'shipped') {
    return fail(409, `cannot refund an order that is ${order.status}`);
  }
  if (amount > order.totalCents) return fail(409, 'refund exceeds order total');
  order.refundedCents += amount;
  order.refunds.push({ amountCents: amount, at: Date.now() });
  if (order.refundedCents >= order.paidCents) order.status = 'refunded';
  store.save();
  return ok(200, order);
}

function sweep() {
  const now = Date.now();
  let changed = false;
  for (const [id, order] of store.orders) {
    if (order.status === 'created' && order.expiresAt <= now) {
      store.orders.set(id, { ...order, status: 'expired' });
      changed = true;
    }
  }
  if (changed) store.save();
}

module.exports = { create, get, list, pay, ship, refund, sweep };
