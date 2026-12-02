// Gerência das partidas: um processo nativo do motor por jogador.

import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { DoomEngine } from './engine.js';
import { encodeGif } from './gif.js';

export class SessionLimitError extends Error {}

export class Session {
  constructor({ id, owner, iwad, isPublic, engine }) {
    this.id = id;
    this.owner = owner; // { id, name }
    this.iwad = iwad;
    this.isPublic = isPublic;
    this.engine = engine;
    this.pace = 'normal';
    this.busy = false;
    this.lastActivity = Date.now();
    this.ended = false;
  }

  canControl(userId) {
    return this.isPublic || userId === this.owner.id;
  }

  /**
   * Executa uma operação no motor com exclusão mútua.
   * Retorna null se já houver uma operação em andamento (clique ignorado).
   */
  async run(op) {
    if (this.busy || this.ended) return null;
    this.busy = true;
    this.lastActivity = Date.now();
    try {
      return await op(this.engine);
    } finally {
      this.busy = false;
      this.lastActivity = Date.now();
    }
  }
}

export class SessionManager {
  /**
   * @param {object} opts
   * @param {string} opts.engineBinary
   * @param {string} opts.dataDir
   * @param {number} opts.maxSessions
   * @param {number} opts.idleMs
   * @param {number} opts.gifScale
   * @param {number} opts.frameIntervalTics
   * @param {(session: Session, reason: string) => void} [opts.onEnd]
   */
  constructor(opts) {
    this.opts = opts;
    this.byId = new Map();
    this.byOwner = new Map();
    this.sweeper = setInterval(() => this.#sweep(), 30_000);
    this.sweeper.unref();
  }

  get size() {
    return this.byId.size;
  }

  get(id) {
    return this.byId.get(id) ?? null;
  }

  getByOwner(userId) {
    const id = this.byOwner.get(userId);
    return id ? this.get(id) : null;
  }

  /**
   * Cria uma partida (encerrando a anterior do mesmo jogador) e devolve
   * { session, gif } com a tela inicial.
   */
  async create({ owner, iwad, isPublic = false, skill = null, warp = null }) {
    const previous = this.getByOwner(owner.id);
    if (previous) this.end(previous, 'substituída por uma nova partida');

    if (this.size >= this.opts.maxSessions) {
      throw new SessionLimitError(
        `limite de ${this.opts.maxSessions} partidas simultâneas atingido`,
      );
    }

    const args = [];
    if (skill) args.push('-skill', String(skill));
    if (warp) args.push('-warp', ...warp.map(String));

    // Config e saves ficam por usuário e por IWAD.
    const cwd = path.join(this.opts.dataDir, 'players', owner.id, iwad.file.toLowerCase());
    const engine = new DoomEngine({ binary: this.opts.engineBinary, iwad: iwad.path, cwd, args });

    const id = randomBytes(6).toString('base64url');
    const session = new Session({ id, owner, iwad, isPublic, engine });
    this.byId.set(id, session);
    this.byOwner.set(owner.id, id);

    engine.on('exit', () => this.end(session, 'o jogo foi encerrado'));

    try {
      const first = await engine.start();
      return { session, gif: this.render(first) };
    } catch (err) {
      this.end(session, 'falha ao iniciar');
      err.stderr = engine.stderrTail;
      throw err;
    }
  }

  render(response) {
    return encodeGif(response, { scale: this.opts.gifScale });
  }

  /** Roda uma ação na partida; null = clique ignorado (partida ocupada). */
  async step(session, { keys, tics }) {
    const res = await session.run((engine) =>
      engine.step(keys, tics, this.opts.frameIntervalTics),
    );
    return res && this.render(res);
  }

  async type(session, text) {
    const res = await session.run((engine) => engine.type(text, 12));
    return res && this.render(res);
  }

  end(session, reason = 'encerrada') {
    if (session.ended) return;
    session.ended = true;
    this.byId.delete(session.id);
    if (this.byOwner.get(session.owner.id) === session.id) {
      this.byOwner.delete(session.owner.id);
    }
    session.engine.stop();
    this.opts.onEnd?.(session, reason);
  }

  endAll(reason = 'o bot está desligando') {
    for (const s of [...this.byId.values()]) this.end(s, reason);
    clearInterval(this.sweeper);
  }

  #sweep() {
    const now = Date.now();
    for (const s of [...this.byId.values()]) {
      if (!s.busy && now - s.lastActivity > this.opts.idleMs) {
        this.end(s, 'inatividade');
      }
    }
  }
}
