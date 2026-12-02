// Converte frames do motor (8 bits + paleta do próprio Doom) em GIF.
// O Doom já trabalha com 256 cores, então não há quantização: as cores
// do GIF são exatamente as da PLAYPAL do jogo.

import gifenc from 'gifenc';

const { GIFEncoder } = gifenc;

// Navegadores e o Discord tratam atrasos < 20 ms como 100 ms.
const MIN_DELAY_MS = 20;

function paletteToArray(palette) {
  const out = new Array(256);
  for (let i = 0; i < 256; i++) {
    out[i] = [palette[i * 3], palette[i * 3 + 1], palette[i * 3 + 2]];
  }
  return out;
}

/** Amplia uma imagem indexada por um fator inteiro (vizinho mais próximo). */
export function scaleIndexed(pixels, width, height, scale) {
  if (scale === 1) return pixels;
  const outW = width * scale;
  const out = new Uint8Array(outW * height * scale);
  const row = new Uint8Array(outW);
  for (let y = 0; y < height; y++) {
    const src = y * width;
    for (let x = 0; x < width; x++) {
      row.fill(pixels[src + x], x * scale, x * scale + scale);
    }
    for (let k = 0; k < scale; k++) {
      out.set(row, (y * scale + k) * outW);
    }
  }
  return out;
}

/**
 * Junta frames muito curtos ao anterior e arredonda para a resolução do GIF
 * (10 ms), acumulando o erro para manter a duração total correta.
 */
export function normalizeDurations(frames) {
  const kept = [];
  for (const f of frames) {
    const last = kept[kept.length - 1];
    if (last && f.durationMs < MIN_DELAY_MS && f !== frames[frames.length - 1]) {
      last.durationMs += f.durationMs;
      continue;
    }
    kept.push({ ...f });
  }

  let carry = 0;
  for (const f of kept) {
    const exact = f.durationMs + carry;
    const rounded = Math.max(MIN_DELAY_MS, Math.round(exact / 10) * 10);
    carry = exact - rounded;
    f.durationMs = rounded;
  }
  return kept;
}

/**
 * @param {{width:number,height:number,frames:Array}} response resposta do motor
 * @param {object} [opts]
 * @param {number} [opts.scale=2]
 * @returns {Buffer}
 */
export function encodeGif(response, { scale = 2 } = {}) {
  const { width, height } = response;
  const frames = normalizeDurations(response.frames);
  const gif = GIFEncoder();
  const outW = width * scale;
  const outH = height * scale;

  // A paleta do 1º frame vira a paleta global; frames com outra paleta
  // (flash de dano, coleta de item...) levam uma paleta local.
  const globalPalette = frames[0].palette;
  frames.forEach((frame, i) => {
    const isLast = i === frames.length - 1;
    const usesGlobal = i > 0 && frame.palette.equals(globalPalette);
    gif.writeFrame(scaleIndexed(frame.pixels, width, height, scale), outW, outH, {
      palette: usesGlobal ? undefined : paletteToArray(frame.palette),
      // O último frame fica parado: é o estado atual do jogo.
      delay: isLast ? 0 : frame.durationMs,
      repeat: -1, // toca uma vez, sem loop (só é lido no 1º frame)
    });
  });

  gif.finish();
  return Buffer.from(gif.bytes());
}
