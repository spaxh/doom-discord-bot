// Configuration from environment variables (and .env, when present).

import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (existsSync(path.join(ROOT, '.env'))) {
  process.loadEnvFile(path.join(ROOT, '.env'));
}

function int(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max} (got: ${raw})`);
  }
  return n;
}

const resolve = (p) => path.resolve(ROOT, p);

export const config = Object.freeze({
  token: process.env.DISCORD_TOKEN ?? '',
  clientId: process.env.DISCORD_CLIENT_ID ?? '',
  guildId: process.env.DISCORD_GUILD_ID ?? '',
  engineBinary: resolve(process.env.DOOM_ENGINE ?? 'engine/build/doom-engine'),
  wadDir: resolve(process.env.WAD_DIR ?? 'wads'),
  dataDir: resolve(process.env.DATA_DIR ?? 'data'),
  maxSessions: int('MAX_SESSIONS', 10, 1, 500),
  idleMinutes: int('IDLE_MINUTES', 10, 1, 24 * 60),
  gifScale: int('GIF_SCALE', 2, 1, 4),
  frameIntervalTics: int('FRAME_INTERVAL_TICS', 2, 1, 35),
});

const IWAD_NAMES = {
  'doom1.wad': 'Doom (shareware)',
  'doom.wad': 'The Ultimate Doom',
  'doom2.wad': 'Doom II',
  'plutonia.wad': 'Final Doom: Plutonia',
  'tnt.wad': 'Final Doom: TNT',
  'freedoom1.wad': 'Freedoom: Phase 1',
  'freedoom2.wad': 'Freedoom: Phase 2',
  'freedm.wad': 'FreeDM',
};

/** IWADs available in WAD_DIR: [{ file, name, path }]. */
export function listIwads(dir = config.wadDir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => IWAD_NAMES[f.toLowerCase()])
    .sort()
    .map((f) => ({ file: f, name: IWAD_NAMES[f.toLowerCase()], path: path.join(dir, f) }));
}

/** Games that use MAPxx maps (Doom II and friends) instead of ExMy. */
export function usesMapNumbers(file) {
  return /^(doom2|plutonia|tnt|freedoom2|freedm)\.wad$/i.test(file);
}
