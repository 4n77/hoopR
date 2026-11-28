/**
 * Frame -> model input, run on the camera thread.
 * Letterboxes an interleaved RGB(A)/BGRA frame into a square input with nearest-neighbour sampling.
 */
export interface LetterboxInfo {
  scaleX: number;
  scaleY: number;
  padX: number;
  padY: number;
}

export function letterboxInto(
  src: Uint8Array,
  width: number,
  height: number,
  bytesPerRow: number,
  bgr: boolean,
  size: number,
  asFloat: boolean,
): { input: ArrayBuffer; info: LetterboxInfo } {
  'worklet';
  const bpp = Math.max(3, Math.floor(bytesPerRow / width));
  const s = size / Math.max(width, height);
  const cw = Math.round(width * s);
  const ch = Math.round(height * s);
  const ox = Math.floor((size - cw) / 2);
  const oy = Math.floor((size - ch) / 2);
  const n = size * size * 3;
  const out = asFloat ? new Float32Array(n) : new Uint8Array(n);
  const pad = asFloat ? 114 / 255 : 114;
  out.fill(pad);
  const rOff = bgr ? 2 : 0;
  const bOff = bgr ? 0 : 2;
  const inv = 1 / s;
  for (let y = 0; y < ch; y++) {
    const sy = Math.min(height - 1, Math.floor(y * inv)) * bytesPerRow;
    let o = ((y + oy) * size + ox) * 3;
    for (let x = 0; x < cw; x++) {
      const si = sy + Math.min(width - 1, Math.floor(x * inv)) * bpp;
      if (asFloat) {
        out[o] = src[si + rOff] / 255;
        out[o + 1] = src[si + 1] / 255;
        out[o + 2] = src[si + bOff] / 255;
      } else {
        out[o] = src[si + rOff];
        out[o + 1] = src[si + 1];
        out[o + 2] = src[si + bOff];
      }
      o += 3;
    }
  }
  return { input: out.buffer as ArrayBuffer, info: { scaleX: cw / size, scaleY: ch / size, padX: ox / size, padY: oy / size } };
}
