const { RIDERS } = require('./riders');
const { saveScore, loadBest } = require('./save');

const COURSE_LENGTH = 3000;
const LANES = 5;
const MAX_COMBO = 10;
const SPAWN_AHEAD = 120;
const AIR_TIME = 800;
const CELEBRATION = 3000;

const ZONES = [
  { name: 'Sunny Summit', from: 0, rocks: 0.02, ramps: 0.006, bigRamps: 0 },
  { name: 'Ice Cave', from: 1000, rocks: 0.035, ramps: 0.008, bigRamps: 0 },
  { name: 'Aurora Village', from: 2000, rocks: 0.045, ramps: 0.012, bigRamps: 0.4 },
];

const CAMERAS = [
  { id: 'chase', label: 'Chase camera', view: 40 },
  { id: 'wide', label: 'Wide camera', view: 70 },
];

function zoneAt(dist) {
  let zone = ZONES[0];
  for (const z of ZONES) if (dist >= z.from) zone = z;
  return zone;
}

function createGame(riderId = 'clawd', camera = 0) {
  if (!RIDERS[riderId]) throw new Error(`Unknown rider: ${riderId}`);
  return {
    riderId,
    rider: RIDERS[riderId],
    state: 'running',
    dist: 0,
    lane: 2,
    speed: 0,
    score: 0,
    combo: 1,
    camera,
    rocks: [],
    ramps: [],
    spawnedTo: 30,
    steerWait: 0,
    boosting: false,
    shieldUntil: 0,
    airUntil: 0,
    jump: null,
    celebrateUntil: 0,
    pausedAt: 0,
    best: loadBest(riderId) || 0,
  };
}

function spawn(g) {
  while (g.spawnedTo < g.dist + SPAWN_AHEAD && g.spawnedTo < COURSE_LENGTH) {
    const zone = zoneAt(g.spawnedTo);
    const lane = Math.floor(Math.random() * LANES);
    if (Math.random() < zone.rocks) {
      g.rocks.push({ dist: g.spawnedTo, lane });
    } else if (Math.random() < zone.ramps) {
      g.ramps.push({ dist: g.spawnedTo, lane, big: Math.random() < zone.bigRamps });
    }
    g.spawnedTo += 1;
  }
}

function steer(g, dt, input) {
  g.steerWait -= dt;
  if (g.steerWait > 0) return;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (!dir) return;
  const next = g.lane + dir;
  if (next < 0 || next >= LANES) return;
  g.lane = next;
  g.steerWait = (input.boost ? 0.25 : 0.12) / g.rider.grip;
}

function land(g) {
  if (g.jump && !g.jump.tricked) g.combo = 1;
  g.jump = null;
}

function trick(g) {
  if (!g.jump || g.jump.tricked) return;
  g.jump.tricked = true;
  if (g.combo < MAX_COMBO) g.combo += g.jump.big ? 2 : 1;
}

function update(g, dt, input = {}) {
  const now = Date.now();
  if (g.state === 'celebrating') {
    if (now >= g.celebrateUntil) {
      saveScore(g.riderId, g.score);
      g.best = Math.max(g.best, g.score);
      g.state = 'finished';
    }
    return;
  }
  if (g.state !== 'running') return;
  if (dt > 0.1) dt = 0.1;

  spawn(g);
  steer(g, dt, input);

  if (input.boost) g.shieldUntil = now + g.rider.shield * 1000;
  g.boosting = Boolean(input.boost);

  const target = g.rider.topSpeed * (g.boosting ? g.rider.boost : 1);
  if (g.speed < target) g.speed = Math.min(target, g.speed + g.rider.accel * dt);
  else g.speed = Math.max(target, g.speed - g.rider.accel * 2 * dt);

  const from = g.dist;
  g.dist += g.speed * dt;
  g.score += (g.dist - from) * g.combo;

  const airborne = now < g.airUntil;
  if (!airborne && g.jump) land(g);
  if (input.trick && airborne) trick(g);

  if (!airborne) {
    for (const ramp of g.ramps) {
      if (ramp.lane === g.lane && ramp.dist > from && ramp.dist <= g.dist) {
        g.airUntil = now + AIR_TIME;
        g.jump = { big: ramp.big, tricked: false };
        break;
      }
    }
  }

  if (now >= g.airUntil && now >= g.shieldUntil) {
    for (const rock of g.rocks) {
      if (rock.lane === g.lane && rock.dist > from && rock.dist <= g.dist) {
        g.state = 'crashed';
        return;
      }
    }
  }

  for (let i = g.rocks.length - 1; i >= 0; i--) {
    if (g.rocks[i].dist < g.dist - 5) g.rocks.splice(i, 1);
  }
  for (let i = g.ramps.length - 1; i >= 0; i--) {
    if (g.ramps[i].dist < g.dist - 5) g.ramps.splice(i, 1);
  }

  if (g.dist >= COURSE_LENGTH) {
    g.dist = COURSE_LENGTH;
    g.state = 'celebrating';
    g.celebrateUntil = now + CELEBRATION;
  }
}

function pause(g) {
  g.resumeTo = g.state;
  g.state = 'paused';
  g.pausedAt = Date.now();
}

function resume(g) {
  const away = Date.now() - g.pausedAt;
  g.airUntil += away;
  g.shieldUntil += away;
  g.celebrateUntil += away;
  g.state = g.resumeTo;
}

function handleKey(g, key) {
  if (key === 'v') {
    g.camera = (g.camera + 1) % CAMERAS.length;
  } else if (key === 'p') {
    if (g.state === 'paused') resume(g);
    else if (g.state === 'running' || g.state === 'celebrating') pause(g);
  } else if (key === 'r') {
    if (g.state === 'paused' || g.state === 'crashed' || g.state === 'finished') {
      Object.assign(g, createGame(g.riderId, g.camera));
    }
  }
}

function pauseMenu(g) {
  return [
    'PAUSED',
    `Rider: ${g.rider.name}`,
    `Camera: ${CAMERAS[0].label}`,
    'p resume   r restart   v camera   q quit',
  ];
}

module.exports = {
  COURSE_LENGTH, LANES, MAX_COMBO, ZONES, CAMERAS,
  createGame, update, handleKey, pauseMenu, zoneAt,
};
