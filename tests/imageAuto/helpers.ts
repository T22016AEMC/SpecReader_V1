import type {OcrFn, OcrWord, PixelImage} from '../../src/engines/imageAuto';

/** Pixel-array drawing for the unit tests: no canvas, no DOM. Everything is synthetic. */
export function blank(width: number, height: number, bg = 255): PixelImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = bg; data[i + 3] = 255; }
  return {width, height, data};
}

export function setGray(img: PixelImage, x: number, y: number, ink: number /* 0..1 coverage of a black line */) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  const v = Math.round(img.data[i] * (1 - ink));
  img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(img.data[i], v);
}

/** A vertical line of `lineWidth` px centred on the continuous coordinate xc (anti-aliased by area coverage). */
export function vline(img: PixelImage, xc: number, y0: number, y1: number, lineWidth = 1) {
  const a = xc - lineWidth / 2, b = xc + lineWidth / 2;
  for (let x = Math.floor(a); x < Math.ceil(b); x++) {
    const cov = Math.max(0, Math.min(x + 1, b) - Math.max(x, a));
    for (let y = Math.floor(y0); y < Math.ceil(y1); y++) setGray(img, x, y, cov);
  }
}
/** A horizontal line of `lineWidth` px centred on yc, from x0 to x1. */
export function hline(img: PixelImage, yc: number, x0: number, x1: number, lineWidth = 1) {
  const a = yc - lineWidth / 2, b = yc + lineWidth / 2;
  for (let y = Math.floor(a); y < Math.ceil(b); y++) {
    const cov = Math.max(0, Math.min(y + 1, b) - Math.max(y, a));
    for (let x = Math.floor(x0); x < Math.ceil(x1); x++) setGray(img, x, y, cov);
  }
}
export function rect(img: PixelImage, l: number, t: number, r: number, b: number, lw = 1) {
  hline(img, t, l, r, lw); hline(img, b, l, r, lw); vline(img, l, t, b, lw); vline(img, r, t, b, lw);
}

export interface PlotLayout {
  width: number; height: number; left: number; right: number; top: number; bottom: number;
  frame: 'box' | 'axisOnly';
  tickLen: number;
  /** pixel positions (continuous) of the ticks */
  ticks: number[];
  inside?: boolean;
}

/** A plot: frame (box or only the axis line), ticks on the x axis, and a few curve strokes (vertical lines, as in an NMR) that must not be taken for ticks. */
export function drawPlot(p: PlotLayout, withPeaks = true): PixelImage {
  const img = blank(p.width, p.height);
  if (p.frame === 'box') rect(img, p.left, p.top, p.right, p.bottom);
  else hline(img, p.bottom, p.left, p.right);
  for (const x of p.ticks) {
    if (p.inside) vline(img, x, p.bottom - p.tickLen, p.bottom); else vline(img, x, p.bottom, p.bottom + p.tickLen);
  }
  if (withPeaks) for (const [x, h] of [[p.left + (p.right - p.left) * 0.31, 0.6], [p.left + (p.right - p.left) * 0.62, 0.8]]) vline(img, x, p.bottom - (p.bottom - p.top) * h, p.bottom - 3, 1.4);
  return img;
}

export const evenTicks = (left: number, right: number, n: number) => Array.from({length: n}, (_, i) => left + (right - left) * i / (n - 1));

/** The words an ideal OCR would return for numbers under ticks: bounding box 22 px wide, centred on the tick, 9 px high, 6 px below the axis. */
export function idealWords(values: number[], xs: number[], axisY: number, opts: {halfWidth?: number; dy?: number; confidence?: number} = {}): OcrWord[] {
  const hw = opts.halfWidth ?? 11;
  return values.map((v, i) => ({text: String(v), confidence: opts.confidence ?? 95, bbox: {x0: xs[i] - hw, y0: axisY + (opts.dy ?? 8), x1: xs[i] + hw, y1: axisY + (opts.dy ?? 8) + 9}}));
}
export const fixedOcr = (words: OcrWord[]): OcrFn => async () => words;
