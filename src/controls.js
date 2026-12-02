// Controls: Doom key codes (doomkeys.h) and the Discord buttons/menus.

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from 'discord.js';
import { t } from './i18n.js';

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
 * Each action = keys held + base duration in tics (35 tics = 1 s).
 * The duration is multiplied by the session's pace, except for `fixed`
 * actions (menu keys), which must stay short to register as one press.
 */
export const ACTIONS = Object.freeze({
  turn_l: { emoji: '↩️', keys: [KEY.LEFT], tics: 10 },
  fwd: { emoji: '⬆️', keys: [KEY.UP], tics: 14 },
  turn_r: { emoji: '↪️', keys: [KEY.RIGHT], tics: 10 },
  fire: { emoji: '🔫', keys: [KEY.FIRE], tics: 12, style: ButtonStyle.Danger },
  use: { emoji: '🚪', keys: [KEY.USE], tics: 8, style: ButtonStyle.Success },

  strafe_l: { emoji: '⬅️', keys: [KEY.STRAFE_L], tics: 12 },
  back: { emoji: '⬇️', keys: [KEY.DOWN], tics: 12 },
  strafe_r: { emoji: '➡️', keys: [KEY.STRAFE_R], tics: 12 },
  run: { emoji: '⏩', keys: [KEY.RSHIFT, KEY.UP], tics: 18 },
  fire_fwd: { emoji: '💥', keys: [KEY.UP, KEY.FIRE], tics: 14, style: ButtonStyle.Danger },

  enter: { emoji: '🆗', keys: [KEY.ENTER], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  esc: { emoji: '📋', keys: [KEY.ESCAPE], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  yes: { emoji: '👍', keys: [KEY.Y], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  map: { emoji: '🗺️', keys: [KEY.TAB], tics: 4, style: ButtonStyle.Secondary, fixed: true },
  wait: { emoji: '⏳', keys: [], tics: 18, style: ButtonStyle.Secondary },
});

// Weapons: Doom keys '1'..'7'.
export const WEAPONS = ['1', '2', '3', '4', '5', '6', '7'];

export const PACES = Object.freeze({
  short: { factor: 0.5 },
  normal: { factor: 1 },
  long: { factor: 2 },
  very_long: { factor: 4 },
});

export const paceLabel = (pace, locale) => t(locale, `pace.${pace}`);

/** Resolves a button action into { keys, tics }. */
export function resolveAction(name, pace = 'normal') {
  const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
  if (!action) return null;
  const factor = action.fixed ? 1 : (PACES[pace]?.factor ?? 1);
  return { keys: action.keys, tics: Math.max(1, Math.round(action.tics * factor)) };
}

export function weaponAction(value) {
  if (!WEAPONS.includes(value)) return null;
  return { keys: [value.charCodeAt(0)], tics: 12 };
}

// custom_id: doom:<session>:<type>:<value>  (Discord allows up to 100 chars)
export function customId(sessionId, type, value = '') {
  return `doom:${sessionId}:${type}:${value}`;
}

export function parseCustomId(id) {
  const [prefix, sessionId, type, value] = String(id).split(':');
  if (prefix !== 'doom' || !sessionId || !type) return null;
  return { sessionId, type, value };
}

function button(sessionId, name, disabled, locale) {
  const a = ACTIONS[name];
  const b = new ButtonBuilder()
    .setCustomId(customId(sessionId, 'a', name))
    .setLabel(t(locale, `action.${name}`))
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

/** Builds the 5 component rows of a game message. */
export function buildComponents(sessionId, pace = 'normal', { disabled = false, locale } = {}) {
  const rows = LAYOUT.map((names) =>
    new ActionRowBuilder().addComponents(names.map((n) => button(sessionId, n, disabled, locale))),
  );

  rows.push(
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(customId(sessionId, 'weapon'))
        .setPlaceholder(t(locale, 'weaponPlaceholder'))
        .setDisabled(disabled)
        .addOptions(WEAPONS.map((value) => ({ value, label: t(locale, `weapon.${value}`) }))),
    ),
  );

  rows.push(
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(customId(sessionId, 'pace'))
        .setDisabled(disabled)
        .addOptions(
          Object.keys(PACES).map((value) => ({
            value,
            label: paceLabel(value, locale),
            default: value === pace,
          })),
        ),
    ),
  );

  return rows;
}
