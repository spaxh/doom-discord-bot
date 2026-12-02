// Cliente do processo nativo do motor (engine/build/doom-engine).
// Fala o protocolo descrito em engine/doomgeneric_discord.c.

import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdir } from 'node:fs/promises';

const MAGIC = Buffer.from('DGFR');
const HEADER_SIZE = 12; // magic + u32 frames + u16 w + u16 h
const PALETTE_SIZE = 768;

export class EngineExitedError extends Error {
  constructor(code, signal) {
    super(`o motor encerrou (código ${code ?? '-'}, sinal ${signal ?? '-'})`);
    this.name = 'EngineExitedError';
    this.code = code;
    this.signal = signal;
  }
}

/**
 * Parser incremental das respostas binárias do motor.
 * Cada resposta vira { width, height, frames: [{ durationMs, palette, pixels }] }.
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
        throw new Error('protocolo do motor fora de sincronia');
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
    const out = Buffer.from(all.subarray(0, n)); // cópia: desacopla do buffer de leitura
    const rest = all.subarray(n);
    this.chunks = rest.length ? [rest] : [];
    this.length = rest.length;
    return out;
  }
}

/** Remove tudo que não for ASCII imprimível (impede injeção de comandos no protocolo). */
export function sanitizeText(text, maxLength = 64) {
  return String(text).replace(/[^\x20-\x7e]/g, '').slice(0, maxLength);
}

export class DoomEngine extends EventEmitter {
  /**
   * @param {object} opts
   * @param {string} opts.binary  caminho do executável do motor
   * @param {string} opts.iwad    caminho do IWAD
   * @param {string} opts.cwd     diretório de config/saves desta sessão
   * @param {string[]} [opts.args] argumentos extras do Doom (-skill, -warp...)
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

  /** Inicia o processo e resolve com o primeiro frame (tela inicial). */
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

    this.proc.stdin.on('error', () => {}); // tratado pelo evento 'exit'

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
   * Segura as teclas por `tics` tics (35 por segundo) e devolve os frames.
   * @param {number[]} keys códigos de tecla do Doom (ver src/keys.js)
   */
  step(keys, tics, captureEvery = 2) {
    const t = Math.max(1, Math.min(350, Math.trunc(tics)));
    const every = Math.max(1, Math.trunc(captureEvery));
    const list = keys.filter((k) => Number.isInteger(k) && k > 0 && k < 256);
    return this.#send(`STEP ${t} ${every} ${list.length ? list.join(',') : '-'}`);
  }

  /** Digita um texto (cheats etc.) e roda `tics` tics. */
  type(text, tics = 10) {
    const clean = sanitizeText(text);
    const t = Math.max(1, Math.min(350, Math.trunc(tics)));
    return this.#send(`TYPE ${t} ${clean}`);
  }

  stop() {
    if (this.exited || !this.proc) return;
    this.proc.stdin.end('QUIT\n');
    const timer = setTimeout(() => this.proc.kill('SIGKILL'), 2000);
    timer.unref();
    this.proc.once('exit', () => clearTimeout(timer));
  }
}
