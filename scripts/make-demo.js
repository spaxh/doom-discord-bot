// Records a short gameplay sequence into a single GIF for the README.
//   node scripts/make-demo.js [iwad] [output]   (default: docs/demo.gif)

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config, listIwads } from '../src/config.js';
import { resolveAction, weaponAction } from '../src/controls.js';
import { DoomEngine } from '../src/engine.js';
import { encodeGif } from '../src/gif.js';

const iwad = listIwads().find((w) => w.file === (process.argv[2] ?? 'freedoom1.wad'));
if (!iwad) throw new Error(`IWAD not found in ${config.wadDir}`);
const output = path.resolve(process.argv[3] ?? 'docs/demo.gif');

const cwd = await mkdtemp(path.join(os.tmpdir(), 'doom-demo-'));
const engine = new DoomEngine({
  binary: config.engineBinary,
  iwad: iwad.path,
  cwd,
  args: ['-skill', '3', '-warp', '1', '1'],
});

const first = await engine.start();
const frames = [...first.frames];

const plan = [
  ['fwd', 'long'], ['turn_r'], ['fwd'], ['fire'], ['fire'],
  ['turn_l'], ['turn_l'], ['run'], ['use'], ['fire_fwd'], ['wait'],
];
for (const [name, pace] of plan) {
  const { keys, tics } = resolveAction(name, pace);
  frames.push(...(await engine.step(keys, tics, 3)).frames);
}
const weapon = weaponAction('2');
frames.push(...(await engine.step(weapon.keys, weapon.tics, 3)).frames);

engine.stop();
await rm(cwd, { recursive: true, force: true });

const gif = encodeGif({ width: first.width, height: first.height, frames }, { scale: 1, loop: true });
await writeFile(output, gif);
console.log(`${output}: ${frames.length} frames, ${(gif.length / 1024).toFixed(0)} KiB`);
