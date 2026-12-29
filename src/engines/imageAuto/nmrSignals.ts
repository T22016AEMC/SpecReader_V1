import {detectNmrLines, type NmrLine, type NmrLineDetection} from './nmrLines';
import type {NmrCurvePoint} from './nmrTrace';

/**
 * v1.4.4 stop 3: from the lines of a traced ¹H curve to SIGNALS: grouping by spacing in Hz, multiplicity s/d/t/q/m, integral from the area.
 * A pure function of the traced curve and a pixel→ppm mapping. Nothing is guessed: whatever the picture cannot show stays null (see `classifyGroup`).
 * Numbers that are the module's own engineering choices (not measured on real spectra) are collected in NMR_AUTO_CONFIG.
 */
export const NMR_AUTO_CONFIG = {
  /** Neighbouring lines closer than this (Hz) belong to one signal. */
  groupMaxSpacingHz: 18,
  /** Multiplicity needs the spacing to be at least this many pixels (a doublet that is 1–2 px wide cannot be told from a broad line). */
  minSpacingPx: 3,
  /** Every intensity ratio of a binomial pattern may be off by this fraction. */
  intensityTolerance: 0.35,
  /** Equal spacing: lines may differ by this fraction of the mean spacing, or by this many Hz. */
  spacingTolerance: 0.2,
  spacingToleranceHz: 1,
  /**
   * Added by stage 3 (stricter than the specification): d / t / q are named only when the valley between neighbouring lines goes down to at most this fraction of the lower neighbour. Lines that overlap
   * heavily hide their outer members (a quartet of broad lines shows as two bumps), and the intensity pattern of what is left then looks like a doublet. Such a group is called m.
   */
  multipletWidthRatio: 1.5,
  maxValleyFraction: 0.5,
  /** A single line is a singlet only when its width is at most this many times the narrowest single line. */
  singletWidthRatio: 3,
  /** Added by stage 3 (stricter than the specification): a picture whose 3 px are worth more than this many Hz cannot show an ordinary J, so a lone line is not called a singlet there. */
  singletResolvableHz: 7,
  /** The integration window of a signal grows outward until the curve is below this fraction of the signal's tallest line (or the noise floor), or until the valley to the next signal. */
  tailFraction: 0.01,
  /** An integer conversion that needs more hydrogens than this is not believable and is not filled. */
  maxPlausibleH: 40,
  /**
   * The area is measured on the TOP edge of the stroke, which the column width and the pen widen by about 2 px at every line. That widening is proportional to the line height, so the areas of lines of EQUAL width
   * stay proportional to the hydrogens, but only while the lines are wide enough to be resolved at all: the integral is withheld when the median line width is below this many pixels
   * (a multiplet of sub-pixel lines merges into one line and its area means nothing) ...
   */
  minMedianLineWidthPx: 2.2,
  /** ... or when the widest line is more than this many times the narrowest (a broad line and a sharp line are widened by different shares of their area). */
  maxLineWidthSpread: 1.6,
} as const;

export type AutoMultiplicity = 's' | 'd' | 't' | 'q' | 'm';

