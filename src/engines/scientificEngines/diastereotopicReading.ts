/**
 * v1.4.5: the pieces of the diastereotopic CH2 reading that sit between the replacement test (diastereotopicCh2.ts) and the predictor / the scoring:
 *  - heavyGraphOfParsed: the predictor's own parsed SMILES graph as a HeavyGraph (same atom indices as ProtonEnvironment.atomIndices);
 *  - annotateDiastereotopic: marks the 1H environments whose atoms are all CH2 carbons that pass the replacement test (SpinCouplingAnalysis.isDiastereotopicCh2); positions and integrals are not touched;
 *  - dtObservedPairs: the observation side O1-O4 on an observed table (the scoring merges such a pair into one signal).
 */
import {V12_CONFIG} from '../constraints/v12Config';
import {simplestIntegerRatio} from '../composition/nmrComposition';
import {v1411Active} from '../constraints/v1411Gate';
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

/**
 * v1.4.11: two signals are taken for the two H of a CH2 only when both have an odd H count in the integral ratio, or both are doublets (AB pattern of an isolated CH2, also 2H + 2H of two equivalent ones). Two plain 2H multiplets are
 * two ordinary CH2 (caprolactam).
 */
export function splitPairLikely(ma: string | null | undefined, mb: string | null | undefined, ra: number, rb: number): boolean {
  const doublet = (m: string | null | undefined) => ['d', 'br d'].includes(String(m ?? '').trim().toLowerCase());
  return (ra % 2 === 1 && rb % 2 === 1) || (doublet(ma) && doublet(mb));
}
/** The labels a hydrogen of a split CH2 can carry; v1.4.11 adds the t of a 1H signal (propylene carbonate) and the longer compound labels. */
export const splitLabels = (): string[] => (v1411Active() ? [...V12_CONFIG.v145.multiplicities, ...V12_CONFIG.ch2Envelope.pairLabels] : V12_CONFIG.v145.multiplicities);
/** The simplest integer ratio of a table, null when a signal has no integral. */
const h1Ratio = (obs: ObservedLike[]): number[] | null => (obs.length > 0 && obs.every(o => (o.relativeIntegral ?? 0) > 0) ? simplestIntegerRatio(obs.map(o => o.relativeIntegral!)) : null);

export interface ObservedLike {position?: number; relativeIntegral?: number | null; multiplicity?: string | null}
/** O1-O4 on an observed table: pairs of indices (greedy by smallest |delta|, a signal once, at most pMax pairs). */
export function dtObservedPairs(obs: ObservedLike[]): [number, number][] {
  const D = V12_CONFIG.v145, ratio = v1411Active() ? h1Ratio(obs) : null, labels = splitLabels();
  const ok = (o: ObservedLike) => o.position !== undefined && o.position >= D.windowPpm[0] && o.position <= D.windowPpm[1] && o.relativeIntegral != null && o.relativeIntegral > 0 && o.multiplicity != null && labels.includes(o.multiplicity);
  const cand: [number, number, number][] = [];
  for (let i = 0; i < obs.length; i++) for (let j = i + 1; j < obs.length; j++) {
    const a = obs[i], b = obs[j];
    if (!ok(a) || !ok(b)) continue;
    if (ratio && !splitPairLikely(a.multiplicity, b.multiplicity, ratio[i], ratio[j])) continue;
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

/**
 * v1.4.11: the multiplets of the CH2 envelope (V12_CONFIG.ch2Envelope), as indices; [] when there is nothing to pool. Pooling is only offered when at least TWO members have an odd number of H in the integral ratio: the H of a CH2 that
 * is split over two signals leaves an odd count in both (one odd signal alone is a CH, or an even table reduced by a common factor: cyclohexanone 4:4:2 = 2:2:1).
 */
export function ch2EnvelopeMembers(obs: ObservedLike[], ratio: number[] | null): number[] {
  const E = V12_CONFIG.ch2Envelope;
  if (!ratio || ratio.length !== obs.length) return [];
  const idx = obs.map((_, i) => i).filter(i => { const o = obs[i]; return o.position !== undefined && o.position >= E.windowPpm[0] && o.position <= E.windowPpm[1] && (o.relativeIntegral ?? 0) > 0 && o.multiplicity != null && E.multiplicities.includes(o.multiplicity.trim().toLowerCase()); });
  return idx.length >= E.minSignals && idx.filter(i => ratio[i] % 2 === 1).length >= 2 ? idx : [];
}

/** v1.4.11: how many 1H signals of the table can be second hydrogens of a CH2 (0 = no pair and no envelope in the table). */
export function splitSignalSurplus(obs: ObservedLike[]): number {
  const env = ch2EnvelopeMembers(obs, h1Ratio(obs));
  return Math.max(dtObservedPairs(obs).length, env.length - 1);
}
/** The number of topological classes of diastereotopic CH2 in a parsed graph: each can appear as two signals. `colour` = the class label per atom. */
export function diastereotopicClassCount(graph: ParsedGraphLike, colour: string[]): number {
  const out = new Set<string>();
  let hg: HeavyGraph | null = null;
  graph.atoms.forEach((a, i) => { if (a.element === 'C' && a.totalHydrogens === 2 && !out.has(colour[i]) && isDiastereotopicCh2(hg ??= heavyGraphOfParsed(graph), i)) out.add(colour[i]); });
  return out.size;
}
