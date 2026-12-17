/**
 * Synthetic spectrum pictures for the v1.4.4 stop-2 tests. Browser code (canvas): drawn from scratch, never from a real spectrum.
 * Ticks are drawn at fractional positions on purpose (anti-aliased), as in a real export, so the sub-pixel tick positions are exercised.
 */
export interface SynthSpec {
  id: string;
  modality: 'IR' | '1H_NMR' | '13C_NMR';
  width: number;
  height: number;
  font: 'sans' | 'serif';
  fontPx: number;
  /** Left and right ends of the axis (IR: hi 4000, lo 400) and the distance between labelled ticks. */
  hi: number;
  lo: number;
  labelStep: number;
  /** IR only: pixels per cm⁻¹ below 2000 are `ratio` times those above (the axis changes scale at 2000). 1 = an even axis. */
  breakRatio?: number;
  frameStyle: 'box' | 'axisOnly';
  unitLabel: string | null;
  tickLen?: number;
  noiseSigma?: number;
  /** Stop 3: replaces the built-in lines [centre, width (same unit as the axis), height 0–1]; data only, so a case can be sent to the browser as JSON. */
  lines?: [number, number, number][];
  blurPx?: number;
}

export interface SynthTruth {
  /** Every labelled tick: value and its true pixel position (continuous coordinates). */
  ticks: {value: number; pixelX: number}[];
  frame: {left: number; right: number; top: number; bottom: number};
  valueToPixel: (v: number) => number;
}

const FONT = {sans: 'Arial, Helvetica, sans-serif', serif: '"Times New Roman", Times, serif'};

export function drawSynthetic(spec: SynthSpec): {canvas: HTMLCanvasElement; truth: SynthTruth} {
  const c = document.createElement('canvas');
  c.width = spec.width;
  c.height = spec.height;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, spec.width, spec.height);
  const labelH = spec.fontPx * 1.15;
  const tickLen = spec.tickLen ?? Math.max(4, Math.round(spec.fontPx * 0.5));
  const left = Math.round(spec.width * 0.075) + 0.5, right = Math.round(spec.width * 0.965) + 0.5;
  const top = Math.round(spec.height * 0.05) + 0.5;
  const bottom = Math.round(spec.height - (tickLen + labelH * (spec.unitLabel ? 2.7 : 1.7) + 6)) + 0.5;
  const W = right - left;
  const r = spec.breakRatio ?? 1;
  let valueToPixel: (v: number) => number;
  let pixelToValue: (px: number) => number;
  if (spec.modality === 'IR' && r !== 1) {
    // pixels per cm⁻¹: s above 2000, r·s below; the whole axis spans W
    const s = W / ((spec.hi - 2000) + r * (2000 - spec.lo));
    const x2000 = left + (spec.hi - 2000) * s;
    valueToPixel = v => (v >= 2000 ? left + (spec.hi - v) * s : x2000 + (2000 - v) * r * s);
    pixelToValue = px => (px <= x2000 ? spec.hi - (px - left) / s : 2000 - (px - x2000) / (r * s));
  } else {
    valueToPixel = v => left + ((spec.hi - v) / (spec.hi - spec.lo)) * W;
    pixelToValue = px => spec.hi - ((px - left) / W) * (spec.hi - spec.lo);
  }
  g.strokeStyle = '#000000';
  g.fillStyle = '#000000';
  g.lineWidth = 1;
  g.beginPath();
  if (spec.frameStyle === 'box') g.rect(left, top, W, bottom - top);
  else { g.moveTo(left, bottom); g.lineTo(right, bottom); }
  g.stroke();
  // curve first, ticks on top
  g.strokeStyle = '#1455dd';
  g.lineWidth = 1.4;
  g.beginPath();
  const base = spec.modality === 'IR' ? top + (bottom - top) * 0.12 : bottom - 2;
  const lines = spec.lines ? spec.lines : spec.modality === 'IR'
    ? [[3350, 150, 0.55], [2930, 40, 0.32], [1715, 18, 0.72], [1240, 30, 0.4], [1050, 28, 0.6], [760, 16, 0.3]]
    : spec.modality === '1H_NMR' ? [[7.26, 0.04, 0.5], [3.7, 0.05, 0.8], [2.1, 0.05, 0.6], [1.2, 0.06, 0.9]] : [[170, 0.6, 0.5], [128, 0.6, 0.6], [77, 0.6, 0.8], [52, 0.6, 0.4], [20, 0.6, 0.55]];
  const sample = (px: number): number => {
    const v = pixelToValue(px);
    let a = 0;
    for (const [mu, sd, h] of lines) a += h * Math.exp(-Math.pow((v - mu) / sd, 2));
    return a;
  };
  for (let px = left + 2; px <= right - 2; px += 1) {
    const a = Math.min(1, sample(px));
    const y = spec.modality === 'IR' ? base + a * (bottom - top) * 0.8 : base - a * (bottom - top) * 0.8;
    if (px === left + 2) g.moveTo(px, y); else g.lineTo(px, y);
  }
  g.stroke();
  // ticks and labels
  g.strokeStyle = '#000000';
  g.lineWidth = 1;
  g.font = `${spec.fontPx}px ${FONT[spec.font]}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const ticks: SynthTruth['ticks'] = [];
  const first = Math.ceil(spec.lo / spec.labelStep) * spec.labelStep;
  for (let v = first; v <= spec.hi + 1e-9; v += spec.labelStep) {
    const value = Number(v.toFixed(6));
    const x = valueToPixel(value);
    g.beginPath();
    g.moveTo(x, bottom);
    g.lineTo(x, bottom + tickLen);
    g.stroke();
    g.fillText(String(value), x, bottom + tickLen + 3 + spec.fontPx * 0.85);
    ticks.push({value, pixelX: x});
  }
  if (spec.unitLabel) {
    g.font = `${spec.fontPx + 1}px ${FONT[spec.font]}`;
    g.fillText(spec.unitLabel, (left + right) / 2, bottom + tickLen + 3 + spec.fontPx * 0.85 + labelH + 4);
  }
  let out = c;
  if (spec.blurPx) {
    const b = document.createElement('canvas');
    b.width = c.width; b.height = c.height;
    const bg = b.getContext('2d')!;
    bg.filter = `blur(${spec.blurPx}px)`;
    bg.drawImage(c, 0, 0);
    out = b;
  }
  if (spec.noiseSigma) {
    const o = out.getContext('2d')!;
    const d = o.getImageData(0, 0, out.width, out.height);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    for (let i = 0; i < d.data.length; i += 4) {
      const n = gauss() * spec.noiseSigma;
      d.data[i] = Math.max(0, Math.min(255, d.data[i] + n));
      d.data[i + 1] = Math.max(0, Math.min(255, d.data[i + 1] + n));
      d.data[i + 2] = Math.max(0, Math.min(255, d.data[i + 2] + n));
    }
    o.putImageData(d, 0, 0);
  }
  return {canvas: out, truth: {ticks, frame: {left, right, top, bottom}, valueToPixel}};
}
