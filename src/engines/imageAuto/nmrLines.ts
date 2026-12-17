import type {NmrCurvePoint} from './nmrTrace';

/**
 * v1.4.4 stop 3: spectral LINES of a traced ¹H curve (pixels only). This is the module's own detector: it does not use `detectPeaksFromSeries` and its 0.06 ppm merge distance
 * (which would melt a multiplet into one peak). The only distance rule is in pixels: two lines closer than MIN_LINE_SEPARATION_PX are one line.
 */
export const MIN_LINE_SEPARATION_PX = 2;

export interface NmrLine {
  /** Index of the column of the maximum in the curve array. */
  index: number;
  /** Sub-pixel position (continuous image coordinates). */
  x: number;
  /** Height above the local baseline, in pixels. */
  height: number;
  /** Width at half height in pixels; null when a neighbour line hides one of the two crossings (then the line is not used for a width comparison). */
  fwhm: number | null;
  /** The lowest column between this line and the previous / next line (or the end of the curve): the limits of what belongs to this line. */
  leftLimit: number;
  rightLimit: number;
}

export interface NmrLineDetection {
  lines: NmrLine[];
  /** Height above the local baseline, per column (same indexing as the curve). */
  heights: Float64Array;
  /** Noise level in pixels (a robust estimate; floored). */
  sigma: number;
  maxHeight: number;
  minHeight: number;
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * q)))];

/** Local baseline of the curve = a high quantile of y (the baseline is the LOWEST part of the picture, y largest) in a window, smoothed. */
function baselineRows(y: number[]): Float64Array {
  const n = y.length;
  const half = Math.max(25, Math.min(120, Math.round(n * 0.08)));
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = y.slice(Math.max(0, i - half), Math.min(n, i + half + 1)).sort((a, b) => a - b);
    raw[i] = quantile(w, 0.85);
  }
  const out = new Float64Array(n);
  const sm = Math.max(3, Math.round(half / 2));
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - sm); j <= Math.min(n - 1, i + sm); j++) { s += raw[j]; c++; }
    out[i] = s / c;
  }
  return out;
}

export function detectNmrLines(curve: NmrCurvePoint[]): NmrLineDetection {
  const n = curve.length;
  const empty: NmrLineDetection = {lines: [], heights: new Float64Array(n), sigma: 0.15, maxHeight: 0, minHeight: 0};
  if (n < 5) return empty;
  const y = curve.map(p => p.y);
  const base = baselineRows(y);
  const h = new Float64Array(n);
  for (let i = 0; i < n; i++) h[i] = Math.max(0, base[i] - y[i]);
  const diffs = Array.from({length: n - 1}, (_, i) => Math.abs(h[i + 1] - h[i])).sort((a, b) => a - b);
  const sigma = Math.max(0.12, (quantile(diffs, 0.5) / 0.67449) / Math.SQRT2);
  let maxHeight = 0;
  for (let i = 0; i < n; i++) if (h[i] > maxHeight) maxHeight = h[i];
  const minHeight = Math.max(4 * sigma, 2, 0.01 * maxHeight);
  const minProminence = Math.max(3 * sigma, 1.5, 0.007 * maxHeight);
  if (maxHeight < minHeight) return {...empty, heights: h, sigma, maxHeight, minHeight};

  // local maxima with a prominence (the depth to the higher of the two valleys on either side)
  const candidates: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    if (h[i] < minHeight || !(h[i] > h[i - 1]) || !(h[i] >= h[i + 1])) continue;
    let lo = h[i];
    for (let j = i - 1; j >= 0 && h[j] <= h[i]; j--) lo = Math.min(lo, h[j]);
    let ro = h[i];
    for (let j = i + 1; j < n && h[j] <= h[i]; j++) ro = Math.min(ro, h[j]);
    if (h[i] - Math.max(lo, ro) >= minProminence) candidates.push(i);
  }
  // two maxima closer than the minimum separation are one line (the higher one stays)
  const kept: number[] = [];
  for (const i of candidates) {
    const last = kept[kept.length - 1];
    if (last !== undefined && curve[i].x - curve[last].x < MIN_LINE_SEPARATION_PX) { if (h[i] > h[last]) kept[kept.length - 1] = i; } else kept.push(i);
  }

  const lines: NmrLine[] = kept.map((i, k) => {
    // limits = the lowest column between neighbours (the curve end for the outer lines)
    const prevI = kept[k - 1], nextI = kept[k + 1];
    let leftLimit = 0, rightLimit = n - 1;
    if (prevI !== undefined) { leftLimit = prevI; for (let j = prevI; j <= i; j++) if (h[j] < h[leftLimit]) leftLimit = j; }
    if (nextI !== undefined) { rightLimit = nextI; for (let j = i; j <= nextI; j++) if (h[j] < h[rightLimit]) rightLimit = j; }
    const H = h[i], half = H / 2;
    // centre = the centre of gravity of what stands above half height, inside the limits (stable to a fraction of a pixel; the stroke dilates both sides alike)
    let lo = i, hi = i;
    while (lo - 1 >= leftLimit && h[lo - 1] >= half) lo--;
    while (hi + 1 <= rightLimit && h[hi + 1] >= half) hi++;
    let sw = 0, sx = 0;
    for (let j = lo; j <= hi; j++) { const w = h[j] - half; sw += w; sx += w * curve[j].x; }
    const x = sw > 0 ? sx / sw : curve[i].x;
    // width at half height: both crossings must lie inside the limits
    let fwhm: number | null = null;
    if (lo - 1 >= leftLimit && hi + 1 <= rightLimit) {
      const xl = curve[lo - 1].x + (half - h[lo - 1]) * (curve[lo].x - curve[lo - 1].x) / (h[lo] - h[lo - 1]);
      const xr = curve[hi].x + (h[hi] - half) * (curve[hi + 1].x - curve[hi].x) / (h[hi] - h[hi + 1]);
      if (Number.isFinite(xl) && Number.isFinite(xr) && xr > xl) fwhm = xr - xl;
    }
    return {index: i, x, height: H, fwhm, leftLimit, rightLimit};
  });
  return {lines, heights: h, sigma, maxHeight, minHeight};
}
