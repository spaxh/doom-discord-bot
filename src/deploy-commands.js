// Registers the slash commands with Discord.
//   DISCORD_GUILD_ID set   -> registers only in that server (instant)
//   no DISCORD_GUILD_ID    -> registers globally (may take up to 1 h)

import { REST, Routes } from 'discord.js';
import { EnvHttpProxyAgent } from 'undici';
import { buildCommands } from './commands.js';
import { config, listIwads } from './config.js';

if (!config.token || !config.clientId) {
  console.error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID (see .env.example).');
  process.exit(1);
}

const iwads = listIwads();
if (iwads.length === 0) {
  console.warn(`Warning: no IWAD in ${config.wadDir}; the "game" option will have no choices.`);
}

const body = buildCommands(iwads).map((c) => c.toJSON());
const rest = new REST().setToken(config.token);
// Honors HTTPS_PROXY/HTTP_PROXY/NO_PROXY when set.
if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY) {
  rest.setAgent(new EnvHttpProxyAgent());
}
const route = config.guildId
  ? Routes.applicationGuildCommands(config.clientId, config.guildId)
  : Routes.applicationCommands(config.clientId);

await rest.put(route, { body });
console.log(
  `Commands registered ${config.guildId ? `in server ${config.guildId}` : 'globally'}: ` +
    `/doom (${iwads.map((w) => w.file).join(', ') || 'no IWADs'})`,
);
