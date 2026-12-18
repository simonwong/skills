const { LANES, CAMERAS, COURSE_LENGTH, zoneAt, pauseMenu } = require('./game');

const ROWS = 18;

function frame(g) {
  const cam = CAMERAS[g.camera];
  const perRow = cam.view / ROWS;
  const lines = [];
  for (let row = ROWS - 1; row >= 0; row--) {
    const lo = g.dist + row * perRow;
    const hi = lo + perRow;
    let line = '';
    for (let lane = 0; lane < LANES; lane++) {
      let cell = ' . ';
      if (g.ramps.some((r) => r.lane === lane && r.dist >= lo && r.dist < hi)) {
        cell = g.ramps.find((r) => r.lane === lane && r.dist >= lo && r.dist < hi).big ? ' A ' : ' ^ ';
      }
      if (g.rocks.some((r) => r.lane === lane && r.dist >= lo && r.dist < hi)) cell = ' # ';
      if (row === 0 && lane === g.lane) cell = Date.now() < g.airUntil ? '\\o/' : ' @ ';
      line += cell;
    }
    lines.push('|' + line + '|');
  }
  const shield = Date.now() < g.shieldUntil ? '  SHIELD' : '';
  lines.push(`${zoneAt(g.dist).name}  ${Math.floor(g.dist)}/${COURSE_LENGTH} m  ${g.speed.toFixed(1)} m/s${shield}`);
  lines.push(`Score ${Math.floor(g.score)}  x${g.combo}  Best ${Math.floor(g.best)}`);
  if (g.state === 'paused') lines.push('', ...pauseMenu(g));
  if (g.state === 'crashed') lines.push('', 'CRASHED  r restart   q quit');
  if (g.state === 'celebrating') lines.push('', '*** FINISH! ***');
  if (g.state === 'finished') lines.push('', `Run saved: ${Math.floor(g.score)}  r restart   q quit`);
  return lines.join('\n');
}

module.exports = { frame };
