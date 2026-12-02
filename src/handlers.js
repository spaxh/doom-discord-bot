// Discord interaction handling (commands, buttons and menus).
// Every reply is in the language of the user who triggered it (see i18n.js).

import { AttachmentBuilder, EmbedBuilder, MessageFlags } from 'discord.js';
import { parseWarp, SKILLS } from './commands.js';
import { listIwads } from './config.js';
import {
  buildComponents,
  PACES,
  paceLabel,
  parseCustomId,
  resolveAction,
  weaponAction,
} from './controls.js';
import { EngineExitedError } from './engine.js';
import { t } from './i18n.js';
import { SessionLimitError } from './sessions.js';

function gameMessage(session, gif, locale, note) {
  const mode = t(locale, session.isPublic ? 'publicGame' : 'privateGame');
  const embed = new EmbedBuilder()
    .setColor(0xb71c1c)
    .setTitle(session.iwad.name)
    .setImage('attachment://doom.gif')
    .setFooter({ text: `${session.owner.name} · ${mode} · ${paceLabel(session.pace, locale)}` });
  if (note) embed.setDescription(note);

  return {
    embeds: [embed],
    files: [new AttachmentBuilder(gif, { name: 'doom.gif' })],
    attachments: [],
    components: buildComponents(session.id, session.pace, { locale }),
  };
}

function endedMessage(sessionId, locale, text = t(locale, 'ended')) {
  return {
    content: text,
    components: buildComponents(sessionId, 'normal', { disabled: true, locale }),
  };
}

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });

function describeError(err, locale) {
  if (err instanceof SessionLimitError) return t(locale, 'sessionLimit', { max: err.max });
  if (err instanceof EngineExitedError) return t(locale, 'engineExited');
  return t(locale, 'genericError');
}

// ---------------------------------------------------------------------------
// Slash commands

async function handleCommand(sessions, interaction) {
  if (interaction.commandName !== 'doom') return;
  const sub = interaction.options.getSubcommand();
  const { user, locale } = interaction;

  if (sub === 'help') {
    return interaction.reply(ephemeral(t(locale, 'help')));
  }

  if (sub === 'quit') {
    const s = sessions.getByOwner(user.id);
    if (!s) return interaction.reply(ephemeral(t(locale, 'noSession')));
    sessions.end(s, 'ended by the player');
    return interaction.reply(ephemeral(t(locale, 'endedShort')));
  }

  if (sub === 'type') {
    const s = sessions.getByOwner(user.id);
    if (!s) return interaction.reply(ephemeral(t(locale, 'noSession')));
    if (s.busy) return interaction.reply(ephemeral(t(locale, 'busy')));
    await interaction.deferReply();
    const gif = await sessions.type(s, interaction.options.getString('text', true));
    if (!gif) return interaction.editReply(t(locale, 'busyAfter'));
    return interaction.editReply(gameMessage(s, gif, locale));
  }

  if (sub === 'play') {
    const iwads = listIwads();
    if (iwads.length === 0) return interaction.reply(ephemeral(t(locale, 'noIwads')));
    const file = interaction.options.getString('game') ?? iwads[0].file;
    const iwad = iwads.find((w) => w.file === file);
    if (!iwad) return interaction.reply(ephemeral(t(locale, 'iwadMissing', { file })));

    const mapText = interaction.options.getString('map');
    const warp = parseWarp(mapText, iwad.file);
    if (mapText && !warp) {
      return interaction.reply(ephemeral(t(locale, 'invalidMap', { text: mapText })));
    }
    let skill = interaction.options.getInteger('skill');
    if (warp && !skill) skill = 3;

    await interaction.deferReply();
    const { session, gif } = await sessions.create({
      owner: { id: user.id, name: user.displayName ?? user.username },
      iwad,
      isPublic: interaction.options.getBoolean('public') ?? false,
      skill,
      // -skill alone does not skip the menu: Doom needs -warp for that.
      warp: warp ?? (skill ? firstMap(iwad.file) : null),
    });
    console.log(`[session ${session.id}] ${user.username} started ${iwad.file}`);

    const note = skill
      ? t(locale, 'skillNote', { skill: SKILLS[skill - 1].name })
      : t(locale, 'titleNote');
    return interaction.editReply(gameMessage(session, gif, locale, note));
  }
}

function firstMap(file) {
  return parseWarp('1', file) ?? [1, 1];
}

// ---------------------------------------------------------------------------
// Buttons and menus

async function handleComponent(sessions, interaction) {
  const parsed = parseCustomId(interaction.customId);
  if (!parsed) return;
  const { locale } = interaction;

  const session = sessions.get(parsed.sessionId);
  if (!session) {
    return interaction.update(endedMessage(parsed.sessionId, locale));
  }
  if (!session.canControl(interaction.user.id)) {
    return interaction.reply(ephemeral(t(locale, 'onlyOwner', { owner: session.owner.id })));
  }

  if (parsed.type === 'pace') {
    const value = interaction.values[0];
    if (Object.hasOwn(PACES, value)) session.pace = value;
    return interaction.update({ components: buildComponents(session.id, session.pace, { locale }) });
  }

  let action = null;
  if (parsed.type === 'a') action = resolveAction(parsed.value, session.pace);
  if (parsed.type === 'weapon') action = weaponAction(interaction.values[0]);
  if (!action) return interaction.deferUpdate();

  await interaction.deferUpdate();
  const gif = await sessions.step(session, action);
  if (!gif) return; // clicked while another action was running: ignored
  return interaction.editReply(gameMessage(session, gif, locale));
}

/** Handles any interaction; errors become friendly messages. */
export async function handleInteraction(sessions, interaction) {
  const { locale } = interaction;
  try {
    if (interaction.isChatInputCommand()) await handleCommand(sessions, interaction);
    else if (interaction.isButton() || interaction.isStringSelectMenu()) {
      await handleComponent(sessions, interaction);
    }
  } catch (err) {
    if (!(err instanceof EngineExitedError || err instanceof SessionLimitError)) {
      console.error('Error handling interaction:', err, err.stderr ?? '');
    }
    const text = describeError(err, locale);
    try {
      if (interaction.isMessageComponent() && (interaction.deferred || interaction.replied)) {
        const id = parseCustomId(interaction.customId)?.sessionId ?? 'x';
        await interaction.editReply({
          ...endedMessage(id, locale, text),
          embeds: interaction.message.embeds,
        });
      } else if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ content: text, embeds: [], files: [], components: [] });
      } else if (interaction.isRepliable()) {
        await interaction.reply(ephemeral(text));
      }
    } catch (replyErr) {
      console.error('Failed to send the error reply:', replyErr.message);
    }
  }
}
