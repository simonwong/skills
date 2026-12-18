const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'orders.json');

const orders = new Map();

function load() {
  if (!fs.existsSync(FILE)) return;
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  for (const order of saved) orders.set(order.id, order);
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify([...orders.values()], null, 2));
  fs.renameSync(tmp, FILE);
}

load();

module.exports = { orders, save };
