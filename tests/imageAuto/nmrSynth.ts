import type {PixelImage} from '../../src/engines/imageAuto';

/**
 * Synthetic ¹H NMR pictures for the stop-3 tests: a pixel array drawn from scratch (no canvas, no DOM, nothing from a real spectrum).
 * The curve is a sum of Lorentzian lines; each signal is a first-order multiplet whose total area is proportional to its hydrogen count.
 * The curve is drawn as an anti-aliased polyline (pen width in px), peaks up, on a plot with an axis line and outside ticks.
 */
export type SynthMultiplet = 's' | 'd' | 't' | 'q' | 'dd' | 'm';
export interface SynthSignal {
  ppm: number;
  /** Hydrogens (area weight). */
  h: number;
  type: SynthMultiplet;
  /** Coupling constant(s) in Hz (dd: [J1, J2]; m: the spread of the lines). */
  j?: number[];
  /** Marks a solvent residual or TMS (kept out of the integral by the caller). */
  kind?: 'solvent' | 'tms';
  /** Line width (Hz); default = the picture's. */
  fwhmHz?: number;
}
export interface SynthOptions {
  width: number;
  height: number;
  mhz: number;
  /** ppm at the left and right end of the plot (left > right, as an NMR axis). */
  ppmLeft: number;
  ppmRight: number;
  signals: SynthSignal[];
  fwhmHz?: number;
  penWidth?: number;
  /** Gaussian noise (gray levels, σ) on every pixel. */
  noise?: number;
  seed?: number;
  /** Curve baseline above the axis line (px); 0 = on the axis line. */
  baselineLift?: number;
}
export interface SynthTruth {
  frame: {left: number; right: number; top: number; bottom: number};
  ppmAt: (px: number) => number;
  pxAt: (ppm: number) => number;
  /** Every line: position (Hz offset resolved to ppm), relative area. */
  lines: {ppm: number; area: number; signal: number}[];
}

export function multipletLines(sig: SynthSignal): {offsetHz: number; rel: number}[] {
  const J = sig.j ?? [];
  switch (sig.type) {
    case 's': return [{offsetHz: 0, rel: 1}];
    case 'd': return [-0.5, 0.5].map(k => ({offsetHz: k * J[0], rel: 1}));
    case 't': return [{offsetHz: -J[0], rel: 1}, {offsetHz: 0, rel: 2}, {offsetHz: J[0], rel: 1}];
    case 'q': return [{offsetHz: -1.5 * J[0], rel: 1}, {offsetHz: -0.5 * J[0], rel: 3}, {offsetHz: 0.5 * J[0], rel: 3}, {offsetHz: 1.5 * J[0], rel: 1}];
    case 'dd': return [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => ({offsetHz: (a * J[0] + b * J[1]) / 2, rel: 1}));
    case 'm': { // seven irregular lines over a spread of J[0] Hz
      const spread = J[0] ?? 40;
      return [-0.5, -0.33, -0.12, 0.05, 0.2, 0.36, 0.5].map((k, i) => ({offsetHz: k * spread, rel: [1, 2, 3, 3, 3, 2, 1][i]}));
    }
  }
}

function rng(seed: number) {
  let s = seed >>> 0;
  const u = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
}

