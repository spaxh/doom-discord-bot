// Client for the native engine process (engine/build/doom-engine).
// Speaks the protocol described in engine/doomgeneric_discord.c.

import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdir } from 'node:fs/promises';

const MAGIC = Buffer.from('DGFR');
const HEADER_SIZE = 12; // magic + u32 frames + u16 width + u16 height
const PALETTE_SIZE = 768;
const MAX_TICS = 350; // same cap as the engine (10 s of game time)

export class EngineExitedError extends Error {
  constructor(code, signal) {
    super(`the engine exited (code ${code ?? '-'}, signal ${signal ?? '-'})`);
    this.name = 'EngineExitedError';
    this.code = code;
    this.signal = signal;
  }
}

/**
 * Incremental parser for the engine's binary responses.
 * Each response becomes { width, height, frames: [{ durationMs, palette, pixels }] }.
 */
export class FrameParser {
  constructor(onResponse) {
    this.onResponse = onResponse;
    this.chunks = [];
    this.length = 0;
  }

  push(chunk) {
    this.chunks.push(chunk);
    this.length += chunk.length;

    for (;;) {
      if (this.length < HEADER_SIZE) return;
      const head = this.#peek(HEADER_SIZE);
      if (!head.subarray(0, 4).equals(MAGIC)) {
        throw new Error('engine protocol out of sync');
      }
      const count = head.readUInt32LE(4);
      const width = head.readUInt16LE(8);
      const height = head.readUInt16LE(10);
      const frameSize = 2 + PALETTE_SIZE + width * height;
      const total = HEADER_SIZE + count * frameSize;
      if (this.length < total) return;

      const buf = this.#take(total);
      const frames = [];
      for (let i = 0; i < count; i++) {
        const off = HEADER_SIZE + i * frameSize;
        frames.push({
          durationMs: buf.readUInt16LE(off),
          palette: buf.subarray(off + 2, off + 2 + PALETTE_SIZE),
          pixels: buf.subarray(off + 2 + PALETTE_SIZE, off + frameSize),
        });
      }
      this.onResponse({ width, height, frames });
    }
  }

  #peek(n) {
    if (this.chunks[0].length < n) {
      this.chunks = [Buffer.concat(this.chunks)];
    }
    return this.chunks[0].subarray(0, n);
  }

  #take(n) {
    const all = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks);
    const out = Buffer.from(all.subarray(0, n)); // copy: detach from the read buffer
    const rest = all.subarray(n);
    this.chunks = rest.length ? [rest] : [];
    this.length = rest.length;
    return out;
  }
}

/** Drops anything that is not printable ASCII (prevents protocol command injection). */
export function sanitizeText(text, maxLength = 64) {
  return String(text).replace(/[^\x20-\x7e]/g, '').slice(0, maxLength);
}

const clampTics = (tics) => Math.max(1, Math.min(MAX_TICS, Math.trunc(tics) || 1));

export class DoomEngine extends EventEmitter {
  /**
   * @param {object} opts
   * @param {string} opts.binary  path to the engine executable
   * @param {string} opts.iwad    path to the IWAD
   * @param {string} opts.cwd     config/save directory for this session
   * @param {string[]} [opts.args] extra Doom arguments (-skill, -warp...)
   */
  constructor({ binary, iwad, cwd, args = [] }) {
    super();
    this.binary = binary;
    this.iwad = iwad;
    this.cwd = cwd;
    this.args = args;
    this.pending = [];
    this.exited = false;
    this.stderrTail = '';
  }

  /** Starts the process and resolves with the first response (initial screen). */
  async start() {
    await mkdir(this.cwd, { recursive: true });

    const firstFrame = new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
    });

    this.proc = spawn(this.binary, ['-iwad', this.iwad, ...this.args], {
      cwd: this.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const parser = new FrameParser((res) => {
      const waiter = this.pending.shift();
      if (waiter) waiter.resolve(res);
    });

    this.proc.stdout.on('data', (chunk) => {
      try {
        parser.push(chunk);
      } catch (err) {
        this.#fail(err);
        this.proc.kill('SIGKILL');
      }
    });

    this.proc.stderr.on('data', (chunk) => {
      this.stderrTail = (this.stderrTail + chunk.toString()).slice(-4000);
    });

    this.proc.stdin.on('error', () => {}); // handled by the 'exit' event

    this.proc.on('error', (err) => this.#fail(err));
    this.proc.on('exit', (code, signal) => {
      this.exited = true;
      this.#fail(new EngineExitedError(code, signal));
      this.emit('exit', code, signal);
    });

    return firstFrame;
  }

  #fail(err) {
    const waiters = this.pending.splice(0);
    for (const w of waiters) w.reject(err);
  }

  #send(line) {
    if (this.exited || !this.proc) {
      return Promise.reject(new EngineExitedError(this.proc?.exitCode, null));
    }
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      this.proc.stdin.write(line + '\n');
    });
  }

  /**
   * Holds the keys for `tics` tics (35 per second) and returns the frames.
   * @param {number[]} keys Doom key codes (see KEY in src/controls.js)
   */
  step(keys, tics, captureEvery = 2) {
    const every = Math.max(1, Math.trunc(captureEvery) || 1);
    const list = keys.filter((k) => Number.isInteger(k) && k > 0 && k < 256);
    return this.#send(`STEP ${clampTics(tics)} ${every} ${list.length ? list.join(',') : '-'}`);
  }

  /** Types text (cheats etc.) and runs `tics` tics. */
  type(text, tics = 10) {
    return this.#send(`TYPE ${clampTics(tics)} ${sanitizeText(text)}`);
  }

  stop() {
    if (this.exited || !this.proc) return;
    this.proc.stdin.end('QUIT\n');
    const timer = setTimeout(() => this.proc.kill('SIGKILL'), 2000);
    timer.unref();
    this.proc.once('exit', () => clearTimeout(timer));
  }
}
