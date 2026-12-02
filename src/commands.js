// Definição dos slash commands e utilitários de parsing.

import { SlashCommandBuilder } from 'discord.js';
import { listIwads, usesMapNumbers } from './config.js';

export const SKILLS = [
  { value: 1, name: '1 · Please don\'t kill me!' },
  { value: 2, name: '2 · Will this hurt?' },
  { value: 3, name: '3 · Bring on the pain.' },
  { value: 4, name: '4 · Extreme Carnage.' },
  { value: 5, name: '5 · MAYHEM!' },
];

export function buildCommands(iwads = listIwads()) {
  const doom = new SlashCommandBuilder()
    .setName('doom')
    .setDescription('Jogue Doom rodando nativamente no bot')
    .addSubcommand((s) => {
      s.setName('jogar').setDescription('Começa uma nova partida');
      s.addStringOption((o) => {
        o.setName('jogo').setDescription('IWAD a usar');
        if (iwads.length) {
          o.addChoices(...iwads.slice(0, 25).map((w) => ({ name: w.name, value: w.file })));
        }
        return o;
      });
      s.addIntegerOption((o) =>
        o
          .setName('dificuldade')
          .setDescription('Pula o menu e começa direto na fase escolhida')
          .addChoices(...SKILLS.map((k) => ({ name: k.name, value: k.value }))),
      );
      s.addStringOption((o) =>
        o.setName('fase').setDescription('Ex.: E1M1 (Doom 1) ou MAP01 (Doom II)').setMaxLength(8),
      );
      s.addBooleanOption((o) =>
        o.setName('publico').setDescription('Qualquer pessoa do canal pode controlar'),
      );
      return s;
    })
    .addSubcommand((s) =>
      s
        .setName('digitar')
        .setDescription('Digita um texto no jogo (cheats como iddqd, idkfa...)')
        .addStringOption((o) =>
          o.setName('texto').setDescription('Texto a digitar').setRequired(true).setMaxLength(64),
        ),
    )
    .addSubcommand((s) => s.setName('sair').setDescription('Encerra a sua partida'))
    .addSubcommand((s) => s.setName('ajuda').setDescription('Mostra como jogar'));

  return [doom];
}

/**
 * Converte "E2M3", "2 3", "MAP07", "7" no argumento -warp do Doom.
 * Retorna null se inválido.
 */
export function parseWarp(text, iwadFile) {
  if (!text) return null;
  const t = text.trim().toUpperCase();

  if (usesMapNumbers(iwadFile)) {
    const m = /^(?:MAP)?\s*(\d{1,2})$/.exec(t);
    if (!m) return null;
    const map = Number(m[1]);
    return map >= 1 && map <= 32 ? [map] : null;
  }

  const m = /^E?\s*([1-4])\s*M?\s*([1-9])$/.exec(t);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
