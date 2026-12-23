import {V12_CONFIG} from '../constraints/v12Config';
import type {ElementCounts} from './types';

/**
 * v1.4.8: fully substituted 1,3,5-triazines (melamine resins, alkoxymelamines, cyanurates, trialkyltriazines). The IR announces the ring (nitrogenEvidence.azine), the 1H table shows only the arms.
 * A blind enumeration of C15H30N6O6 or C9H15N3O3 does not finish, but the ring is known, so the molecules are BUILT: ring + three equal arms, or two equal arms and a small third one.
 * The arms are ordinary groups R put on the ring through C, O, NH, NR2, or as a cyclic amine. Nothing is decided here: every molecule whose H count agrees with the integrals goes through the same scoring as all other candidates.
 */
interface Group {smi: string; C: number; O: number; /** H of each kind of C–H, in one group */ ch: number[]; /** O–H */ oh?: number}
const R: Group[] = [
  {smi: 'C', C: 1, O: 0, ch: [3]}, {smi: 'CC', C: 2, O: 0, ch: [2, 3]}, {smi: 'CCC', C: 3, O: 0, ch: [2, 2, 3]}, {smi: 'C(C)C', C: 3, O: 0, ch: [1, 6]},
  {smi: 'CCCC', C: 4, O: 0, ch: [2, 2, 2, 3]}, {smi: 'CC(C)C', C: 4, O: 0, ch: [2, 1, 6]}, {smi: 'C(C)(C)C', C: 4, O: 0, ch: [9]}, {smi: 'CC=C', C: 3, O: 0, ch: [2, 1, 1, 1]},
  {smi: 'CO', C: 1, O: 1, ch: [2], oh: 1}, {smi: 'COC', C: 2, O: 1, ch: [2, 3]}, {smi: 'COCC', C: 3, O: 1, ch: [2, 2, 3]}, {smi: 'COCCCC', C: 5, O: 1, ch: [2, 2, 2, 2, 3]}, {smi: 'COCC(C)C', C: 5, O: 1, ch: [2, 2, 1, 6]},
  {smi: 'CCO', C: 2, O: 1, ch: [2, 2], oh: 1}, {smi: 'CCOC', C: 3, O: 1, ch: [2, 2, 3]}, {smi: 'CC1CO1', C: 3, O: 1, ch: [1, 1, 1, 1, 1]},
];
interface Arm {smi: string; C: number; N: number; O: number; ch: number[]; x: number}
const twice = (g: Group): number[] => g.ch.map(h => 2 * h);
const ARMS: Arm[] = [
  ...R.flatMap(g => [
    {smi: g.smi, C: g.C, N: 0, O: g.O, ch: g.ch, x: g.oh ?? 0},
    ...(g.smi.startsWith('CO') ? [] : [{smi: `O${g.smi}`, C: g.C, N: 0, O: g.O + 1, ch: g.ch, x: g.oh ?? 0}]),
    {smi: `N${g.smi}`, C: g.C, N: 1, O: g.O, ch: g.ch, x: 1 + (g.oh ?? 0)},
    ...(g.smi === 'C(C)(C)C' ? [] : [{smi: `N(${g.smi.replace(/1/g, '7')})${g.smi.replace(/1/g, '8')}`, C: 2 * g.C, N: 1, O: 2 * g.O, ch: twice(g), x: 2 * (g.oh ?? 0)}]),
  ]),
  {smi: 'N7CCOCC7', C: 4, N: 1, O: 1, ch: [4, 4], x: 0}, {smi: 'N7CCCC7', C: 4, N: 1, O: 0, ch: [4, 4], x: 0}, {smi: 'N7CCCCC7', C: 5, N: 1, O: 0, ch: [4, 4, 2], x: 0}, {smi: 'N7CC7', C: 2, N: 1, O: 0, ch: [4], x: 0},
];
const THIRD: Arm[] = [{smi: 'N', C: 0, N: 1, O: 0, ch: [], x: 2}, {smi: 'O', C: 0, N: 0, O: 1, ch: [], x: 1}, {smi: 'C', C: 1, N: 0, O: 0, ch: [3], x: 0}, {smi: 'OC', C: 1, N: 0, O: 1, ch: [3], x: 0}];

export interface AzineCandidate {smiles: string; counts: ElementCounts; k: number}

/** `ratio`: the simplest integer ratio of the C–H signals of the table; `exchangeable`: the table or the IR shows an O–H / N–H. */
export function azineCandidates(ratio: number[], exchangeable: boolean): AzineCandidate[] {
  if (!ratio.length || ratio.some(r => !(r > 0))) return [];
  const sum = ratio.reduce((a, b) => a + b, 0), out: AzineCandidate[] = [];
  const add = (arms: [Arm, Arm, Arm]) => {
    // equal arms give one set of signals
    const kinds = new Map<Arm, number>();
    for (const a of arms) kinds.set(a, (kinds.get(a) ?? 0) + 1);
    const ch = [...kinds].flatMap(([a, n]) => a.ch.map(h => n * h)), total = ch.reduce((a, b) => a + b, 0), x = arms.reduce((t, a) => t + a.x, 0);
    if (!total || total % sum !== 0 || (x > 0 && !exchangeable)) return;
    const k = total / sum;
    if (!splits(ch, ratio.map(r => r * k))) return;
    const n = (e: 'C' | 'N' | 'O') => arms.reduce((t, a) => t + a[e], 0), O = n('O');
    out.push({smiles: `c1(${arms[0].smi})nc(${arms[1].smi})nc(${arms[2].smi})n1`, k, counts: {C: 3 + n('C'), H: total + x, N: 3 + n('N'), ...(O ? {O} : {})}});
  };
  for (const a of ARMS) { add([a, a, a]); for (const t of THIRD) if (t !== a && t.smi !== a.smi) add([a, a, t]); }
  return out.slice(0, V12_CONFIG.azine.maxCandidates);
}

/** True when the hydrogen groups can be shared out so that every signal gets exactly its H (several groups may overlap in one signal). */
export function splits(groups: number[], signals: number[]): boolean {
  const g = [...groups].sort((a, b) => b - a), left = [...signals];
  const go = (i: number): boolean => {
    if (i === g.length) return left.every(v => v === 0);
    const tried = new Set<number>();
    for (let s = 0; s < left.length; s++) {
      if (left[s] < g[i] || tried.has(left[s])) continue;
      tried.add(left[s]); left[s] -= g[i];
      if (go(i + 1)) return true;
      left[s] += g[i];
    }
    return false;
  };
  return go(0);
}
