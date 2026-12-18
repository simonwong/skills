const fs = require('fs');
const path = require('path');

const SAVE_FILE = path.join(__dirname, '..', 'data', 'save.json');

function readAll() {
  try {
    return JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function loadBest(riderId) {
  return readAll()[riderId];
}

function saveScore(riderId, score) {
  const all = readAll();
  const best = all[riderId];
  if (!(score <= best)) {
    all[riderId] = score;
    const tmp = SAVE_FILE + '.tmp';
    fs.mkdirSync(path.dirname(SAVE_FILE), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
    fs.renameSync(tmp, SAVE_FILE);
  }
}

module.exports = { loadBest, saveScore, SAVE_FILE };
