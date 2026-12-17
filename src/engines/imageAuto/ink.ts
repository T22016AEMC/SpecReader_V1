import type {PixelImage} from './types';

/**
 * "Ink" = how far a pixel is from the page background (0–255), so dark-on-light and light-on-dark pictures are handled alike.
 * The background is the most frequent luminance (a histogram mode), which is the paper of a plot.
 */
export interface InkMap {
  width: number;
  height: number;
  ink: Uint8Array;
  background: number;
}

export function lumAt(img: PixelImage, x: number, y: number): number {
  const i = (y * img.width + x) * 4;
  return 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
}

export function buildInkMap(img: PixelImage): InkMap {
  const {width, height, data} = img;
  const n = width * height;
  const lum = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    // a fully transparent pixel counts as white paper
    const a = data[i + 3] / 255;
    const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a + 255 * (1 - a);
    lum[p] = l;
    hist[Math.max(0, Math.min(255, Math.round(l)))]++;
  }
  let mode = 255, best = -1;
  for (let v = 0; v < 256; v++) {
    // smooth the histogram a little so one noisy bin does not win
    const c = hist[v] * 2 + (hist[v - 1] ?? 0) + (hist[v + 1] ?? 0);
    if (c > best) { best = c; mode = v; }
  }
  const ink = new Uint8Array(n);
  for (let p = 0; p < n; p++) ink[p] = Math.min(255, Math.round(Math.abs(lum[p] - mode)));
  return {width, height, ink, background: mode};
}

/** A pixel counts as "dark" (a line pixel) when its ink is at least this value; 105 ≙ luminance < 150 on white paper, the threshold of the existing bottom-edge detector. */
export const DARK_INK = 105;
/** Ink weight below this is ignored when a centre of gravity is computed (it is page noise). */
export const NOISE_FLOOR = 20;
