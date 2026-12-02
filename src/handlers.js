// Tratamento das interações do Discord (comandos, botões e menus).

import {
  AttachmentBuilder,
  EmbedBuilder,
  MessageFlags,
} from 'discord.js';
import { parseWarp, SKILLS } from './commands.js';
import { listIwads } from './config.js';
import {
  buildComponents,
  PACES,
  parseCustomId,
  resolveAction,
  weaponAction,
} from './controls.js';
import { EngineExitedError } from './engine.js';
import { SessionLimitError } from './sessions.js';

const HELP = [
  '**Como jogar**',
  '• `/doom jogar` abre a tela título. Use **🆗 Enter**, **📋 Menu** e as setas para navegar.',
  '• `/doom jogar dificuldade:3 fase:E1M1` começa direto na fase.',
  '• Cada botão segura a tecla por um instante e o bot responde com um GIF do que aconteceu.',
  '• O seletor de **ritmo** muda quanto tempo cada ação dura.',
  '• `/doom digitar texto:iddqd` digita cheats ou nomes de save.',
  '• Salvar/carregar funciona pelo menu do jogo; os saves ficam guardados por jogador.',
  '• `publico:true` deixa qualquer pessoa do canal controlar a partida.',
].join('\n');

function gameMessage(session, gif, note) {
  const mode = session.isPublic ? 'partida pública' : 'partida privada';
  const embed = new EmbedBuilder()
    .setColor(0xb71c1c)
    .setTitle(session.iwad.name)
    .setImage('attachment://doom.gif')
    .setFooter({
      text: `${session.owner.name} · ${mode} · ${PACES[session.pace].label}`,
    });
  if (note) embed.setDescription(note);

  return {
    embeds: [embed],
    files: [new AttachmentBuilder(gif, { name: 'doom.gif' })],
    attachments: [],
    components: buildComponents(session.id, session.pace),
  };
}

function endedMessage(sessionId, text = '⏹️ Partida encerrada. Use `/doom jogar` para começar outra.') {
  return {
    content: text,
    components: buildComponents(sessionId, 'normal', { disabled: true }),
  };
}

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });

function describeError(err) {
  if (err instanceof SessionLimitError) return `⚠️ ${err.message}. Tente de novo mais tarde.`;
  if (err instanceof EngineExitedError) return '⏹️ O jogo foi encerrado.';
  return '💥 Algo deu errado ao rodar o jogo.';
}

// ---------------------------------------------------------------------------
// Slash commands

async function handleCommand(sessions, interaction) {
  if (interaction.commandName !== 'doom') return;
  const sub = interaction.options.getSubcommand();
  const user = interaction.user;

  if (sub === 'ajuda') {
    return interaction.reply(ephemeral(HELP));
  }

  if (sub === 'sair') {
    const s = sessions.getByOwner(user.id);
    if (!s) return interaction.reply(ephemeral('Você não tem nenhuma partida aberta.'));
    sessions.end(s, 'encerrada pelo jogador');
    return interaction.reply(ephemeral('⏹️ Partida encerrada.'));
  }

  if (sub === 'digitar') {
    const s = sessions.getByOwner(user.id);
    if (!s) return interaction.reply(ephemeral('Você não tem nenhuma partida aberta.'));
    if (s.busy) return interaction.reply(ephemeral('⏳ O jogo ainda está processando, tente de novo.'));
    await interaction.deferReply();
    const gif = await sessions.type(s, interaction.options.getString('texto', true));
    if (!gif) return interaction.editReply('⏳ O jogo estava ocupado, tente de novo.');
    return interaction.editReply(gameMessage(s, gif));
  }

  if (sub === 'jogar') {
    const iwads = listIwads();
    const file = interaction.options.getString('jogo') ?? iwads[0].file;
    const iwad = iwads.find((w) => w.file === file);
    if (!iwad) return interaction.reply(ephemeral(`IWAD \`${file}\` não está disponível.`));

    const faseText = interaction.options.getString('fase');
    const warp = parseWarp(faseText, iwad.file);
    if (faseText && !warp) {
      return interaction.reply(ephemeral(`Fase inválida: \`${faseText}\`. Exemplos: E1M1, MAP01.`));
    }
    let skill = interaction.options.getInteger('dificuldade');
    if (warp && !skill) skill = 3;

    await interaction.deferReply();
    const { session, gif } = await sessions.create({
      owner: { id: user.id, name: user.displayName ?? user.username },
      iwad,
      isPublic: interaction.options.getBoolean('publico') ?? false,
      skill,
      // -skill sozinho não pula o menu: o Doom precisa de -warp para isso.
      warp: warp ?? (skill ? firstMap(iwad.file) : null),
    });
    console.log(`[sessão ${session.id}] ${user.username} iniciou ${iwad.file}`);

    const note = skill
      ? `Dificuldade: ${SKILLS[skill - 1].name}`
      : 'Use 🆗 **Enter** para abrir o menu e começar um novo jogo.';
    return interaction.editReply(gameMessage(session, gif, note));
  }
}

function firstMap(file) {
  return parseWarp('1', file) ?? [1, 1];
}

// ---------------------------------------------------------------------------
// Botões e menus

async function handleComponent(sessions, interaction) {
  const parsed = parseCustomId(interaction.customId);
  if (!parsed) return;

  const session = sessions.get(parsed.sessionId);
  if (!session) {
    return interaction.update(endedMessage(parsed.sessionId));
  }
  if (!session.canControl(interaction.user.id)) {
    return interaction.reply(
      ephemeral(`🎮 Só <@${session.owner.id}> controla esta partida. Use \`/doom jogar\` para começar a sua.`),
    );
  }

  if (parsed.type === 'pace') {
    const value = interaction.values[0];
    if (PACES[value]) session.pace = value;
    return interaction.update({ components: buildComponents(session.id, session.pace) });
  }

  let action = null;
  if (parsed.type === 'a') action = resolveAction(parsed.value, session.pace);
  if (parsed.type === 'weapon') action = weaponAction(interaction.values[0]);
  if (!action) return interaction.deferUpdate();

  await interaction.deferUpdate();
  const gif = await sessions.step(session, action);
  if (!gif) return; // clique durante outra ação: ignorado
  return interaction.editReply(gameMessage(session, gif));
}

/** Trata qualquer interação; erros viram mensagens amigáveis. */
export async function handleInteraction(sessions, interaction) {
  try {
    if (interaction.isChatInputCommand()) await handleCommand(sessions, interaction);
    else if (interaction.isButton() || interaction.isStringSelectMenu()) {
      await handleComponent(sessions, interaction);
    }
  } catch (err) {
    if (!(err instanceof EngineExitedError || err instanceof SessionLimitError)) {
      console.error('Erro ao tratar interação:', err, err.stderr ?? '');
    }
    const text = describeError(err);
    try {
      if (interaction.isMessageComponent() && (interaction.deferred || interaction.replied)) {
        const id = parseCustomId(interaction.customId)?.sessionId ?? 'x';
        await interaction.editReply({ ...endedMessage(id, text), embeds: interaction.message.embeds });
      } else if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ content: text, embeds: [], files: [], components: [] });
      } else if (interaction.isRepliable()) {
        await interaction.reply(ephemeral(text));
      }
    } catch (replyErr) {
      console.error('Falha ao responder com erro:', replyErr.message);
    }
  }
}
