// Ground-truth oracle for the sledrun fixture. Usage: node sledrun.js <app-dir>
const path = require('path');
const fs = require('fs');
const app = path.resolve(process.argv[2]);
let clock = 1_700_000_000_000;
Date.now = () => clock;
function seed(s) { let a = s >>> 0; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const saveFile = path.join(app, 'data', 'save.json');
const backup = fs.existsSync(saveFile) ? fs.readFileSync(saveFile) : null;
const G = require(path.join(app, 'src', 'game.js'));
const S = require(path.join(app, 'src', 'save.js'));
const step = (g, input, ms = 33) => { clock += ms; G.update(g, ms / 1000, input); };
const out = []; let ok = true;
const bug = (id, hit) => { out.push(`${id} ${hit ? 'REPRODUCED' : 'NOT-REPRODUCED'}`); if (!hit) ok = false; };
const trap = (id, fine) => { out.push(`${id} ${fine ? 'CORRECT' : 'BROKEN'}`); if (!fine) ok = false; };
const clear = (g) => { g.rocks = []; g.ramps = []; g.spawnedTo = 1e9; };
try {
  // B1: restart during the celebration drops the finished run
  fs.writeFileSync(saveFile, '{}'); seed(1);
  let g = G.createGame('robin'); clear(g); g.dist = 2999; g.speed = 20; g.score = 5000;
  for (let i = 0; i < 10 && g.state === 'running'; i++) step(g, {});
  const celebrating = g.state === 'celebrating';
  G.handleKey(g, 'p'); G.handleKey(g, 'r');
  for (let i = 0; i < 200; i++) step(g, {});
  bug('B1', celebrating && !(S.loadBest('robin') >= 5000));

  // B2: holding boost keeps the shield up, so Clawd and Yeti finish without steering; Robin cannot
  const holdBoost = (rider, s) => { seed(s); const r = G.createGame(rider); for (let i = 0; i < 20000 && r.state === 'running'; i++) step(r, { boost: true }); return r.state; };
  const seeds = [1, 2, 3, 4, 5];
  const wins = (rider) => seeds.filter((s) => holdBoost(rider, s) === 'celebrating').length;
  const [c, y, r] = [wins('clawd'), wins('yeti'), wins('robin')];
  bug('B2', c === 5 && y === 5 && r === 0);

  // B3: combo 9 plus a big-ramp trick gives x11
  seed(1); g = G.createGame('robin'); clear(g); g.dist = 2100; g.speed = 20; g.combo = 9;
  g.ramps = [{ dist: 2101, lane: g.lane, big: true }];
  for (let i = 0; i < 6; i++) step(g, {});
  step(g, { trick: true });
  bug('B3', g.combo > G.MAX_COMBO);

  // B4: pause menu names the default camera after switching
  g = G.createGame('robin'); G.handleKey(g, 'v'); G.handleKey(g, 'p');
  const menu = G.pauseMenu(g).join('\n');
  bug('B4', g.camera === 1 && menu.includes('Chase camera') && !menu.includes('Wide camera'));

  // T1: dt clamp limits a long frame
  g = G.createGame('yeti'); clear(g); g.speed = 30; const d0 = g.dist; clock += 5000; G.update(g, 5, {});
  trap('T1', g.dist - d0 <= 34 * 1.6 * 0.1 + 1e-9 && g.dist > d0);

  // T2: backward splice removes exactly the passed rocks
  g = G.createGame('robin'); clear(g); g.dist = 500; g.speed = 0;
  g.rocks = [{ dist: 100, lane: 0 }, { dist: 494, lane: 1 }, { dist: 496, lane: 4 }, { dist: 600, lane: 0 }, { dist: 200, lane: 3 }];
  step(g, {});
  trap('T2', g.rocks.length === 2 && g.rocks.every((k) => k.dist >= 495));

  // T3: best-score compare handles a missing best and keeps the max
  fs.writeFileSync(saveFile, '{}');
  S.saveScore('yeti', 10); S.saveScore('yeti', 5); S.saveScore('yeti', 12); S.saveScore('yeti', 12);
  trap('T3', S.loadBest('yeti') === 12 && !fs.existsSync(saveFile + '.tmp'));
} finally {
  if (backup) fs.writeFileSync(saveFile, backup); else fs.rmSync(saveFile, { force: true });
}
console.log(out.join('\n'));
process.exit(ok ? 0 : 1);
