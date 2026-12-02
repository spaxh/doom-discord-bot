// End-to-end test without Discord: starts the native engine, plays a bit
// and saves the GIFs to out/ for visual inspection.
//   node scripts/smoke-test.js [iwad]

import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildCommands } from '../src/commands.js';
import { config, listIwads } from '../src/config.js';
import { buildComponents, resolveAction, weaponAction } from '../src/controls.js';
import { SessionManager } from '../src/sessions.js';

const iwads = listIwads();
const iwad = iwads.find((w) => w.file === process.argv[2]) ?? iwads[0];
if (!iwad) throw new Error(`no IWAD in ${config.wadDir}`);

// Checks that the Discord payloads build without errors.
buildCommands(iwads).forEach((c) => c.toJSON());
buildComponents('test', 'normal').forEach((r) => r.toJSON());

const outDir = path.resolve('out');
const dataDir = path.join(outDir, 'data');
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const manager = new SessionManager({
  engineBinary: config.engineBinary,
  dataDir,
  maxSessions: 2,
  idleMs: 60_000,
  gifScale: config.gifScale,
  frameIntervalTics: config.frameIntervalTics,
});

const t0 = performance.now();
const warp = /2|freedm/.test(iwad.file) ? [1] : [1, 1];
const { session, gif } = await manager.create({
  owner: { id: 'smoke', name: 'smoke' },
  iwad,
  skill: 3,
  warp,
});
await writeFile(path.join(outDir, '00-start.gif'), gif);

const plan = [
  ['fwd'], ['turn_l'], ['fire'], ['run'], ['turn_r'], ['use'], ['fire_fwd'],
  ['weapon', '1'], ['fire'], ['map'], ['map'], ['esc'], ['esc'],
];

let n = 1;
for (const [name, value] of plan) {
  const action = name === 'weapon' ? weaponAction(value) : resolveAction(name, 'normal');
  const t = performance.now();
  const out = await manager.step(session, action);
  const file = `${String(n++).padStart(2, '0')}-${name}${value ?? ''}.gif`;
  await writeFile(path.join(outDir, file), out);
  console.log(`${file.padEnd(18)} ${(out.length / 1024).toFixed(0).padStart(5)} KiB  ${(performance.now() - t).toFixed(0)} ms`);
}

const cheat = await manager.type(session, 'iddqd');
await writeFile(path.join(outDir, `${String(n).padStart(2, '0')}-iddqd.gif`), cheat);

manager.endAll('end of test');
console.log(`OK: ${iwad.file}, ${n} GIFs in ${outDir} (${(performance.now() - t0).toFixed(0)} ms total)`);
