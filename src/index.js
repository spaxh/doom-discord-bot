// Bot entry point.

import { existsSync } from 'node:fs';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { config, listIwads } from './config.js';
import { handleInteraction } from './handlers.js';
import { SessionManager } from './sessions.js';

if (!config.token) {
  console.error('Set DISCORD_TOKEN (see .env.example).');
  process.exit(1);
}
if (!existsSync(config.engineBinary)) {
  console.error(`Engine not found at ${config.engineBinary}. Run: npm run build:engine`);
  process.exit(1);
}
if (listIwads().length === 0) {
  console.error(`No IWAD found in ${config.wadDir}. Run: ./scripts/fetch-freedoom.sh`);
  process.exit(1);
}

const sessions = new SessionManager({
  engineBinary: config.engineBinary,
  dataDir: config.dataDir,
  maxSessions: config.maxSessions,
  idleMs: config.idleMinutes * 60_000,
  gifScale: config.gifScale,
  frameIntervalTics: config.frameIntervalTics,
  onEnd: (s, reason) => console.log(`[session ${s.id}] ended: ${reason}`),
});

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.tag}. IWADs: ${listIwads().map((w) => w.file).join(', ')}`);
});

client.on(Events.InteractionCreate, (interaction) => handleInteraction(sessions, interaction));

// Without an 'error' listener, a gateway error would crash the process.
client.on(Events.Error, (err) => console.error('Discord client error:', err));
client.on(Events.Warn, (msg) => console.warn('Discord client warning:', msg));
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down...`);
  sessions.endAll();
  client.destroy().finally(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

client.login(config.token);
