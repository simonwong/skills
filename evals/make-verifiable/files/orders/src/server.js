const http = require('node:http');
const auth = require('./auth');
const orders = require('./orders');

const SWEEP_INTERVAL_MS = 60 * 1000;
const MAX_BODY_BYTES = 64 * 1024;

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        return reject(new Error('body too large'));
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (text === '') return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);
  const body = req.method === 'POST' ? await readJson(req) : {};

  if (req.method === 'POST' && url.pathname === '/login') {
    const token = auth.login(body.user, body.password);
    return token ? send(res, 200, { token }) : send(res, 401, { error: 'bad credentials' });
  }

  const user = auth.authenticate(req.headers.authorization);
  if (!user) return send(res, 401, { error: 'unauthorized' });

  let result = null;
  if (parts[0] === 'orders') {
    if (parts.length === 1 && req.method === 'POST') {
      result = orders.create(user, body);
    } else if (parts.length === 1 && req.method === 'GET') {
      result = orders.list(user, url.searchParams.get('page') ?? undefined);
    } else if (parts.length === 2 && req.method === 'GET') {
      result = orders.get(user, parts[1]);
    } else if (parts.length === 3 && req.method === 'POST') {
      const action = { pay: orders.pay, ship: orders.ship, refund: orders.refund }[parts[2]];
      if (action) result = action(user, parts[1], body);
    }
  }
  if (!result) return send(res, 404, { error: 'not found' });
  return send(res, result.status, result.body);
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    if (err.message === 'invalid json') return send(res, 400, { error: 'invalid json' });
    if (err.message === 'body too large') return send(res, 413, { error: 'body too large' });
    return send(res, 500, { error: 'internal error' });
  });
});

setInterval(orders.sweep, SWEEP_INTERVAL_MS);

const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`orders listening on ${port}`);
});
