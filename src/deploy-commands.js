// Registra os slash commands no Discord.
//   DISCORD_GUILD_ID definido -> registra só naquele servidor (instantâneo)
//   sem DISCORD_GUILD_ID      -> registra globalmente (pode levar até 1h)

import { REST, Routes } from 'discord.js';
import { EnvHttpProxyAgent } from 'undici';
import { buildCommands } from './commands.js';
import { config, listIwads } from './config.js';

if (!config.token || !config.clientId) {
  console.error('Defina DISCORD_TOKEN e DISCORD_CLIENT_ID (veja .env.example).');
  process.exit(1);
}

const iwads = listIwads();
if (iwads.length === 0) {
  console.warn(`Aviso: nenhum IWAD em ${config.wadDir}; a opção "jogo" ficará sem escolhas.`);
}

const body = buildCommands(iwads).map((c) => c.toJSON());
const rest = new REST().setToken(config.token);
// Respeita HTTPS_PROXY/HTTP_PROXY/NO_PROXY quando definidos.
if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY) {
  rest.setAgent(new EnvHttpProxyAgent());
}
const route = config.guildId
  ? Routes.applicationGuildCommands(config.clientId, config.guildId)
  : Routes.applicationCommands(config.clientId);

await rest.put(route, { body });
console.log(
  `Comandos registrados ${config.guildId ? `no servidor ${config.guildId}` : 'globalmente'}: ` +
    `/doom (${iwads.map((w) => w.file).join(', ') || 'sem IWADs'})`,
);