export type OverlapSign = {kind: 'WIDE'; hz: number} | {kind: 'NOT_INTEGER'; raw: number} | {kind: 'BROAD_LINE'};
/** ENGINEERING JUDGEMENT: a first-order multiplet of one kind of H is seldom wider than 45 Hz (septet of an isopropyl group: 42 Hz); a ratio further than 0.25 from an integer (above 1.2 H) is not one clean group. */
export const OVERLAP_CONFIG = {maxSpanHz: 45, maxIntegerError: 0.25, integerErrorFrom: 1.2} as const;
/** v1.4.11: signs that one group of lines holds several kinds of H. Nothing is split: the label stays m (or empty) and the whole integral counts. */
export function overlapSigns(s: {multiplicity: AutoMultiplicity | null; spacingsHz: number[]; integrationRaw: number | null; lines: {fwhm: number | null}[]}, narrowestSingleFwhm: number | null): OverlapSign[] {
  const O = OVERLAP_CONFIG, out: OverlapSign[] = [], span = s.spacingsHz.reduce((a, b) => a + b, 0);
  if (s.multiplicity === 'm' && span > O.maxSpanHz) out.push({kind: 'WIDE', hz: Math.round(span)});
  if ((s.multiplicity === 'm' || s.multiplicity === null) && s.integrationRaw !== null && s.integrationRaw > O.integerErrorFrom && Math.abs(s.integrationRaw - Math.round(s.integrationRaw)) >= O.maxIntegerError) out.push({kind: 'NOT_INTEGER', raw: s.integrationRaw});
  if (s.lines.length === 1 && s.multiplicity === null && s.lines[0].fwhm !== null && narrowestSingleFwhm !== null && s.lines[0].fwhm > NMR_AUTO_CONFIG.singletWidthRatio * narrowestSingleFwhm) out.push({kind: 'BROAD_LINE'});
  return out;
}

export interface NmrAutoSignal {
  /** Stable id from the pixel of the signal's centre, e.g. `1H_NMR-auto-px412`. */
  id: string;
  lines: NmrLine[];
  /** Intensity-weighted centre of the lines (continuous image coordinates). */
  centerPx: number;
  /** First and last line positions. */
  firstPx: number;
  lastPx: number;
  /** Height of the tallest line above the baseline in pixels. */
  heightPx: number;
  ppm: number;
  /** Area above the local baseline, in px². */
  area: number | null;
  /** Integer hydrogens (rounded); null = not filled. */
  integration: number | null;
  /** The ratio before rounding. */
  integrationRaw: number | null;
  multiplicity: AutoMultiplicity | null;
  /** Coupling constant in Hz (one decimal); only for d, t, q. */
  jHz: number | null;
  spacingsHz: number[];
  /** v1.4.11: why this group may be several overlapping signals (display only; [] = no sign of it). */
  overlap: OverlapSign[];
  /** True for a signal that was excluded from the integral conversion (solvent residual, TMS). */
  excluded: boolean;
}

export interface NmrAutoOptions {
  /** Image x (continuous) → ppm. */
  ppmAt: (px: number) => number;
  /** Without a frequency nothing is grouped, no multiplicity and no integral is given: every line is its own signal. */
  frequencyMHz?: number;
  /** Signals at these ppm (solvent residual, TMS) are not given an integral and do not take part in the conversion. */
  excludeFromIntegration?: (ppm: number) => boolean;
  /** Pixels of the pictures' ppm axis, to turn a spacing in pixels into Hz. Defaults to the mapping at the signal. */
}

