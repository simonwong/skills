const crypto = require('node:crypto');

const USERS = { alice: 'wonderland', bob: 'builder' };
const sessions = new Map();

function login(user, password) {
  if (typeof user !== 'string' || typeof password !== 'string') return null;
  if (!Object.hasOwn(USERS, user) || USERS[user] !== password) return null;
  const sid = crypto.randomUUID();
  const secret = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, { user, secret });
  return `${sid}.${secret}`;
}

function authenticate(header) {
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length);
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const session = sessions.get(token.slice(0, dot));
  if (!session) return null;
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(session.secret);
  if (given.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(given, expected)) return null;
  return session.user;
}

module.exports = { login, authenticate };
