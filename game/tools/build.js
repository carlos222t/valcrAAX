// Assembles the static site for Vercel into game/dist.
// Set VALCRUX_WS_URL (for example wss://your-server.example.com/ws) to turn on online play.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const game = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(game, 'dist');
const copy = (from, to) => fs.cpSync(path.join(game, from), path.join(dist, to), { recursive: true });

fs.rmSync(dist, { recursive: true, force: true });
copy('menu', '.');
copy('public', 'play');
copy('shared', 'shared');
copy('server', 'server');
for (const f of ['three.module.js', 'three.core.js']) copy(`node_modules/three/build/${f}`, `lib/three/${f}`);

const server = process.env.VALCRUX_WS_URL || '';
fs.writeFileSync(path.join(dist, 'play', 'config.js'), `window.VALCRUX_CONFIG = ${JSON.stringify({ online: !!server, server })};\n`);
console.log(`Built dist/ (online play: ${server ? 'on' : 'off'})`);