export interface NmrAutoResult {
  signals: NmrAutoSignal[];
  lineCount: number;
  detection: NmrLineDetection;
  /** Hz per pixel in the middle of the curve (0 without a frequency). */
  hzPerPx: number;
  notes: string[];
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Binomial intensity patterns of the first-order multiplets that may be named. */
const PATTERNS: Record<2 | 3 | 4, {name: 'd' | 't' | 'q'; heights: number[]}> = {
  2: {name: 'd', heights: [1, 1]},
  3: {name: 't', heights: [1, 2, 1]},
  4: {name: 'q', heights: [1, 3, 3, 1]},
};

/**
 * The multiplicity of one group of lines.
 *  1 line: s only when its width is at most 3× the narrowest single line AND the picture could resolve an ordinary J (else null: an unresolved doublet looks just like a singlet);
 *  2, 3, 4 lines: d, t, q only when the heights follow 1:1, 1:2:1, 1:3:3:1 (each within 35 %), the spacings are equal (20 % or 1 Hz) and the spacing is at least 3 px; J = the spacing;
 *  2 or more lines that do not fit: m, no J. Anything else: null.
 */
export function classifyGroup(lines: NmrLine[], spacingsHz: number[], spacingsPx: number[], valleyHeights: number[], ctx: {narrowestSingleFwhm: number | null; referenceFwhm: number | null; hzPerPx: number}): {multiplicity: AutoMultiplicity | null; jHz: number | null} {
  const C = NMR_AUTO_CONFIG;
  const n = lines.length;
  if (n === 1) {
    const w = lines[0].fwhm;
    const resolvable = C.minSpacingPx * ctx.hzPerPx <= C.singletResolvableHz;
    if (w !== null && ctx.narrowestSingleFwhm !== null && w <= C.singletWidthRatio * ctx.narrowestSingleFwhm && resolvable) return {multiplicity: 's', jHz: null};
    return {multiplicity: null, jHz: null};
  }
  if (n >= 2 && n <= 4) {
    const pat = PATTERNS[n as 2 | 3 | 4];
    const total = lines.reduce((a, l) => a + l.height, 0), scale = total / pat.heights.reduce((a, b) => a + b, 0);
    const intensityOk = lines.every((l, i) => Math.abs(l.height - scale * pat.heights[i]) <= C.intensityTolerance * scale * pat.heights[i]);
    const meanHz = spacingsHz.reduce((a, b) => a + b, 0) / spacingsHz.length;
    const equalOk = spacingsHz.every(a => spacingsHz.every(b => Math.abs(a - b) <= C.spacingTolerance * meanHz || Math.abs(a - b) <= C.spacingToleranceHz));
    const pixelsOk = Math.min(...spacingsPx) >= C.minSpacingPx;
    // every line of a first-order multiplet is about as wide as a line that stands alone; wider lines are an unresolved dd or m
    const refWidth = ctx.referenceFwhm;
    const widthsOk = refWidth === null || lines.every(l => l.fwhm !== null && l.fwhm <= C.multipletWidthRatio * refWidth);
    const valleysOk = widthsOk && valleyHeights.every((v, i) => v <= C.maxValleyFraction * Math.min(lines[i].height, lines[i + 1].height));
    if (intensityOk && equalOk && pixelsOk && valleysOk) return {multiplicity: pat.name, jHz: round1(meanHz)};
  }
  return {multiplicity: 'm', jHz: null};
}

export function analyzeNmrCurve(curve: NmrCurvePoint[], options: NmrAutoOptions): NmrAutoResult {
  const C = NMR_AUTO_CONFIG;
  const detection = detectNmrLines(curve);
  const {lines, heights: h, sigma} = detection;
  const notes: string[] = [];
  const mhz = options.frequencyMHz && options.frequencyMHz > 0 ? options.frequencyMHz : 0;
  const mid = curve.length ? curve[Math.floor(curve.length / 2)].x : 0;
  const ppmPerPx = curve.length > 1 ? Math.abs(options.ppmAt(mid + 0.5) - options.ppmAt(mid - 0.5)) : 0;
  const hzPerPx = mhz ? ppmPerPx * mhz : 0;
  const hzBetween = (a: number, b: number) => Math.abs(options.ppmAt(b) - options.ppmAt(a)) * mhz;
  if (!lines.length) return {signals: [], lineCount: 0, detection, hzPerPx, notes};

  // 1) groups: without a frequency every line stays alone; with one, neighbours within the spacing limit are one signal
  const groups: NmrLine[][] = [];
  for (const line of lines) {
    const last = groups[groups.length - 1];
    if (mhz && last && hzBetween(last[last.length - 1].x, line.x) <= C.groupMaxSpacingHz) last.push(line); else groups.push([line]);
  }
  if (!mhz) notes.push('NO_FREQUENCY');

  // 2) the narrowest single line (the width reference of the singlet test)
  const singleWidths = groups.filter(g => g.length === 1 && g[0].fwhm !== null).map(g => g[0].fwhm as number);
  const narrowest = singleWidths.length ? Math.min(...singleWidths) : null;

  const allWidths = lines.map(l => l.fwhm).filter((w): w is number => w !== null);
  const referenceFwhm = allWidths.length ? Math.min(...allWidths) : null;

  // 3) per signal: centre, multiplicity, area
  const signals: NmrAutoSignal[] = groups.map((g, gi) => {
    const wsum = g.reduce((a, l) => a + l.height, 0);
    const center = g.reduce((a, l) => a + l.height * l.x, 0) / wsum;
    const heightPx = Math.max(...g.map(l => l.height));
    const spacingsPx = g.slice(1).map((l, i) => l.x - g[i].x);
    const spacingsHz = mhz ? g.slice(1).map((l, i) => hzBetween(g[i].x, l.x)) : [];
    const cls = mhz ? classifyGroup(g, spacingsHz, spacingsPx, g.slice(1).map(l => h[l.leftLimit]), {narrowestSingleFwhm: narrowest, referenceFwhm, hzPerPx}) : {multiplicity: null, jHz: null};
    // integration window: from the first line outward until the tail is gone or the valley to the neighbour is reached
    const tail = Math.max(1.2 * sigma, C.tailFraction * heightPx, 0.4);
    let start = g[0].index, end = g[g.length - 1].index;
    const lowLimit = g[0].leftLimit, highLimit = g[g.length - 1].rightLimit;
    while (start - 1 >= lowLimit && h[start - 1] > tail && g[0].index - start < 400) start--;
    while (end + 1 <= highLimit && h[end + 1] > tail && end - g[g.length - 1].index < 400) end++;
    let area = 0;
    for (let j = start; j <= end; j++) area += h[j];
    const ppm = options.ppmAt(center);
    return {
      id: `1H_NMR-auto-px${Math.round(center)}`, lines: g, centerPx: center, firstPx: g[0].x, lastPx: g[g.length - 1].x, heightPx, ppm,
      area: mhz ? area : null, integration: null, integrationRaw: null, multiplicity: cls.multiplicity, jHz: cls.jHz, spacingsHz, overlap: [],
      excluded: Boolean(options.excludeFromIntegration?.(ppm)),
    };
  });

  // 4) integral: the smallest signal that is not excluded is 1, 2 or 3 H; the choice with the smallest total rounding error wins (a tie goes to the smaller)
  // the width test looks at lines that stand alone (a line of a multiplet is widened by its neighbours); without any, at all lines
  const alone = groups.filter(g => g.length === 1).map(g => g[0].fwhm).filter((w): w is number => w !== null);
  const widths = (alone.length ? alone : lines.map(l => l.fwhm).filter((w): w is number => w !== null)).sort((a, b) => a - b);
  const median = widths.length ? widths[Math.floor(widths.length / 2)] : 0;
  const reliable = widths.length > 0 && median >= C.minMedianLineWidthPx && widths[widths.length - 1] / widths[0] <= C.maxLineWidthSpread;
  if (mhz && !reliable) notes.push('INTEGRAL_NOT_RELIABLE');
  if (mhz && reliable) {
    const usable = signals.filter(s => !s.excluded && s.area !== null && s.area > 0);
    if (usable.length) {
      const smallest = Math.min(...usable.map(s => s.area as number));
      let best: {k: number; error: number} | null = null;
      for (const k of [1, 2, 3]) {
        const unit = smallest / k;
        const error = usable.reduce((a, s) => { const r = (s.area as number) / unit; return a + Math.abs(r - Math.round(r)); }, 0);
        if (best === null || error < best.error - 1e-9) best = {k, error};
      }
      const unit = smallest / best!.k;
      const biggest = Math.max(...usable.map(s => (s.area as number) / unit));
      if (Math.round(biggest) > C.maxPlausibleH) notes.push('INTEGRAL_NOT_BELIEVABLE');
      else for (const s of usable) {
        const raw = (s.area as number) / unit;
        s.integrationRaw = Number(raw.toFixed(2));
        s.integration = Math.max(1, Math.round(raw));
      }
    }
  }
  if (mhz) for (const s of signals) if (!s.excluded) s.overlap = overlapSigns(s, narrowest);
  return {signals, lineCount: lines.length, detection, hzPerPx, notes};
}
