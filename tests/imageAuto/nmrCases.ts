import {analyzeNmrCurve, traceNmrPixels, type NmrAutoSignal} from '../../src/engines/imageAuto';
import {drawNmr, type SynthOptions, type SynthSignal} from './nmrSynth';

/**
 * The ¹H cases of stop 3 and how a case is judged. Everything is synthetic. Each case must meet the criteria ON ITS OWN (no totals):
 *  position  every true signal has an output signal within 0.02 ppm;
 *  integral  every true signal (not solvent / TMS) that gets an integer is within 0.5 H of the truth; clean cases must give one;
 *  multiplicity  s / d / t / q is accepted only when it is the truth; m or "not decided" always passes; no frequency → none at all;
 *  J         when given, within 1 Hz of the truth.
 */
export interface NmrCase {
  id: string;
  /** clean: integral must be given; degraded (low resolution, noise): may give up, but whatever is given is judged. */
  kind: 'clean' | 'degraded';
  draw: SynthOptions;
  /** Frequency told to the program (undefined = the user did not fill it in). */
  frequencyMHz?: number;
  /** In a clean case with enough pixels per Hz, these multiplets are expected to be named (the case would be weak otherwise). */
  expectNamed?: boolean;
}

const tms: SynthSignal = {ppm: 0, h: 1, type: 's', kind: 'tms'};
const solvent: SynthSignal = {ppm: 7.26, h: 1, type: 's', kind: 'solvent'};
/** A spread of the first-order multiplets, singlets, a dd, a many-line multiplet, solvent residual and TMS; neighbours are further than 18 Hz apart at the chosen frequency. */
const mix = (_mhz: number): SynthSignal[] => {
  const dd: SynthSignal = {ppm: 7.85, h: 2, type: 'dd', j: [9, 3]};
  return [tms,
    {ppm: 1.25, h: 3, type: 't', j: [7]}, {ppm: 2.15, h: 3, type: 's'}, {ppm: 3.65, h: 2, type: 'q', j: [7]}, {ppm: 4.90, h: 1, type: 'd', j: [7]},
    solvent, dd];
};
const base = {ppmLeft: 10, ppmRight: -0.5};

export const NMR_CASES: NmrCase[] = [
  {id: '90MHz 1400x700 clean', kind: 'clean', frequencyMHz: 90, expectNamed: true, draw: {...base, width: 1400, height: 700, mhz: 90, signals: mix(90)}},
  {id: '90MHz 1400x700 pen 1.6', kind: 'clean', frequencyMHz: 90, expectNamed: true, draw: {...base, width: 1400, height: 700, mhz: 90, signals: mix(90), penWidth: 1.6}},
  {id: '400MHz 2800x900 clean', kind: 'clean', frequencyMHz: 400, expectNamed: true, draw: {...base, width: 2800, height: 900, mhz: 400, signals: mix(400)}},
  {id: '400MHz 1200x600 (multiplets not resolved)', kind: 'degraded', frequencyMHz: 400, draw: {...base, width: 1200, height: 600, mhz: 400, signals: mix(400)}},
  // two groups whose nearest lines are 20–25 Hz apart (just outside the 18 Hz grouping limit) and whose broad lines (5 Hz) still touch: the valley between them is above the baseline
  {id: '400MHz 2800x900 two overlapping groups (5 Hz lines)', kind: 'clean', frequencyMHz: 400, draw: {...base, width: 2800, height: 900, mhz: 400, fwhmHz: 5, signals: [
    tms, {ppm: 2.15, h: 3, type: 's'}, {ppm: 3.40, h: 2, type: 'q', j: [7]}, {ppm: 3.52, h: 3, type: 't', j: [7]}, {ppm: 6.2, h: 1, type: 'd', j: [7]}, solvent]}},
  {id: '90MHz 1400x700 two overlapping groups (4 Hz lines)', kind: 'clean', frequencyMHz: 90, draw: {...base, width: 1400, height: 700, mhz: 90, fwhmHz: 4, signals: [
    tms, {ppm: 2.15, h: 3, type: 's'}, {ppm: 3.20, h: 2, type: 'q', j: [7]}, {ppm: 3.62, h: 3, type: 't', j: [7]}, {ppm: 5.9, h: 1, type: 'd', j: [7]}, solvent]}},
  {id: '90MHz 1400x700 many-line multiplets', kind: 'clean', frequencyMHz: 90, draw: {...base, width: 1400, height: 700, mhz: 90, signals: [
    tms, {ppm: 1.40, h: 6, type: 'm', j: [40]}, {ppm: 2.60, h: 2, type: 's'}, {ppm: 3.90, h: 1, type: 's'}, {ppm: 5.30, h: 4, type: 'm', j: [30]}, solvent]}},
  {id: '90MHz 360x220 low resolution', kind: 'degraded', frequencyMHz: 90, draw: {...base, width: 360, height: 220, mhz: 90, signals: mix(90), penWidth: 1}},
  {id: '400MHz 360x220 low resolution', kind: 'degraded', frequencyMHz: 400, draw: {...base, width: 360, height: 220, mhz: 400, signals: mix(400), penWidth: 1}},
  {id: '90MHz 1400x700 noise 25', kind: 'degraded', frequencyMHz: 90, draw: {...base, width: 1400, height: 700, mhz: 90, signals: mix(90), noise: 25}},
  {id: '400MHz 2800x900 noise 25', kind: 'degraded', frequencyMHz: 400, draw: {...base, width: 2800, height: 900, mhz: 400, signals: mix(400), noise: 25}},
  {id: '90MHz 360x220 noise 25', kind: 'degraded', frequencyMHz: 90, draw: {...base, width: 360, height: 220, mhz: 90, signals: mix(90), noise: 25, penWidth: 1}},
  {id: '90MHz 1400x700, frequency not given', kind: 'clean', draw: {...base, width: 1400, height: 700, mhz: 90, signals: mix(90)}},
  {id: '400MHz 2800x900, frequency not given', kind: 'clean', draw: {...base, width: 2800, height: 900, mhz: 400, signals: mix(400)}},
];