export function drawNmr(o: SynthOptions): {image: PixelImage; truth: SynthTruth} {
  const {width, height} = o;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const lum = new Float32Array(width * height).fill(255);
  const left = Math.round(width * 0.06) + 0.5, right = Math.round(width * 0.97) + 0.5;
  const top = Math.round(height * 0.06) + 0.5, bottom = Math.round(height * 0.86) + 0.5;
  const pxAt = (ppm: number) => left + ((o.ppmLeft - ppm) / (o.ppmLeft - o.ppmRight)) * (right - left);
  const ppmAt = (px: number) => o.ppmLeft - ((px - left) / (right - left)) * (o.ppmLeft - o.ppmRight);
  const ink = (x: number, y: number, c: number) => { if (x < 0 || y < 0 || x >= width || y >= height) return; const i = y * width + x; lum[i] = Math.min(lum[i], 255 * (1 - c)); };
  const hline = (yc: number, x0: number, x1: number, w: number) => { for (let y = Math.floor(yc - w / 2); y < Math.ceil(yc + w / 2); y++) { const cov = Math.max(0, Math.min(y + 1, yc + w / 2) - Math.max(y, yc - w / 2)); for (let x = Math.floor(x0); x < Math.ceil(x1); x++) ink(x, y, cov); } };
  const vline = (xc: number, y0: number, y1: number, w: number) => { for (let x = Math.floor(xc - w / 2); x < Math.ceil(xc + w / 2); x++) { const cov = Math.max(0, Math.min(x + 1, xc + w / 2) - Math.max(x, xc - w / 2)); for (let y = Math.floor(y0); y < Math.ceil(y1); y++) ink(x, y, cov); } };
  // axis line and outside ticks every 1 ppm
  hline(bottom, left, right, 1);
  for (let p = Math.ceil(o.ppmRight); p <= o.ppmLeft; p++) vline(pxAt(p), bottom, bottom + 5, 1);

  // the spectrum
  const fw = o.fwhmHz ?? 1.2;
  const lines: SynthTruth['lines'] = [];
  const hzAtPx = (px: number) => ppmAt(px) * o.mhz;
  const comp: {mu: number; area: number; fwhm: number; signal: number}[] = [];
  o.signals.forEach((sig, si) => {
    const ml = multipletLines(sig), totalRel = ml.reduce((a, l) => a + l.rel, 0);
    for (const l of ml) {
      const mu = sig.ppm * o.mhz + l.offsetHz;
      const area = sig.h * l.rel / totalRel;
      comp.push({mu, area, fwhm: sig.fwhmHz ?? fw, signal: si});
      lines.push({ppm: mu / o.mhz, area, signal: si});
    }
  });
  const f = (hz: number) => { let a = 0; for (const c of comp) { const g = c.fwhm / 2; a += c.area * (g / Math.PI) / ((hz - c.mu) ** 2 + g * g); } return a; };
  // scale: the tallest point reaches 92 % of the plot height
  let fmax = 0;
  const sampleStep = 0.1;
  for (let px = left; px <= right; px += sampleStep) fmax = Math.max(fmax, f(hzAtPx(px)));
  for (const c of comp) fmax = Math.max(fmax, f(c.mu)); // the exact line tops, whatever the pixel grid
  const base = bottom - (o.baselineLift ?? 2);
  const plotH = (base - top) * 0.92;
  const yOf = (hz: number) => base - (f(hz) / fmax) * plotH;
  // anti-aliased polyline, pen width pw
  const pw = o.penWidth ?? 1.2;
  let px0 = left, y0 = yOf(hzAtPx(px0));
  for (let px = left + sampleStep; px <= right + 1e-9; px += sampleStep) {
    const y1 = yOf(hzAtPx(px));
    const bx0 = Math.floor(Math.min(px0, px) - pw), bx1 = Math.ceil(Math.max(px0, px) + pw);
    const by0 = Math.floor(Math.min(y0, y1) - pw), by1 = Math.ceil(Math.max(y0, y1) + pw);
    const dx = px - px0, dy = y1 - y0, len2 = dx * dx + dy * dy;
    for (let yy = by0; yy <= by1; yy++) for (let xx = bx0; xx <= bx1; xx++) {
      const cx = xx + 0.5, cy = yy + 0.5;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((cx - px0) * dx + (cy - y0) * dy) / len2)) : 0;
      const dist = Math.hypot(cx - (px0 + t * dx), cy - (y0 + t * dy));
      const cov = Math.max(0, Math.min(1, pw / 2 + 0.5 - dist));
      if (cov > 0) ink(xx, yy, cov);
    }
    px0 = px; y0 = y1;
  }
  const g = o.noise ? rng(o.seed ?? 7) : null;
  for (let p = 0; p < width * height; p++) {
    const v = Math.max(0, Math.min(255, Math.round(lum[p] + (g ? g() * (o.noise as number) : 0))));
    data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = v; data[p * 4 + 3] = 255;
  }
  return {image: {width, height, data}, truth: {frame: {left, right, top, bottom}, ppmAt, pxAt, lines}};
}
