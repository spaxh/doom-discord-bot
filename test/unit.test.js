import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWarp } from '../src/commands.js';
import { customId, parseCustomId, resolveAction, weaponAction } from '../src/controls.js';
import { FrameParser, sanitizeText } from '../src/engine.js';
import { normalizeDurations, scaleIndexed } from '../src/gif.js';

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

test('FrameParser monta respostas fragmentadas byte a byte', () => {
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

test('FrameParser rejeita dados fora de sincronia', () => {
  const p = new FrameParser(() => {});
  assert.throws(() => p.push(Buffer.from('XXXXxxxxxxxxxxxx')), /sincronia/);
});

test('sanitizeText impede quebras de linha no protocolo', () => {
  assert.equal(sanitizeText('iddqd\nQUIT\r'), 'iddqdQUIT');
  assert.equal(sanitizeText('ação'), 'ao');
  assert.equal(sanitizeText('x'.repeat(100)).length, 64);
});

test('parseWarp entende ExMy e MAPxx', () => {
  assert.deepEqual(parseWarp('E2M3', 'freedoom1.wad'), [2, 3]);
  assert.deepEqual(parseWarp('e1m9', 'doom.wad'), [1, 9]);
  assert.deepEqual(parseWarp('2 3', 'doom1.wad'), [2, 3]);
  assert.deepEqual(parseWarp('MAP07', 'freedoom2.wad'), [7]);
  assert.deepEqual(parseWarp('15', 'doom2.wad'), [15]);
  assert.equal(parseWarp('MAP33', 'doom2.wad'), null);
  assert.equal(parseWarp('E5M1', 'doom.wad'), null);
  assert.equal(parseWarp('MAP01', 'doom.wad'), null);
});

test('ações respeitam o ritmo, exceto as de menu', () => {
  assert.equal(resolveAction('fwd', 'normal').tics, 14);
  assert.equal(resolveAction('fwd', 'longo').tics, 28);
  assert.equal(resolveAction('fwd', 'curto').tics, 7);
  assert.equal(resolveAction('enter', 'muito_longo').tics, 4);
  assert.equal(resolveAction('inexistente'), null);
  assert.deepEqual(weaponAction('3').keys, ['3'.charCodeAt(0)]);
  assert.equal(weaponAction('8'), null);
});

test('customId ida e volta', () => {
  const id = customId('abc123', 'a', 'fire');
  assert.ok(id.length <= 100);
  assert.deepEqual(parseCustomId(id), { sessionId: 'abc123', type: 'a', value: 'fire' });
  assert.equal(parseCustomId('outro:1:2'), null);
});

test('normalizeDurations mantém a duração total e o mínimo de 20 ms', () => {
  const frames = [33, 5, 33, 33, 0].map((durationMs) => ({ durationMs }));
  const out = normalizeDurations(frames);
  assert.equal(out.length, 4);
  assert.ok(out.slice(0, -1).every((f) => f.durationMs >= 20 && f.durationMs % 10 === 0));
  const total = out.slice(0, -1).reduce((s, f) => s + f.durationMs, 0);
  assert.ok(Math.abs(total - 104) <= 10);
});

test('scaleIndexed amplia por vizinho mais próximo', () => {
  const out = scaleIndexed(Uint8Array.from([1, 2, 3, 4]), 2, 2, 2);
  assert.deepEqual([...out.subarray(0, 8)], [1, 1, 2, 2, 1, 1, 2, 2]);
  assert.deepEqual([...out.subarray(8)], [3, 3, 4, 4, 3, 3, 4, 4]);
});
