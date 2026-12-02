// Game management: one native engine process per player.

import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { DoomEngine } from './engine.js';
import { encodeGif } from './gif.js';

export class SessionLimitError extends Error {
  constructor(max) {
    super(`limit of ${max} simultaneous games reached`);
    this.name = 'SessionLimitError';
    this.max = max;
  }
}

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
   * Runs an engine operation with mutual exclusion.
   * Returns null if another operation is already running (click ignored).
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
   * Creates a game (ending the player's previous one) and returns
   * { session, gif } with the initial screen.
   */
  async create({ owner, iwad, isPublic = false, skill = null, warp = null }) {
    const previous = this.getByOwner(owner.id);
    if (previous) this.end(previous, 'replaced by a new game');

    if (this.size >= this.opts.maxSessions) {
      throw new SessionLimitError(this.opts.maxSessions);
    }

    const args = [];
    if (skill) args.push('-skill', String(skill));
    if (warp) args.push('-warp', ...warp.map(String));

    // Config and saves are kept per user and per IWAD.
    const cwd = path.join(this.opts.dataDir, 'players', owner.id, iwad.file.toLowerCase());
    const engine = new DoomEngine({ binary: this.opts.engineBinary, iwad: iwad.path, cwd, args });

    const id = randomBytes(6).toString('base64url');
    const session = new Session({ id, owner, iwad, isPublic, engine });
    this.byId.set(id, session);
    this.byOwner.set(owner.id, id);

    engine.on('exit', () => this.end(session, 'the game exited'));

    try {
      const first = await engine.start();
      return { session, gif: this.render(first) };
    } catch (err) {
      this.end(session, 'failed to start');
      err.stderr = engine.stderrTail;
      throw err;
    }
  }

  render(response) {
    return encodeGif(response, { scale: this.opts.gifScale });
  }

  /** Runs an action in the game; null = click ignored (game busy). */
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

  end(session, reason = 'ended') {
    if (session.ended) return;
    session.ended = true;
    this.byId.delete(session.id);
    if (this.byOwner.get(session.owner.id) === session.id) {
      this.byOwner.delete(session.owner.id);
    }
    session.engine.stop();
    this.opts.onEnd?.(session, reason);
  }

  endAll(reason = 'the bot is shutting down') {
    for (const s of [...this.byId.values()]) this.end(s, reason);
    clearInterval(this.sweeper);
  }

  #sweep() {
    const now = Date.now();
    for (const s of [...this.byId.values()]) {
      if (!s.busy && now - s.lastActivity > this.opts.idleMs) {
        this.end(s, 'idle');
      }
    }
  }
}
