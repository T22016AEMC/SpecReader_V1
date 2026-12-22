/**
 * v1.4.5: the pieces of the diastereotopic CH2 reading that sit between the replacement test (diastereotopicCh2.ts) and the predictor / the scoring:
 *  - heavyGraphOfParsed: the predictor's own parsed SMILES graph as a HeavyGraph (same atom indices as ProtonEnvironment.atomIndices);
 *  - annotateDiastereotopic: marks the 1H environments whose atoms are all CH2 carbons that pass the replacement test (SpinCouplingAnalysis.isDiastereotopicCh2); positions and integrals are not touched;
 *  - dtObservedPairs: the observation side O1-O4 on an observed table (the scoring merges such a pair into one signal).
 */
import {V12_CONFIG} from '../constraints/v12Config';
import {isDiastereotopicCh2, type HeavyGraph} from './diastereotopicCh2';

interface ParsedGraphLike {
  atoms: {element: string; isAromatic: boolean; formalCharge: number; totalHydrogens: number; neighbors: {toAtom: number; order: number; isAromatic: boolean}[]}[];
  bonds: {from: number; to: number; order: number; isAromatic: boolean}[];
}

export function heavyGraphOfParsed(g: ParsedGraphLike): HeavyGraph {
  return {
    n: g.atoms.length, el: g.atoms.map(a => a.element), h: g.atoms.map(a => a.totalHydrogens), charge: g.atoms.map(a => a.formalCharge ?? 0), aromatic: g.atoms.map(a => a.isAromatic),
    bonds: g.bonds.map(b => ({a: b.from, b: b.to, order: b.order, aromatic: b.isAromatic})),
  };
}

/** Sets spinCouplingAnalysis.isDiastereotopicCh2 = true on every environment all of whose atoms are diastereotopic CH2 carbons (never sets false). Returns the number of environments marked. */
export function annotateDiastereotopic(environments: {atomIndices?: number[]; isExchangeable?: boolean; spinCouplingAnalysis?: {isDiastereotopicCh2?: boolean}}[], graph: ParsedGraphLike): number {
  let marked = 0, hg: HeavyGraph | null = null;
  for (const env of environments) {
    const idx = env.atomIndices;
    if (!idx?.length || env.isExchangeable || !env.spinCouplingAnalysis) continue;
    if (!idx.every(i => graph.atoms[i]?.element === 'C' && graph.atoms[i].totalHydrogens === 2)) continue;
    hg ??= heavyGraphOfParsed(graph);
    if (idx.every(i => isDiastereotopicCh2(hg!, i))) { env.spinCouplingAnalysis.isDiastereotopicCh2 = true; marked++; }
  }
  return marked;
}

export interface ObservedLike {position?: number; relativeIntegral?: number | null; multiplicity?: string | null}
/** O1-O4 on an observed table: pairs of indices (greedy by smallest |delta|, a signal once, at most pMax pairs). */
export function dtObservedPairs(obs: ObservedLike[]): [number, number][] {
  const D = V12_CONFIG.v145;
  const ok = (o: ObservedLike) => o.position !== undefined && o.position >= D.windowPpm[0] && o.position <= D.windowPpm[1] && o.relativeIntegral != null && o.relativeIntegral > 0 && o.multiplicity != null && D.multiplicities.includes(o.multiplicity);
  const cand: [number, number, number][] = [];
  for (let i = 0; i < obs.length; i++) for (let j = i + 1; j < obs.length; j++) {
    const a = obs[i], b = obs[j];
    if (!ok(a) || !ok(b)) continue;
    const d = Math.abs(a.position! - b.position!);
    if (d <= D.deltaMaxPpm && Math.abs(a.relativeIntegral! - b.relativeIntegral!) <= D.integralTolerance * Math.max(a.relativeIntegral!, b.relativeIntegral!)) cand.push([d, i, j]);
  }
  const used = new Set<number>(), out: [number, number][] = [];
  for (const [, i, j] of cand.sort((x, y) => x[0] - y[0])) {
    if (used.has(i) || used.has(j)) continue;
    if (out.length >= D.pMax) break;
    out.push([i, j]); used.add(i); used.add(j);
  }
  return out;
}
