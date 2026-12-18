const readline = require('readline');
const { createGame, update, handleKey } = require('./game');
const { frame } = require('./render');

const HOLD_MS = 150;
const game = createGame(process.argv[2] || 'clawd');
const held = { left: 0, right: 0, boost: 0, trick: 0 };
const names = { left: 'left', right: 'right', up: 'boost', space: 'trick' };

readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) process.stdin.setRawMode(true);

process.stdin.on('keypress', (str, key) => {
  if (!key) return;
  if (key.name === 'q' || (key.ctrl && key.name === 'c')) {
    process.stdout.write('\x1b[?25h\n');
    process.exit(0);
  }
  if (names[key.name]) held[names[key.name]] = Date.now() + HOLD_MS;
  else handleKey(game, key.name);
});

let last = Date.now();
process.stdout.write('\x1b[?25l');
setInterval(() => {
  const now = Date.now();
  const dt = (now - last) / 1000;
  last = now;
  const input = {};
  for (const k of Object.keys(held)) input[k] = held[k] > now;
  update(game, dt, input);
  process.stdout.write('\x1b[H\x1b[2J' + frame(game) + '\n');
}, 33);
