import type {PixelImage, Rect} from './types';

/** A grey picture (0 = black, 255 = white), the form handed to the OCR. */
export interface GrayImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Height in pixels of the first band of text in the region (rows that contain ink, ended by a blank row); 0 when there is no ink. */
export function estimateTextHeight(img: PixelImage, region: Rect): number {
  const x0 = Math.max(0, Math.floor(region.left)), x1 = Math.min(img.width, Math.ceil(region.right));
  const y0 = Math.max(0, Math.floor(region.top)), y1 = Math.min(img.height, Math.ceil(region.bottom));
  const lum = (x: number, y: number) => { const i = (y * img.width + x) * 4; return 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]; };
  let bg = 255;
  { const hist = new Uint32Array(256); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) hist[Math.round(lum(x, y))]++; let b = -1; hist.forEach((c, v) => { if (c > b) { b = c; bg = v; } }); }
  // ink pixels per row; a row belongs to the text when it has at least a quarter of the ink of the fullest row (so a speckle of noise does not count as text)
  const counts: number[] = [];
  for (let y = y0; y < y1; y++) {
    let c = 0;
    for (let x = x0; x < x1; x++) if (Math.abs(lum(x, y) - bg) > 60) c++;
    counts.push(c);
  }
  const peak = Math.max(0, ...counts);
  if (peak < 3) return 0;
  const limit = Math.max(2, peak * 0.25);
  let start = -1, end = -1;
  for (let i = 0; i < counts.length; i++) {
    const ink = counts[i] >= limit;
    if (ink && start < 0) start = i;
    if (!ink && start >= 0) { end = i; break; }
  }
  if (start < 0) return 0;
  return (end < 0 ? counts.length : end) - start;
}

/**
 * Cut `region` out, make it grey, stretch the contrast to the full range, enlarge it by `scale` (bilinear) and add a white border: the form in which small axis digits are read reliably.
 * `scale` of 1 keeps the size. The result is dark text on a light page whatever the original colours were.
 */
export function cropAndEnlarge(img: PixelImage, region: Rect, scale: number, border = 12): GrayImage & {scale: number; offsetX: number; offsetY: number} {
  const x0 = Math.max(0, Math.floor(region.left)), y0 = Math.max(0, Math.floor(region.top));
  const x1 = Math.min(img.width, Math.ceil(region.right)), y1 = Math.min(img.height, Math.ceil(region.bottom));
  const cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
  const lum = new Float32Array(cw * ch);
  const hist = new Uint32Array(256);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = ((y0 + y) * img.width + x0 + x) * 4;
    const a = img.data[i + 3] / 255;
    const l = (0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]) * a + 255 * (1 - a);
    lum[y * cw + x] = l;
    hist[Math.round(l)]++;
  }
  let bg = 255, bc = -1;
  hist.forEach((c, v) => { if (c > bc) { bc = c; bg = v; } });
  // text darker than the page → keep; text lighter than the page (dark background) → invert
  const invert = bg < 128;
  const lo = (() => { let s = 0; const t = cw * ch * 0.005; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= t) return v; } return 0; })();
  const hi = (() => { let s = 0; const t = cw * ch * 0.995; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= t) return v; } return 255; })();
  const range = Math.max(1, hi - lo);
  const norm = (l: number) => { let v = Math.max(0, Math.min(255, ((l - lo) / range) * 255)); if (invert) v = 255 - v; return v; };
  const s = Math.max(1, scale);
  const ow = Math.round(cw * s) + 2 * border, oh = Math.round(ch * s) + 2 * border;
  const out = new Uint8ClampedArray(ow * oh).fill(255);
  for (let y = 0; y < oh - 2 * border; y++) {
    const sy = Math.min(ch - 1, Math.max(0, (y + 0.5) / s - 0.5));
    const y0i = Math.floor(sy), y1i = Math.min(ch - 1, y0i + 1), fy = sy - y0i;
    for (let x = 0; x < ow - 2 * border; x++) {
      const sx = Math.min(cw - 1, Math.max(0, (x + 0.5) / s - 0.5));
      const x0i = Math.floor(sx), x1i = Math.min(cw - 1, x0i + 1), fx = sx - x0i;
      const v = lum[y0i * cw + x0i] * (1 - fx) * (1 - fy) + lum[y0i * cw + x1i] * fx * (1 - fy) + lum[y1i * cw + x0i] * (1 - fx) * fy + lum[y1i * cw + x1i] * fx * fy;
      out[(y + border) * ow + x + border] = norm(v);
    }
  }
  return {width: ow, height: oh, data: out, scale: s, offsetX: x0 - border / s, offsetY: y0 - border / s};
}