export interface SignalRow {
  truthPpm: number; truthH: number; truthType: string; kind?: string;
  outPpm: number | null; ppmError: number | null;
  integration: number | null; integralError: number | null; integralRaw: number | null;
  multiplicity: string | null; j: number | null; jError: number | null; jTruth: number | null;
  /** problems found by the judge for this row (empty = passes) */
  problems: string[];
}
export interface CaseResult {
  id: string; kind: string; frequencyMHz: number | null; lineCount: number; outputSignals: number; trueSignals: number; extraSignals: number;
  rows: SignalRow[]; notes: string[]; problems: string[];
}

export function runCase(c: NmrCase): CaseResult {
  const {image, truth} = drawNmr(c.draw);
  const trace = traceNmrPixels(image, truth.frame);
  const solventPpm = [7.26];
  const res = analyzeNmrCurve(trace.curve, {
    ppmAt: truth.ppmAt, frequencyMHz: c.frequencyMHz,
    excludeFromIntegration: ppm => Math.abs(ppm) <= 0.02 || solventPpm.some(s => Math.abs(ppm - s) <= 0.06),
  });
  const problems: string[] = [];
  const rows: SignalRow[] = c.draw.signals.map(t => {
    let out: NmrAutoSignal | null = null;
    for (const s of res.signals) if (!out || Math.abs(s.ppm - t.ppm) < Math.abs(out.ppm - t.ppm)) out = s;
    const row: SignalRow = {
      truthPpm: t.ppm, truthH: t.h, truthType: t.type, kind: t.kind, outPpm: out?.ppm ?? null, ppmError: out ? Math.abs(out.ppm - t.ppm) : null,
      integration: out?.integration ?? null, integralError: null, integralRaw: out?.integrationRaw ?? null, multiplicity: out?.multiplicity ?? null, j: out?.jHz ?? null,
      jError: null, jTruth: t.type === 'd' || t.type === 't' || t.type === 'q' ? (t.j?.[0] ?? null) : null, problems: [],
    };
    // without a frequency the program does not group lines, so the true centre of a multiplet is not an output signal: there each output signal must sit on a true line instead (checked below)
    if (c.frequencyMHz && (!out || row.ppmError! > 0.02)) row.problems.push(`position ${row.ppmError === null ? 'missing' : row.ppmError.toFixed(3)} ppm`);
    if (out && !t.kind) {
      if (out.integration !== null) {
        row.integralError = Math.abs(out.integration - t.h);
        if (row.integralError > 0.5) row.problems.push(`integral ${out.integration} vs ${t.h}`);
      } else if (c.kind === 'clean' && c.frequencyMHz) row.problems.push('integral not given in a clean case');
    }
    if (out && t.kind && out.integration !== null) row.problems.push('solvent/TMS was given an integral');
    if (out && out.multiplicity) {
      if (!c.frequencyMHz) row.problems.push('multiplicity without a frequency');
      else if (['s', 'd', 't', 'q'].includes(out.multiplicity) && out.multiplicity !== t.type) row.problems.push(`named ${out.multiplicity}, truth ${t.type}`);
    }
    if (out && out.jHz !== null && row.jTruth !== null) { row.jError = Math.abs(out.jHz - row.jTruth); if (row.jError > 1) row.problems.push(`J ${out.jHz} vs ${row.jTruth}`); }
    if (out && out.jHz !== null && row.jTruth === null) row.problems.push('J given for a signal that is not d/t/q');
    return row;
  });
  if (!c.frequencyMHz) {
    for (const s of res.signals) {
      const d = Math.min(...truth.lines.map(l => Math.abs(l.ppm - s.ppm)));
      if (d > 0.02) problems.push(`line at ${s.ppm.toFixed(3)} ppm is ${d.toFixed(3)} ppm from every true line`);
    }
    if (res.signals.length < c.draw.signals.length) problems.push('fewer signals than true signals');
  }
  const extra = res.signals.length - c.draw.signals.length;
  if (c.kind === 'clean' && c.frequencyMHz && extra !== 0) problems.push(`${res.signals.length} signals for ${c.draw.signals.length} true ones`);
  if (c.expectNamed) {
    for (const r of rows) if (['d', 't', 'q'].includes(r.truthType) && r.multiplicity !== r.truthType) problems.push(`expected ${r.truthType} at ${r.truthPpm} to be named, got ${r.multiplicity}`);
  }
  for (const r of rows) for (const p of r.problems) problems.push(`${r.truthPpm}: ${p}`);
  return {id: c.id, kind: c.kind, frequencyMHz: c.frequencyMHz ?? null, lineCount: res.lineCount, outputSignals: res.signals.length, trueSignals: c.draw.signals.length, extraSignals: extra, rows, notes: res.notes, problems};
}
