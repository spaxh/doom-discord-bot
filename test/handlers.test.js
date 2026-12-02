// Testa o fluxo do bot com interações simuladas e o motor nativo real.
// É pulado se o motor ainda não foi compilado ou não houver IWAD.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { config, listIwads } from '../src/config.js';
import { customId } from '../src/controls.js';
import { handleInteraction } from '../src/handlers.js';
import { SessionManager } from '../src/sessions.js';

const ready = existsSync(config.engineBinary) && listIwads().length > 0;
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'doom-discord-'));
const sessions = new SessionManager({
  engineBinary: config.engineBinary,
  dataDir,
  maxSessions: 2,
  idleMs: 60_000,
  gifScale: 1,
  frameIntervalTics: 2,
});
after(async () => {
  sessions.endAll();
  await rm(dataDir, { recursive: true, force: true });
});

function fake(kind, { user = 'u1', sub, options = {}, id, values } = {}) {
  const calls = [];
  const it = {
    calls,
    user: { id: user, username: user, displayName: user },
    deferred: false,
    replied: false,
    commandName: 'doom',
    customId: id,
    values,
    message: { embeds: [] },
    isChatInputCommand: () => kind === 'command',
    isButton: () => kind === 'button',
    isStringSelectMenu: () => kind === 'select',
    isMessageComponent: () => kind !== 'command',
    isRepliable: () => true,
    options: {
      getSubcommand: () => sub,
      getString: (n) => options[n] ?? null,
      getInteger: (n) => options[n] ?? null,
      getBoolean: (n) => options[n] ?? null,
    },
  };
  for (const m of ['reply', 'deferReply', 'editReply', 'update', 'deferUpdate']) {
    it[m] = async (payload) => {
      calls.push([m, payload]);
      if (m.startsWith('defer')) it.deferred = true;
      if (m === 'reply' || m === 'update') it.replied = true;
    };
  }
  return it;
}

const last = (it) => it.calls[it.calls.length - 1];
const gifOf = (payload) => payload.files[0].attachment;

test('fluxo completo: jogar, botões, permissões, cheat, sair', { skip: !ready }, async () => {
  const start = fake('command', { sub: 'jogar', options: { dificuldade: 3, fase: 'E1M1' } });
  await handleInteraction(sessions, start);
  const [method, msg] = last(start);
  assert.equal(method, 'editReply');
  assert.equal(gifOf(msg).subarray(0, 6).toString(), 'GIF89a');
  assert.equal(msg.components.length, 5);

  const session = sessions.getByOwner('u1');
  assert.ok(session);

  const press = fake('button', { id: customId(session.id, 'a', 'fwd') });
  await handleInteraction(sessions, press);
  assert.deepEqual(press.calls.map((c) => c[0]), ['deferUpdate', 'editReply']);
  assert.ok(gifOf(last(press)[1]).length > 1000);

  const intruder = fake('button', { user: 'u2', id: customId(session.id, 'a', 'fire') });
  await handleInteraction(sessions, intruder);
  assert.equal(last(intruder)[0], 'reply');
  assert.match(last(intruder)[1].content, /Só <@u1>/);

  const pace = fake('select', { id: customId(session.id, 'pace'), values: ['longo'] });
  await handleInteraction(sessions, pace);
  assert.equal(session.pace, 'longo');

  const weapon = fake('select', { id: customId(session.id, 'weapon'), values: ['1'] });
  await handleInteraction(sessions, weapon);
  assert.equal(last(weapon)[0], 'editReply');

  const cheat = fake('command', { sub: 'digitar', options: { texto: 'idkfa' } });
  await handleInteraction(sessions, cheat);
  assert.equal(last(cheat)[0], 'editReply');

  const quit = fake('command', { sub: 'sair' });
  await handleInteraction(sessions, quit);
  assert.equal(sessions.getByOwner('u1'), null);

  const stale = fake('button', { id: customId(session.id, 'a', 'fwd') });
  await handleInteraction(sessions, stale);
  assert.equal(last(stale)[0], 'update');
  assert.match(last(stale)[1].content, /encerrada/);
});

test('fase inválida é recusada sem iniciar o motor', { skip: !ready }, async () => {
  const it = fake('command', { user: 'u3', sub: 'jogar', options: { fase: 'MAP99' } });
  await handleInteraction(sessions, it);
  assert.equal(last(it)[0], 'reply');
  assert.match(last(it)[1].content, /Fase inválida/);
  assert.equal(sessions.getByOwner('u3'), null);
});

test('sair do jogo pelo menu encerra a sessão', { skip: !ready }, async () => {
  const start = fake('command', { user: 'u4', sub: 'jogar' });
  await handleInteraction(sessions, start);
  const s = sessions.getByOwner('u4');
  // Menu -> sobe até "Quit Game" -> Enter -> confirma com Y
  const seq = [['esc'], ['fwd'], ['enter'], ['yes']];
  for (const [name] of seq) {
    const key = name === 'fwd' ? 'fwd' : name;
    await handleInteraction(sessions, fake('button', { user: 'u4', id: customId(s.id, 'a', key) }));
  }
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(s.ended, true);
});
