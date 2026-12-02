// Slash command definition and parsing helpers.
//
// Names and descriptions are in English and carry pt-BR localizations, so
// Portuguese Discord clients see /doom jogar, /doom digitar, etc. Discord
// always hands the bot the base (English) names.

import { SlashCommandBuilder } from 'discord.js';
import { listIwads, usesMapNumbers } from './config.js';
import { localizations, t } from './i18n.js';

// Skill names as shown by Freedoom, the default IWAD.
export const SKILLS = [
  { value: 1, name: "1 · Please don't kill me!" },
  { value: 2, name: '2 · Will this hurt?' },
  { value: 3, name: '3 · Bring on the pain.' },
  { value: 4, name: '4 · Extreme Carnage.' },
  { value: 5, name: '5 · MAYHEM!' },
];

// Localized names of subcommands and options (Discord requires lowercase).
const PT_NAMES = {
  play: 'jogar',
  type: 'digitar',
  quit: 'sair',
  help: 'ajuda',
  game: 'jogo',
  skill: 'dificuldade',
  map: 'fase',
  public: 'publico',
  text: 'texto',
};

/** Sets name + description (with their localizations) on any builder. */
function describe(builder, name, key) {
  builder.setName(name).setDescription(t('en', key)).setDescriptionLocalizations(localizations(key));
  if (PT_NAMES[name]) builder.setNameLocalizations({ 'pt-BR': PT_NAMES[name] });
  return builder;
}

export function buildCommands(iwads = listIwads()) {
  const doom = describe(new SlashCommandBuilder(), 'doom', 'cmd.doom')
    .addSubcommand((s) => {
      describe(s, 'play', 'cmd.play');
      s.addStringOption((o) => {
        describe(o, 'game', 'cmd.play.game');
        if (iwads.length) {
          o.addChoices(...iwads.slice(0, 25).map((w) => ({ name: w.name, value: w.file })));
        }
        return o;
      });
      s.addIntegerOption((o) =>
        describe(o, 'skill', 'cmd.play.skill').addChoices(
          ...SKILLS.map((k) => ({ name: k.name, value: k.value })),
        ),
      );
      s.addStringOption((o) => describe(o, 'map', 'cmd.play.map').setMaxLength(8));
      s.addBooleanOption((o) => describe(o, 'public', 'cmd.play.public'));
      return s;
    })
    .addSubcommand((s) =>
      describe(s, 'type', 'cmd.type').addStringOption((o) =>
        describe(o, 'text', 'cmd.type.text').setRequired(true).setMaxLength(64),
      ),
    )
    .addSubcommand((s) => describe(s, 'quit', 'cmd.quit'))
    .addSubcommand((s) => describe(s, 'help', 'cmd.help'));

  return [doom];
}

/**
 * Turns "E2M3", "2 3", "MAP07" or "7" into Doom's -warp arguments.
 * Returns null when invalid.
 */
export function parseWarp(text, iwadFile) {
  if (!text) return null;
  const s = text.trim().toUpperCase();

  if (usesMapNumbers(iwadFile)) {
    const m = /^(?:MAP)?\s*(\d{1,2})$/.exec(s);
    if (!m) return null;
    const map = Number(m[1]);
    return map >= 1 && map <= 32 ? [map] : null;
  }

  const m = /^E?\s*([1-4])\s*M?\s*([1-9])$/.exec(s);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
