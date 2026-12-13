// Verifies with raycasts that no spawn can see another spawn or the enemy's starting area.
// Run: node tools/verify-spawns.js
import { SPAWNS, ALCOVE_X, SPAWN_Z, PLAYER, lineBlocked, positionFree, bodyPoints } from '../shared/map.js';

export function verifySpawns() {
  const problems = [];
  const all = [...SPAWNS.atk.map(s => ({ ...s, side: 'atk' })), ...SPAWNS.def.map(s => ({ ...s, side: 'def' }))];
  // Starting area = every alcove of a side, sampled on a grid from the back wall to the alcove mouth
  const area = side => {
    const sgn = side === 'atk' ? 1 : -1, pts = [];
    for (const cx of ALCOVE_X) for (let dx = -1.1; dx <= 1.1; dx += 0.55) for (let dz = 0; dz <= 3.6; dz += 0.6)
      for (const y of [0.2, 0.9, 1.7]) pts.push([cx + dx, y, sgn * (SPAWN_Z + 0.6 - dz)]);
    return pts;
  };
  const areas = { atk: area('atk'), def: area('def') };
  let rays = 0;
  for (const s of all) {
    if (!positionFree(s.x, 0.01, s.z)) problems.push(`spawn ${s.side} ${s.x} is inside geometry`);
    for (const eyeY of [PLAYER.eye, PLAYER.crouchEye, PLAYER.eye + 0.9 /* mid-jump */]) {
      const eye = [s.x, eyeY, s.z];
      for (const o of all) {
        if (o === s) continue;
        for (const p of bodyPoints([o.x, 0, o.z], false)) { rays++; if (!lineBlocked(eye, p)) problems.push(`${s.side}@${s.x} sees ${o.side}@${o.x}`); }
      }
      const enemy = s.side === 'atk' ? 'def' : 'atk';
      for (const p of areas[enemy]) { rays++; if (!lineBlocked(eye, p)) problems.push(`${s.side}@${s.x} sees enemy area at ${p.map(v => v.toFixed(1))}`); }
    }
  }
  return { ok: problems.length === 0, problems: [...new Set(problems)], rays, spawns: all.length };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('verify-spawns.js')) {
  const r = verifySpawns();
  console.log(`Spawn check: ${r.spawns} spawns, ${r.rays} raycasts -> ${r.ok ? 'OK (no spawn can see another spawn or the enemy start area)' : 'FAILED'}`);
  r.problems.slice(0, 30).forEach(p => console.log('  ' + p));
  if (!r.ok) process.exit(1);
}
