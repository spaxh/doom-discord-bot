// Ponto de entrada do bot.

import { existsSync } from 'node:fs';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { config, listIwads } from './config.js';
import { handleInteraction } from './handlers.js';
import { SessionManager } from './sessions.js';

if (!config.token) {
  console.error('Defina DISCORD_TOKEN (veja .env.example).');
  process.exit(1);
}
if (!existsSync(config.engineBinary)) {
  console.error(`Motor não encontrado em ${config.engineBinary}. Rode: npm run build:engine`);
  process.exit(1);
}
if (listIwads().length === 0) {
  console.error(`Nenhum IWAD encontrado em ${config.wadDir}. Rode: ./scripts/fetch-freedoom.sh`);
  process.exit(1);
}

const sessions = new SessionManager({
  engineBinary: config.engineBinary,
  dataDir: config.dataDir,
  maxSessions: config.maxSessions,
  idleMs: config.idleMinutes * 60_000,
  gifScale: config.gifScale,
  frameIntervalTics: config.frameIntervalTics,
  onEnd: (s, reason) => console.log(`[sessão ${s.id}] encerrada: ${reason}`),
});

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (c) => {
  console.log(`Conectado como ${c.user.tag}. IWADs: ${listIwads().map((w) => w.file).join(', ')}`);
});

client.on(Events.InteractionCreate, (interaction) => handleInteraction(sessions, interaction));

function shutdown() {
  console.log('Desligando...');
  sessions.endAll();
  client.destroy().finally(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

client.login(config.token);
