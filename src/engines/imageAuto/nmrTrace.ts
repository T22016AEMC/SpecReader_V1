import {buildInkMap, type InkMap} from './ink';
import type {PixelImage, Rect} from './types';

/**
 * v1.4.4 stop 3: trace the curve of an ¹H NMR picture, column by column, peaks UP.
 * Same idea as `traceIRPixels` (scan every column of the plot frame, take the ink run that continues the previous column, leave the axis line and the frame alone), with two differences that the NMR needs:
 *  - a tall ink run is NOT thrown away (a sharp peak is a vertical stroke); the value of a column is the TOP edge of the run, with the sub-pixel fraction of the top row;
 *  - a column with no ink above the axis guard is the baseline lying on the axis line, not a gap.
 * A pure function of a pixel array. Nothing here knows about ppm: the picture is traced in pixels and the calibration is applied later.
 */
export interface NmrCurvePoint {
  /** Centre of the pixel column in continuous image coordinates (column i covers [i, i+1), so x = i + 0.5), the convention of the axis ticks. */
  x: number;
  /** Row coordinate of the top edge of the stroke (smaller = higher in the picture); the axis row when the column has no ink. */
  y: number;
}

export interface NmrTrace {
  curve: NmrCurvePoint[];
  /** Columns that had a stroke / all columns. Sparse spectra (a few peaks on a baseline that lies on the axis) are low and still fine. */
  quality: number;
  /** The ink value taken as 100 % coverage. */
  fullInk: number;
}

export interface NmrTraceOptions {
  /** Short vertical marks at the axis that are not part of the spectrum (inside ticks): columns near `x`, rows within `length` of the axis are ignored. */
  tickMarks?: {x: number; length: number}[];
}

/** An ink run counts from this coverage on. */
const RUN_COVERAGE = 0.4;
/** Rows kept clear of the frame (axis line, top line). */
const GUARD_PX = 2;

export function traceNmrPixels(img: PixelImage, frame: Rect, options: NmrTraceOptions = {}, precomputed?: InkMap): NmrTrace {
  const {width: W, height: H} = img;
  const m = precomputed ?? buildInkMap(img);
  const left = Math.max(1, Math.ceil(frame.left) + GUARD_PX), right = Math.min(W - 2, Math.floor(frame.right) - GUARD_PX);
  const top = Math.max(1, Math.ceil(frame.top) + GUARD_PX), bottom = Math.min(H - 2, Math.floor(frame.bottom) - GUARD_PX);
  if (right <= left || bottom <= top) return {curve: [], quality: 0, fullInk: 255};

  // 100 % coverage = the strong end of the ink inside the frame (the stroke of the curve; the frame itself is outside the scanned area)
  const strong: number[] = [];
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) { const v = m.ink[y * W + x]; if (v >= 60) strong.push(v); }
  strong.sort((a, b) => a - b);
  const fullInk = strong.length ? Math.max(60, strong[Math.floor(strong.length * 0.9)]) : 255;
  const cov = (x: number, y: number) => Math.min(1, m.ink[y * W + x] / fullInk);

  const axisY = frame.bottom;
  const ticks = options.tickMarks ?? [];
  const curve: NmrCurvePoint[] = [];
  let prev: {a: number; b: number} | null = null;
  let found = 0;
  for (let x = left; x <= right; x++) {
    const guardBottom = ticks.some(t => Math.abs(x + 0.5 - t.x) <= 1.5) ? Math.min(bottom, Math.floor(frame.bottom - Math.max(...ticks.filter(t => Math.abs(x + 0.5 - t.x) <= 1.5).map(t => t.length)) - 1)) : bottom;
    const runs: {a: number; b: number}[] = [];
    for (let y = top; y <= guardBottom; y++) {
      if (cov(x, y) < RUN_COVERAGE) continue;
      const a = y;
      while (y + 1 <= guardBottom && cov(x, y + 1) >= RUN_COVERAGE) y++;
      runs.push({a, b: y});
    }
    if (!runs.length) { curve.push({x: x + 0.5, y: axisY}); continue; }
    let pick = runs[runs.length - 1]; // the lowest run = nearest to the baseline
    if (prev) {
      const p = prev;
      const touching = runs.filter(r => r.a <= p.b + 2 && r.b >= p.a - 2);
      if (touching.length) pick = touching.reduce((best, r) => (r.b > best.b || (r.b === best.b && r.a < best.a) ? r : best), touching[0]);
    }
    prev = pick;
    found++;
    // sub-pixel top edge: the covered fraction of the top row (and what is left of the row above it) pushes the edge up
    const above = pick.a - 1 >= top ? cov(x, pick.a - 1) : 0;
    curve.push({x: x + 0.5, y: pick.a + 1 - cov(x, pick.a) - (above < RUN_COVERAGE ? above : 0)});
  }
  return {curve, quality: found / Math.max(1, right - left + 1), fullInk};
}
