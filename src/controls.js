// Controles: códigos de tecla do Doom (doomkeys.h) e botões do Discord.

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from 'discord.js';

export const KEY = Object.freeze({
  RIGHT: 0xae,
  LEFT: 0xac,
  UP: 0xad,
  DOWN: 0xaf,
  STRAFE_L: 0xa0,
  STRAFE_R: 0xa1,
  USE: 0xa2,
  FIRE: 0xa3,
  ESCAPE: 27,
  ENTER: 13,
  TAB: 9,
  RSHIFT: 0x80 + 0x36,
  Y: 'y'.charCodeAt(0),
  N: 'n'.charCodeAt(0),
});

/**
 * Cada ação = teclas seguradas + duração base em tics (35 tics = 1 s).
 * A duração é multiplicada pelo "ritmo" escolhido na sessão.
 */
export const ACTIONS = Object.freeze({
  turn_l: { label: 'Girar', emoji: '↩️', keys: [KEY.LEFT], tics: 10 },
  fwd: { label: 'Frente', emoji: '⬆️', keys: [KEY.UP], tics: 14 },
  turn_r: { label: 'Girar', emoji: '↪️', keys: [KEY.RIGHT], tics: 10 },
  fire: { label: 'Atirar', emoji: '🔫', keys: [KEY.FIRE], tics: 12, style: ButtonStyle.Danger },
  use: { label: 'Usar', emoji: '🚪', keys: [KEY.USE], tics: 8, style: ButtonStyle.Success },

  strafe_l: { label: 'Lateral', emoji: '⬅️', keys: [KEY.STRAFE_L], tics: 12 },
  back: { label: 'Trás', emoji: '⬇️', keys: [KEY.DOWN], tics: 12 },
  strafe_r: { label: 'Lateral', emoji: '➡️', keys: [KEY.STRAFE_R], tics: 12 },
  run: { label: 'Correr', emoji: '⏩', keys: [KEY.RSHIFT, KEY.UP], tics: 18 },
  fire_fwd: { label: 'Avançar atirando', emoji: '💥', keys: [KEY.UP, KEY.FIRE], tics: 14, style: ButtonStyle.Danger },

  enter: { label: 'Enter', emoji: '🆗', keys: [KEY.ENTER], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  esc: { label: 'Menu', emoji: '📋', keys: [KEY.ESCAPE], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  yes: { label: 'Sim (Y)', emoji: '👍', keys: [KEY.Y], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  map: { label: 'Mapa', emoji: '🗺️', keys: [KEY.TAB], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  wait: { label: 'Esperar', emoji: '⏳', keys: [], tics: 18, style: ButtonStyle.Secondary },
});

// Armas: teclas '1'..'7' do Doom.
export const WEAPONS = [
  { value: '1', label: '1 · Punho / Motosserra' },
  { value: '2', label: '2 · Pistola' },
  { value: '3', label: '3 · Escopeta' },
  { value: '4', label: '4 · Metralhadora' },
  { value: '5', label: '5 · Lança-mísseis' },
  { value: '6', label: '6 · Arma de plasma' },
  { value: '7', label: '7 · BFG' },
];

export const PACES = Object.freeze({
  curto: { label: 'Ritmo: curto (½×)', factor: 0.5 },
  normal: { label: 'Ritmo: normal (1×)', factor: 1 },
  longo: { label: 'Ritmo: longo (2×)', factor: 2 },
  muito_longo: { label: 'Ritmo: muito longo (4×)', factor: 4 },
});

/** Resolve uma ação de botão em { keys, tics }. */
export function resolveAction(name, pace = 'normal') {
  const action = ACTIONS[name];
  if (!action) return null;
  const factor = action.fixed ? 1 : (PACES[pace]?.factor ?? 1);
  return { keys: action.keys, tics: Math.max(1, Math.round(action.tics * factor)) };
}

export function weaponAction(value) {
  if (!/^[1-7]$/.test(value)) return null;
  return { keys: [value.charCodeAt(0)], tics: 12 };
}

// custom_id: doom:<sessão>:<tipo>:<valor>  (máx. 100 caracteres no Discord)
export function customId(sessionId, type, value = '') {
  return `doom:${sessionId}:${type}:${value}`;
}

export function parseCustomId(id) {
  const [prefix, sessionId, type, value] = id.split(':');
  if (prefix !== 'doom' || !sessionId || !type) return null;
  return { sessionId, type, value };
}

function button(sessionId, name, disabled) {
  const a = ACTIONS[name];
  const b = new ButtonBuilder()
    .setCustomId(customId(sessionId, 'a', name))
    .setLabel(a.label)
    .setStyle(a.style ?? ButtonStyle.Primary)
    .setDisabled(disabled);
  if (a.emoji) b.setEmoji(a.emoji);
  return b;
}

const LAYOUT = [
  ['turn_l', 'fwd', 'turn_r', 'fire', 'use'],
  ['strafe_l', 'back', 'strafe_r', 'run', 'fire_fwd'],
  ['enter', 'esc', 'yes', 'map', 'wait'],
];

/** Monta as 5 linhas de componentes da mensagem do jogo. */
export function buildComponents(sessionId, pace = 'normal', { disabled = false } = {}) {
  const rows = LAYOUT.map((names) =>
    new ActionRowBuilder().addComponents(names.map((n) => button(sessionId, n, disabled))),
  );

  rows.push(
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(customId(sessionId, 'weapon'))
        .setPlaceholder('🔧 Trocar de arma')
        .setDisabled(disabled)
        .addOptions(WEAPONS),
    ),
  );

  rows.push(
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(customId(sessionId, 'pace'))
        .setDisabled(disabled)
        .addOptions(
          Object.entries(PACES).map(([value, p]) => ({
            value,
            label: p.label,
            default: value === pace,
          })),
        ),
    ),
  );

  return rows;
}
