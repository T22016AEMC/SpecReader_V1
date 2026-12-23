import type {AnalysisInput,ModeAResult} from '../analysisSession';
import type {ExperimentalSpectrumData} from '../../types/spectrum';
import {V12_CONFIG} from '../constraints/v12Config';
import {v147Active} from '../constraints/v147Gate';
import {simplestIntegerRatio} from '../composition/nmrComposition';

/**
 * v1.4.7: one wrong number in the 1H table (an integral read one H too small or too large, an OH written as a doublet) used to end in no structure, or in a few absurd ones.
 * When the user typed a formula or a weight, the table can be checked against it, so the analysis tries the table again with ONE integral changed by one unit, and says so.
 * The user's own table is never changed; the result carries the text of what was assumed.
 */
export interface InputRepair {text: string; tried: number}
export interface RepairVariant {spectra: AnalysisInput['spectra']; text: string}
type Peak = NonNullable<ExperimentalSpectrumData['peaks']>[number];

const CFG = () => V12_CONFIG.inputRepair;
const integralOf = (p: Peak): number => p.integration ?? p.integral ?? 0;
const bestScore = (r: ModeAResult): number => r.rankedCandidates.reduce((m, c) => Math.max(m, c.scoreBreakdown.totalScore), 0);
const within = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

export function needsRepair(input: AnalysisInput, r: ModeAResult): boolean {
  if (!v147Active() || r.generationStatus?.code === 'CANCELLED') return false;
  if (!r.bundle.userSuppliedFormula && !r.bundle.userMolecularWeight) return false;
  if (!input.spectra['1H_NMR']?.peaks?.length) return false;
  return bestScore(r) < CFG().belowScore;
}
/** True when the repaired analysis is clearly better than the one with the table as typed. */
export const acceptRepair = (before: ModeAResult, after: ModeAResult): boolean => bestScore(after) >= CFG().belowScore && bestScore(after) - bestScore(before) >= CFG().minGain;

const withPeaks = (input: AnalysisInput, peaks: Peak[]): AnalysisInput['spectra'] => ({...input.spectra, '1H_NMR': {...input.spectra['1H_NMR']!, peaks}});

/** The tables to try, most likely first. Every table differs from the typed one in at most one integral and one OH label. */
export function repairVariants(input: AnalysisInput): RepairVariant[] {
  const peaks = input.spectra['1H_NMR']!.peaks!;
  const used = peaks.map((p, i) => ({p, i})).filter(({p}) => integralOf(p) > 0);
  const ratio = simplestIntegerRatio(used.map(u => integralOf(u.p)));
  if (!ratio || used.length > CFG().maxSignals) return [];
  const unit = integralOf(used[0].p) / ratio[0];
  const broadOH = (input.spectra.IR?.peaks ?? []).some(p => within(p.x, CFG().irBroadOH) && (p.isBroad === true));
  const listed = peaks.some(p => p.isBroad === true || String(p.multiplicity ?? '').startsWith('br'));
  // A 1H signal that could be the OH the IR shows: one H, in the OH window, and no other signal is labelled broad.
  const oh = broadOH && !listed ? used.findIndex((u, n) => ratio[n] === 1 && within(u.p.x, CFG().ohWindow)) : -1;
  const out: RepairVariant[] = [];
  for (const relabel of oh >= 0 ? [true, false] : [false]) {
    const base = relabel ? peaks.map((p, i) => (i === used[oh].i ? {...p, multiplicity: 'br s', isBroad: true} : p)) : peaks;
    const ohText = relabel ? `δ ${used[oh].p.x} 當作 OH（IR 有寬 O–H 帶）` : '';
    if (relabel) out.push({spectra: withPeaks(input, base as Peak[]), text: ohText});
    for (const step of [1, -1]) used.forEach((u, n) => {
      const value = ratio[n] + step;
      if (value < 1 || (relabel && n === oh)) return;
      const next = base.map((p, i) => (i === u.i ? {...p, integration: value * unit} : p));
      out.push({spectra: withPeaks(input, next as Peak[]), text: [`δ ${u.p.x} 的積分由 ${ratio[n]}H 改為 ${value}H`, ohText].filter(Boolean).join('，')});
    });
  }
  return out;
}
export const repairText = (what: string): string => `照你輸入的 ¹H 表找不到合理的結構。以下結果是假設「${what}」之後找到的，請回頭確認這個峰。`;
