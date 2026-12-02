// Turns engine frames (8-bit + Doom's own palette) into a GIF.
// Doom already works in 256 colors, so there is no quantization: the GIF
// colors are exactly the game's PLAYPAL.

import gifenc from 'gifenc';

const { GIFEncoder } = gifenc;

// Browsers and Discord treat delays under 20 ms as 100 ms.
const MIN_DELAY_MS = 20;

function paletteToArray(palette) {
  const out = new Array(256);
  for (let i = 0; i < 256; i++) {
    out[i] = [palette[i * 3], palette[i * 3 + 1], palette[i * 3 + 2]];
  }
  return out;
}

/** Upscales an indexed image by an integer factor (nearest neighbor). */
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
 * Merges very short frames into the previous one and rounds to the GIF's
 * resolution (10 ms), carrying the error so the total duration stays exact.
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
 * @param {{width:number,height:number,frames:Array}} response engine response
 * @param {object} [opts]
 * @param {number} [opts.scale=2]
 * @param {boolean} [opts.loop=false] loop forever (pausing on the last frame) instead of playing once
 * @returns {Buffer}
 */
export function encodeGif(response, { scale = 2, loop = false } = {}) {
  const { width, height } = response;
  const frames = normalizeDurations(response.frames);
  const gif = GIFEncoder();
  const outW = width * scale;
  const outH = height * scale;

  // The 1st frame's palette becomes the global one; frames with another
  // palette (damage flash, item pickup...) get a local palette.
  const globalPalette = frames[0].palette;
  frames.forEach((frame, i) => {
    const isLast = i === frames.length - 1;
    const usesGlobal = i > 0 && frame.palette.equals(globalPalette);
    gif.writeFrame(scaleIndexed(frame.pixels, width, height, scale), outW, outH, {
      palette: usesGlobal ? undefined : paletteToArray(frame.palette),
      // The last frame stays on screen: it is the current game state.
      delay: isLast ? (loop ? 1500 : 0) : frame.durationMs,
      repeat: loop ? 0 : -1, // 0 = loop forever, -1 = play once (only read on the 1st frame)
    });
  });

  gif.finish();
  return Buffer.from(gif.bytes());
}
