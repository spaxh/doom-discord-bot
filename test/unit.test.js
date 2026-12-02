import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCommands, parseWarp } from '../src/commands.js';
import {
  ACTIONS,
  buildComponents,
  customId,
  PACES,
  parseCustomId,
  resolveAction,
  WEAPONS,
  weaponAction,
} from '../src/controls.js';
import { FrameParser, sanitizeText } from '../src/engine.js';
import { normalizeDurations, scaleIndexed } from '../src/gif.js';
import { langOf, t, translationKeys } from '../src/i18n.js';

function response(frames, w = 2, h = 1) {
  const parts = [Buffer.from('DGFR')];
  const head = Buffer.alloc(8);
  head.writeUInt32LE(frames.length, 0);
  head.writeUInt16LE(w, 4);
  head.writeUInt16LE(h, 6);
  parts.push(head);
  for (const [dur, fill] of frames) {
    const d = Buffer.alloc(2);
    d.writeUInt16LE(dur);
    parts.push(d, Buffer.alloc(768, fill), Buffer.alloc(w * h, fill));
  }
  return Buffer.concat(parts);
}

test('FrameParser assembles responses fed one byte at a time', () => {
  const got = [];
  const p = new FrameParser((r) => got.push(r));
  const data = Buffer.concat([response([[30, 1], [40, 2]]), response([[10, 3]])]);
  for (const byte of data) p.push(Buffer.from([byte]));
  assert.equal(got.length, 2);
  assert.equal(got[0].frames.length, 2);
  assert.equal(got[0].frames[1].durationMs, 40);
  assert.deepEqual([...got[0].frames[1].pixels], [2, 2]);
  assert.equal(got[1].frames[0].palette[767], 3);
});

test('FrameParser rejects out-of-sync data', () => {
  const p = new FrameParser(() => {});
  assert.throws(() => p.push(Buffer.from('XXXXxxxxxxxxxxxx')), /out of sync/);
});

test('sanitizeText prevents line breaks in the protocol', () => {
  assert.equal(sanitizeText('iddqd\nQUIT\r'), 'iddqdQUIT');
  assert.equal(sanitizeText('ação'), 'ao');
  assert.equal(sanitizeText('x'.repeat(100)).length, 64);
});

test('parseWarp understands ExMy and MAPxx', () => {
  assert.deepEqual(parseWarp('E2M3', 'freedoom1.wad'), [2, 3]);
  assert.deepEqual(parseWarp('e1m9', 'doom.wad'), [1, 9]);
  assert.deepEqual(parseWarp('2 3', 'doom1.wad'), [2, 3]);
  assert.deepEqual(parseWarp('MAP07', 'freedoom2.wad'), [7]);
  assert.deepEqual(parseWarp('15', 'doom2.wad'), [15]);
  assert.equal(parseWarp('MAP33', 'doom2.wad'), null);
  assert.equal(parseWarp('E5M1', 'doom.wad'), null);
  assert.equal(parseWarp('MAP01', 'doom.wad'), null);
});

test('actions follow the pace, except menu keys', () => {
  assert.equal(resolveAction('fwd', 'normal').tics, 14);
  assert.equal(resolveAction('fwd', 'long').tics, 28);
  assert.equal(resolveAction('fwd', 'short').tics, 7);
  assert.equal(resolveAction('enter', 'very_long').tics, 4);
  assert.equal(resolveAction('missing'), null);
  assert.deepEqual(weaponAction('3').keys, ['3'.charCodeAt(0)]);
  assert.equal(weaponAction('8'), null);
  assert.equal(resolveAction('constructor'), null);
});

test('customId round trip', () => {
  const id = customId('abc123', 'a', 'fire');
  assert.ok(id.length <= 100);
  assert.deepEqual(parseCustomId(id), { sessionId: 'abc123', type: 'a', value: 'fire' });
  assert.equal(parseCustomId('other:1:2'), null);
});

test('normalizeDurations keeps the total duration and the 20 ms minimum', () => {
  const frames = [33, 5, 33, 33, 0].map((durationMs) => ({ durationMs }));
  const out = normalizeDurations(frames);
  assert.equal(out.length, 4);
  assert.ok(out.slice(0, -1).every((f) => f.durationMs >= 20 && f.durationMs % 10 === 0));
  const total = out.slice(0, -1).reduce((s, f) => s + f.durationMs, 0);
  assert.ok(Math.abs(total - 104) <= 10);
});

test('scaleIndexed upscales with nearest neighbor', () => {
  const out = scaleIndexed(Uint8Array.from([1, 2, 3, 4]), 2, 2, 2);
  assert.deepEqual([...out.subarray(0, 8)], [1, 1, 2, 2, 1, 1, 2, 2]);
  assert.deepEqual([...out.subarray(8)], [3, 3, 4, 4, 3, 3, 4, 4]);
});

test('every language has the same translation keys', () => {
  const { en, ...others } = translationKeys();
  for (const [lang, keys] of Object.entries(others)) {
    assert.deepEqual([...keys].sort(), [...en].sort(), `keys differ in ${lang}`);
  }
  for (const name of Object.keys(ACTIONS)) assert.ok(en.includes(`action.${name}`), name);
  for (const pace of Object.keys(PACES)) assert.ok(en.includes(`pace.${pace}`), pace);
  for (const w of WEAPONS) assert.ok(en.includes(`weapon.${w}`), w);
});

test('replies follow the Discord locale', () => {
  assert.equal(langOf('pt-BR'), 'pt-BR');
  assert.equal(langOf('pt-PT'), 'pt-BR');
  assert.equal(langOf('en-US'), 'en');
  assert.equal(langOf('de'), 'en');
  assert.equal(langOf(undefined), 'en');
  assert.match(t('pt-BR', 'invalidMap', { text: 'X' }), /Fase inválida: `X`/);
  assert.match(t('en-GB', 'invalidMap', { text: 'X' }), /Invalid map: `X`/);
  assert.throws(() => t('en', 'no.such.key'), /missing translation/);
});

test('Discord payloads build in every language', () => {
  const [doom] = buildCommands([{ file: 'freedoom1.wad', name: 'Freedoom: Phase 1' }]);
  const json = doom.toJSON();
  assert.equal(json.name, 'doom');
  const play = json.options.find((o) => o.name === 'play');
  assert.equal(play.name_localizations['pt-BR'], 'jogar');
  assert.ok(play.description_localizations['pt-BR']);
  for (const locale of ['en-US', 'pt-BR']) {
    const rows = buildComponents('abc', 'normal', { locale }).map((r) => r.toJSON());
    assert.equal(rows.length, 5);
  }
});
