import {buildInkMap, DARK_INK, type InkMap} from './ink';
import type {PixelImage, PlotFrame} from './types';

/**
 * Plot frame (the rectangle that holds the curve) from the pixels.
 * The bottom edge keeps the rule of `SpectrumParser.detectPlotBoundariesFromPixels` (the row with most dark pixels between 55 % and 96 % of the height, at least 45 % of the width);
 * this adds the top, left and right edges (a line when the picture has one, else the extent of the axis line / a fixed fraction), and a centre of gravity so a thick line gives its middle.
 * Without a usable axis line the old fallback fractions are returned with status UNCERTAIN.
 */
export function detectPlotFrame(img: PixelImage, precomputed?: InkMap): PlotFrame {
  const {width: w, height: h} = img;
  const m = precomputed ?? buildInkMap(img);
  const dark = (x: number, y: number) => m.ink[y * w + x] >= DARK_INK;

  const fallback: PlotFrame = {
    left: Math.round(w * 0.06), right: Math.round(w * 0.94), top: Math.round(h * 0.08), bottom: Math.round(h * 0.86),
    found: {bottom: false, left: false, right: false, top: false}, status: 'UNCERTAIN',
  };

  // ---- bottom edge -------------------------------------------------------------------------------------------------------------
  const x0 = Math.floor(w * 0.03), x1 = Math.floor(w * 0.97);
  const rowCount = new Int32Array(h);
  const r0 = Math.floor(h * 0.55), r1 = Math.min(h - 1, Math.floor(h * 0.96));
  let bestRow = -1, bestCount = 0;
  for (let y = r0; y <= r1; y++) {
    let c = 0;
    for (let x = x0; x <= x1; x++) if (dark(x, y)) c++;
    rowCount[y] = c;
    if (c > bestCount) { bestCount = c; bestRow = y; }
  }
  if (bestRow < 0 || bestCount < w * 0.45) return fallback;
  // The axis line is the LOWEST row that is nearly as full as the fullest one: a curve baseline drawn right above the axis (typical for NMR) is as long, but it is not the axis.
  let anchor = bestRow;
  for (let y = r1; y > bestRow; y--) if (rowCount[y] >= bestCount * 0.9) { anchor = y; break; }
  // a thick or blurred line spreads over a few neighbouring rows: take the middle of that group (no gap allowed, so a line one row above is a separate line)
  let ya = anchor, yb = anchor;
  while (ya - 1 >= r0 && rowCount[ya - 1] >= bestCount * 0.6) ya--;
  while (yb + 1 <= r1 && rowCount[yb + 1] >= bestCount * 0.6) yb++;
  let num = 0, den = 0, axisRow = anchor, peak = -1;
  for (let y = ya; y <= yb; y++) { num += (y + 0.5) * rowCount[y]; den += rowCount[y]; if (rowCount[y] > peak) { peak = rowCount[y]; axisRow = y; } }
  const bottom = den > 0 ? num / den : anchor + 0.5;

  // ---- left / right ends of the axis line ----------------------------------------------------------------------------------------
  let left = -1, right = -1;
  for (let x = 0; x < w; x++) if (dark(x, axisRow)) { left = x; break; }
  for (let x = w - 1; x >= 0; x--) if (dark(x, axisRow)) { right = x + 1; break; }
  if (left < 0 || right - left < w * 0.4) return fallback;

  // vertical frame lines: the longest dark run that ends at the axis line, searched close to the ends of the axis line
  const runUp = (x: number): number => {
    let n = 0, gap = 0;
    for (let y = axisRow - 1; y >= 0; y--) {
      if (dark(x, y)) { n += 1 + gap; gap = 0; } else if (++gap > 1) break;
    }
    return n;
  };
  const minRun = Math.max(10, (axisRow) * 0.5);
  const pickLine = (from: number, to: number): {x: number; run: number} | null => {
    let bx = -1, br = 0;
    for (let x = Math.max(0, from); x <= Math.min(w - 1, to); x++) {
      const r = runUp(x);
      if (r > br) { br = r; bx = x; }
    }
    if (bx < 0 || br < minRun) return null;
    // middle of the neighbouring columns that are nearly as long (a 2–3 px line)
    let sx = 0, sw = 0;
    for (let x = Math.max(0, bx - 3); x <= Math.min(w - 1, bx + 3); x++) { const r = runUp(x); if (r >= br * 0.9) { sx += (x + 0.5) * r; sw += r; } }
    return {x: sw > 0 ? sx / sw : bx + 0.5, run: br};
  };
  const reach = Math.round(w * 0.06);
  const lv = pickLine(left - 2, left + reach);
  const rv = pickLine(right - 1 - reach, right + 1);
  const found = {bottom: true, left: lv !== null, right: rv !== null, top: false};
  if (lv) left = lv.x;
  if (rv) right = rv.x;

  // ---- top edge --------------------------------------------------------------------------------------------------------------
  let top = Math.max(8, Math.floor(h * 0.06));
  const tx0 = Math.floor(left) + 1, tx1 = Math.ceil(right) - 1;
  const tBest = {row: -1, count: 0};
  for (let y = 0; y < Math.max(1, Math.floor(axisRow - h * 0.3)); y++) {
    let c = 0;
    for (let x = tx0; x <= tx1; x++) if (dark(x, y)) c++;
    if (c > tBest.count) { tBest.count = c; tBest.row = y; }
  }
  if (tBest.row >= 0 && tBest.count >= (tx1 - tx0 + 1) * 0.6) {
    top = tBest.row + 0.5;
    found.top = true;
  } else if (lv || rv) {
    // no top line, but a side line: its upper end is the top of the frame
    const run = Math.max(lv?.run ?? 0, rv?.run ?? 0);
    top = Math.max(0, axisRow - run);
  }
  return {left, right, top, bottom, found, status: right - left >= w * 0.4 ? 'DETECTED' : 'UNCERTAIN'};
}
