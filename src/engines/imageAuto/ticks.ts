import {buildInkMap, NOISE_FLOOR, type InkMap} from './ink';
import type {AxisTick, PixelImage, PlotFrame} from './types';

/**
 * Tick marks on the x axis: short dark runs that leave the axis line (outside it, or else inside it), at most a few pixels wide.
 * The position is the centre of gravity of the ink over the first rows next to the axis line, so a line drawn between two pixels still gives a sub-pixel position.
 * Where long and short ticks mix (minor ticks), only the long ones (≥ 70 % of the longest) are returned, because only they carry a label.
 */
export interface TickOptions {
  /** Shortest run that counts as a tick. */
  minLength?: number;
}

const SOFT_INK = 70;

interface Cluster {x: number; length: number; strength: number; side: 'outside' | 'inside'}

function collect(m: InkMap, a0: number, a1: number, xFrom: number, xTo: number, side: 'outside' | 'inside', minLen: number, cap: number): Cluster[] {
  const {width: w, height: h, ink} = m;
  const runs = new Int32Array(w);
  for (let x = Math.max(0, xFrom); x <= Math.min(w - 1, xTo); x++) {
    let n = 0;
    if (side === 'outside') { for (let y = a1 + 1; y < h && ink[y * w + x] >= SOFT_INK; y++) { n++; if (n >= cap) break; } }
    else { for (let y = a0 - 1; y >= 0 && ink[y * w + x] >= SOFT_INK; y--) { n++; if (n >= cap) break; } }
    runs[x] = n;
  }
  const out: Cluster[] = [];
  let x = Math.max(0, xFrom);
  const last = Math.min(w - 1, xTo);
  while (x <= last) {
    if (runs[x] < minLen) { x++; continue; }
    let e = x;
    while (e + 1 <= last && (runs[e + 1] >= minLen || (e + 2 <= last && runs[e + 2] >= minLen))) e++;
    const width = e - x + 1;
    const maxRun = Math.max(...Array.from(runs.subarray(x, e + 1)));
    // a run that reached the cap is a long vertical structure (curve, grid line, frame line), and a wide block is text or a filled area
    if (width <= 5 && maxRun < cap) {
      const rowsUsed = Math.max(1, Math.min(3, maxRun - 1));
      let sx = 0, sw = 0;
      // the neighbouring columns carry the part of a line that falls between two pixels (too faint to count as a run, but they move the centre), so they join the centre of gravity
      for (let cx = Math.max(0, x - 1); cx <= Math.min(w - 1, e + 1); cx++) {
        let wt = 0;
        for (let k = 0; k < rowsUsed; k++) {
          const y = side === 'outside' ? a1 + 2 + k : a0 - 2 - k;
          if (y >= 0 && y < h) wt += Math.max(0, ink[y * w + cx] - NOISE_FLOOR);
        }
        sx += (cx + 0.5) * wt;
        sw += wt;
      }
      if (sw > 0) out.push({x: sx / sw, length: maxRun, strength: sw, side});
    }
    x = e + 1;
  }
  return out;
}

export function detectAxisTicks(img: PixelImage, frame: PlotFrame, options: TickOptions = {}, precomputed?: InkMap): AxisTick[] {
  const m = precomputed ?? buildInkMap(img);
  const {width: w, height: h, ink} = m;
  // the axis line itself: the fullest row within a few pixels of the frame bottom
  const centre = Math.round(frame.bottom - 0.5);
  let ar = centre, ac = -1;
  const x0 = Math.max(0, Math.floor(frame.left)), x1 = Math.min(w - 1, Math.ceil(frame.right));
  for (let y = Math.max(0, centre - 4); y <= Math.min(h - 1, centre + 4); y++) {
    let c = 0;
    for (let x = x0; x <= x1; x++) if (ink[y * w + x] >= 105) c++;
    if (c > ac) { ac = c; ar = y; }
  }
  if (ac < (x1 - x0) * 0.3) return [];
  // the rows of the axis line (a thick line is several rows)
  let a0 = ar, a1 = ar;
  const full = (y: number) => { let c = 0; for (let x = x0; x <= x1; x++) if (ink[y * w + x] >= 105) c++; return c >= ac * 0.7; };
  while (a0 - 1 >= 0 && full(a0 - 1)) a0--;
  while (a1 + 1 < h && full(a1 + 1)) a1++;

  const minLen = options.minLength ?? 3;
  const cap = Math.max(16, Math.round(h * 0.06));
  const xFrom = x0 - 3, xTo = x1 + 3;
  const pick = (cs: Cluster[]): Cluster[] => {
    if (cs.length === 0) return cs;
    const longest = Math.max(...cs.map(c => c.length));
    return cs.filter(c => c.length >= longest * 0.7);
  };
  const outside = pick(collect(m, a0, a1, xFrom, xTo, 'outside', minLen, cap));
  const inside = pick(collect(m, a0, a1, xFrom, xTo, 'inside', minLen, cap));
  const chosen = inside.length > outside.length ? inside : outside;
  return chosen.map(c => ({x: c.x, length: c.length, strength: c.strength, side: c.side})).sort((a, b) => a.x - b.x);
}
