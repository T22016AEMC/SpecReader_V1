import type {AxisLabel, AxisReading, AxisTick, OcrFn, OcrWord, PixelImage, PlotFrame, Rect} from './types';

/** Characters the OCR may return: digits, sign and point, and the letters of cm, ppm, m/z, wavenumber (both cases) with slash and brackets. */
export const AXIS_OCR_WHITELIST = '0123456789.-+cmpzwavenubrCMPZWAVENUBR/() ';
/** A number is aligned to the nearest tick only when the text centre is this close (pixels); further away it keeps the centre of the text. */
export const TICK_ALIGN_DISTANCE_PX = 8;

/** "−12", "12.5", "0" → number; anything else (units, mixed text, "1.2.3") → null. */
export function parseAxisNumber(raw: string): number | null {
  const t = raw.replace(/[−–—]/g, '-').replace(/\s+/g, '').replace(/^[()\[\]{}|.,:;'"]+|[()\[\]{}|.,:;'"]+$/g, '');
  if (!/^[-+]?\d{1,5}(\.\d{1,3})?$/.test(t)) return null;
  if (/^[-+]?0\d/.test(t)) return null;   // "0400": not an axis label
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** The part of the picture below the axis line, where the tick labels and the axis title are: across the plot width plus a margin for the end labels. */
export function axisLabelRegion(img: PixelImage, frame: PlotFrame, ticks: AxisTick[]): Rect {
  const margin = Math.round(img.width * 0.06);
  const outside = ticks.filter(t => t.side === 'outside');
  const tickLen = outside.length ? Math.max(...outside.map(t => t.length)) : 0;
  return {
    left: Math.max(0, Math.floor(frame.left - margin)),
    right: Math.min(img.width, Math.ceil(frame.right + margin)),
    top: Math.min(img.height - 1, Math.ceil(frame.bottom) + tickLen + 1),
    bottom: img.height,
  };
}

/** Keep the numbers that sit on the row of tick labels (the row with most numbers, the upper one on a tie); numbers on other rows are part of a title. */
function labelRow(words: OcrWord[]): OcrWord[] {
  if (words.length <= 1) return words;
  const hs = words.map(w => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
  const tol = Math.max(3, 0.6 * hs[Math.floor(hs.length / 2)]);
  const rows: {y: number; words: OcrWord[]}[] = [];
  for (const w of [...words].sort((a, b) => a.bbox.y0 + a.bbox.y1 - (b.bbox.y0 + b.bbox.y1))) {
    const cy = (w.bbox.y0 + w.bbox.y1) / 2;
    const row = rows.find(r => Math.abs(r.y - cy) <= tol);
    if (row) { row.words.push(w); row.y = row.words.reduce((s, q) => s + (q.bbox.y0 + q.bbox.y1) / 2, 0) / row.words.length; } else rows.push({y: cy, words: [w]});
  }
  rows.sort((a, b) => b.words.length - a.words.length || a.y - b.y);
  return rows[0].words;
}

/**
 * Read the numbers under the x axis with the injected OCR and align each to the nearest tick (within TICK_ALIGN_DISTANCE_PX; otherwise the text centre is used and `aligned` is false).
 * Never throws for an OCR that returns nothing: the reading is simply empty.
 */
export async function readAxisLabels(img: PixelImage, frame: PlotFrame, ticks: AxisTick[], ocr: OcrFn, alignDistance: number = TICK_ALIGN_DISTANCE_PX): Promise<AxisReading> {
  const region = axisLabelRegion(img, frame, ticks);
  let words: OcrWord[] = [];
  if (region.bottom - region.top >= 6 && region.right - region.left >= 20) {
    words = await ocr(img, region, {whitelist: AXIS_OCR_WHITELIST});
  }
  const numeric: {w: OcrWord; v: number}[] = [];
  const other: OcrWord[] = [];
  for (const w of words) {
    const v = parseAxisNumber(w.text);
    if (v === null) other.push(w); else numeric.push({w, v});
  }
  const rowWords = new Set(labelRow(numeric.map(n => n.w)));
  const onRow = numeric.filter(n => rowWords.has(n.w));
  for (const n of numeric) if (!rowWords.has(n.w)) other.push(n.w);

  const taken = new Map<number, number>();   // tick index -> label index
  const labels: AxisLabel[] = onRow.map(({w, v}, i) => {
    const cx = (w.bbox.x0 + w.bbox.x1) / 2;
    let bi = -1, bd = Infinity;
    ticks.forEach((t, ti) => { const d = Math.abs(t.x - cx); if (d < bd) { bd = d; bi = ti; } });
    const aligned = bi >= 0 && bd <= alignDistance;
    if (aligned) {
      const prev = taken.get(bi);
      if (prev === undefined) taken.set(bi, i);
      else {
        const pd = Math.abs(ticks[bi].x - (onRow[prev].w.bbox.x0 + onRow[prev].w.bbox.x1) / 2);
        if (bd < pd) taken.set(bi, i);
      }
    }
    return {value: v, text: w.text, pixelX: aligned ? ticks[bi].x : cx, textCenterX: cx, confidence: w.confidence, aligned, tickX: aligned ? ticks[bi].x : null};
  });
  // a tick claimed by a closer label: the other label falls back to the centre of its text
  labels.forEach((l, i) => {
    if (!l.aligned) return;
    const ti = ticks.findIndex(t => t.x === l.tickX);
    if (taken.get(ti) !== i) { l.aligned = false; l.tickX = null; l.pixelX = l.textCenterX; }
  });
  labels.sort((a, b) => a.pixelX - b.pixelX);
  return {labels, unitText: other.map(w => w.text).join(' '), words, region};
}
