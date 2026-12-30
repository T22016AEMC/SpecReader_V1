import {quickC13Distance} from './c13QuickMatch';
import {v1500Active} from '../constraints/v1500Gate';
import {StructureParserAdapter} from '../chemistryEngine';
import {oddityOf} from '../scientificEngines/oddityPrior';
import {V12_CONFIG} from '../constraints/v12Config';
import {v147Active} from '../constraints/v147Gate';
import {v1410Active} from '../constraints/v1410Gate';
import {v1411Active} from '../constraints/v1411Gate';
import {matchesSMARTS} from '../scientificEngines/rdkitAdapter';
import {plausibilityViolations, type PlausibilityEvidence} from '../scientificEngines/structurePlausibility';
import {ENUMERATION_CONFIG as CFG} from './enumerationConfig';
import {observedVariants, quickH1Distance} from '../scientificEngines/h1QuickMatch';
import type {ObservedLike} from '../scientificEngines/diastereotopicReading';
import {diastereotopicClassCount} from '../scientificEngines/diastereotopicReading';
import type {EnumerationDiagnostics} from './types';

/**
 * Topological equivalence classes of a molecule by colour refinement (1-dimensional Weisfeiler–Leman) on the heavy-atom graph.
 * Atom colour starts from (element, charge, hydrogens, aromatic flag); each round appends the sorted (bond order, neighbour colour)
 * multiset. Atoms that are equivalent under a graph symmetry always end in the same class, so the class count is a lower bound of
 * the number of symmetry-distinct environments and never larger than it. (RDKit's tie-free canonical atom ranking is not exposed
 * by the RDKit.js build used here; no dependency was added.)
 *  - hClasses: classes among atoms that carry at least one hydrogen  (topological 1H environments, not stereo-resolved);
 *  - cClasses: classes among carbon atoms (topological 13C environments).
 */
/** v1.4.11: the distance between the H classes of a graph and the observed signals when up to `surplus` signals can be the second H of a diastereotopic CH2; negative = still too few classes. */
export const h1ClassGap = (t: {hClasses: number; dtClasses: number}, observed: number, surplus: number): number => {
  const short = observed - t.hClasses;
  return short <= 0 ? -short : short <= Math.min(surplus, t.dtClasses) ? 0 : -1;
};
export function topologyClasses(smiles: string, split = false): {hClasses: number; cClasses: number; dtClasses: number} | null {
  const parsed = StructureParserAdapter.parseSmilesGraph(smiles);
  if (!parsed.valid || !parsed.graph) return null;
  const atoms = parsed.graph.atoms as {element: string; isAromatic: boolean; totalHydrogens: number; formalCharge: number; neighbors: {toAtom: number; order: number; isAromatic: boolean}[]}[];
  let colour = atoms.map(a => `${a.element}|${a.formalCharge}|${a.totalHydrogens}|${a.isAromatic ? 1 : 0}`);
  let classes = new Set(colour).size;
  for (let round = 0; round < atoms.length; round++) {
    const next = atoms.map((a, i) => `${colour[i]}(${a.neighbors.map(n => `${n.isAromatic ? 'a' : n.order}:${colour[n.toAtom]}`).sort().join(',')})`);
    // Re-index so strings do not grow without bound.
    const index = new Map<string, number>();
    [...new Set(next)].sort().forEach((c, k) => index.set(c, k));
    const compact = next.map(c => `#${index.get(c)}`);
    const count = new Set(compact).size;
    colour = compact;
    if (count === classes) break;
    classes = count;
  }
  const h = new Set<string>(), c = new Set<string>();
  atoms.forEach((a, i) => { if (a.totalHydrogens > 0) h.add(colour[i]); if (a.element === 'C') c.add(colour[i]); });
  return {hClasses: h.size, cClasses: c.size, dtClasses: split ? diastereotopicClassCount(parsed.graph as never, colour) : 0};
}

/** Element counts of a SMILES (H included) as a key. */
function heavyFormula(smiles: string): string {
  const g = StructureParserAdapter.parseSmilesGraph(smiles).graph, n: Record<string, number> = {};
  for (const a of (g?.atoms ?? []) as {element: string; totalHydrogens: number}[]) { n[a.element] = (n[a.element] ?? 0) + 1; n.H = (n.H ?? 0) + a.totalHydrogens; }
  return Object.keys(n).sort().map(e => e + n[e]).join('');
}

/**
 * Cheap pre-ranking when more candidates were enumerated than may be scored. Candidates whose topological 1H environments are fewer
 * than the observed 1H signals (or whose carbon classes are fewer than the observed 13C signals) cannot reproduce the observed
 * signal count; candidates with a linkage the plausibility gate rejects (when evidence is given) are also ranked after the others;
 * nothing is deleted. This is a SCREENING HEURISTIC, NOT A SCORE (rules and weights: ENUMERATION_CONFIG.prefilter). Inside the passing part, candidates whose number of environments is closest to the number of observed signals come
 * first (more environments than observed signals means unobserved or overlapped signals); ties keep the incoming order.
 */
export function capScored(smiles: string[], observed: {h1: number | null | undefined; /** v1.4.11, see h1ClassGap */ h1Split?: number; /** v1.4.11, for the quick 1H comparison */ h1Signals?: (ObservedLike & {broad?: boolean})[]; solvent?: string; c13: number | null | undefined; /** v1.5.0, for the quick 13C comparison (ppm) */ c13Signals?: number[]}, maxScored: number, plausibility?: PlausibilityEvidence, irPositions: readonly number[] = [], azine = false): {scored: string[]; deferred: string[]; prefilter: NonNullable<EnumerationDiagnostics['deferred']['prefilter']> | null} {
  if (smiles.length <= maxScored) return {scored: smiles, deferred: [], prefilter: null};
  const P = CFG.prefilter;
  const h1 = observed.h1 && observed.h1 > 0 ? observed.h1 : null, c13 = observed.c13 && observed.c13 > 0 ? observed.c13 : null;
  const split = observed.h1Split ?? 0;
  // v1.5.0: with a 13C table the measured shifts choose the candidates (c13QuickMatch.ts)
  const lines = v1500Active() && observed.c13Signals?.length ? observed.c13Signals : null, far = new Map<string, number>();
  const c13Far = (s: string) => { if (!lines) return 0; let d = far.get(s); if (d === undefined) far.set(s, d = quickC13Distance(s, lines)); return d; };
  const passing: {s: string; gap: number; i: number}[] = [], failing: string[] = [];
  // v1.4.11: with thousands of candidates the checks below took longer than the search. The hydrogen classes alone (0.2 ms) choose the ones that are looked at; the rest keeps its place behind them.
  let looked: string[] = smiles, unseen: string[] = [];
  if (v1411Active() && smiles.length > P.maxExamined && h1 !== null) {
    const heavySize = (s: string) => (s.match(/Cl|Br|Si|[BCNOPSFIbcnops]/g) ?? []).length;
    const rank = smiles.map((s, i) => { const t = topologyClasses(s, split > 0), g = t ? h1ClassGap(t, h1, split) : 0; return {s, i, g: g < 0 ? 1000 : g, small: !lines && heavySize(s) <= CFG.analysis.smallFormulaMaxHeavy}; });
    if (lines) { for (const x of rank) if (x.g < 1000) c13Far(x.s); rank.sort((a, b) => Number(a.g >= 1000) - Number(b.g >= 1000) || (a.g >= 1000 ? 0 : c13Far(a.s) - c13Far(b.s)) || a.g - b.g || a.i - b.i); }
    else rank.sort((a, b) => Number(b.small) - Number(a.small) || a.g - b.g || a.i - b.i);
    looked = rank.slice(0, P.maxExamined).map(x => x.s); unseen = rank.slice(P.maxExamined).map(x => x.s);
  }
  looked.forEach((s, i) => {
    const t = h1 === null && c13 === null ? null : topologyClasses(s, split > 0);
    // v1.4.10: CON(CH3)2 gives two N–CH3 signals (slow C–N rotation), the graph counts one class
    if (t && v1410Active() && matchesSMARTS(s, '[NX3]([CH3])([CH3])[CX3]=[OX1]')) t.hClasses++;
    const countsOk = !t || ((h1 === null || !P.requireH1Classes || h1ClassGap(t, h1, split) >= 0) && (c13 === null || !P.requireC13Classes || t.cClasses >= c13));
    // Linkages the plausibility gate would reject anyway are ranked last (they stay in the list; the gate records them if scored).
    const ok = countsOk && (!P.plausibleFirst || !plausibility || plausibilityViolations(s, plausibility).length === 0);
    // v1.4.7: ordinary molecules first, rare linkages after them.
    const odd = ok && v147Active() ? V12_CONFIG.oddity.prefilterWeight * oddityOf(s, irPositions, azine).penalty : 0;
    if (ok) passing.push({s, gap: odd + (t ? (h1 === null ? 0 : P.closenessWeightH1 * h1ClassGap(t, h1, split)) + (c13 === null ? 0 : P.closenessWeightC13 * (t.cClasses - c13)) : 0), i}); else failing.push(s);
  });
  passing.sort((a, b) => a.gap - b.gap || a.i - b.i);
  if (v1411Active()) {
    const byFormula = new Map<string, typeof passing>();
    for (const p of passing) { const f = heavyFormula(p.s); byFormula.set(f, [...(byFormula.get(f) ?? []), p]); }
    const heavy = (s: string) => (s.match(/Cl|Br|Si|[BCNOPSFIbcnops]/g) ?? []).length, K = CFG.analysis;
    const small = new Set<(typeof passing)[number]>();
    for (const l of [...byFormula.values()].filter(x => x.length <= K.smallFormulaKeep && heavy(x[0].s) <= K.smallFormulaMaxHeavy).sort((a, b) => heavy(a[0].s) - heavy(b[0].s))) if (small.size + l.length <= K.smallFormulaTotal) l.forEach(p => small.add(p));
    if (small.size) passing.splice(0, passing.length, ...passing.filter(p => small.has(p)), ...passing.filter(p => !small.has(p)));
  }
  if (lines) passing.sort((a, b) => c13Far(a.s) - c13Far(b.s) || a.gap - b.gap || a.i - b.i);
  // v1.4.11: the closest ones by the quick 1H comparison take most of the places; the rest is filled in the order above.
  const quick = v1411Active() && observed.h1Signals ? observedVariants(observed.h1Signals) : null;
  if (quick) {
    const Q = CFG.prefilter.quickH1, dist = passing.slice(0, Q.maxCompared).map((p, i) => ({p, i, d: quickH1Distance(p.s, quick, observed.solvent ?? 'CDCl3') + Q.c13Weight * c13Far(p.s) + Q.oddityWeight * oddityOf(p.s, irPositions, azine).penalty}));
    const chosen = dist.sort((a, b) => a.d - b.d || a.i - b.i).slice(0, Math.floor(Q.share * maxScored)).map(x => x.p), set = new Set(chosen);
    passing.splice(0, passing.length, ...chosen, ...passing.filter(p => !set.has(p)));
  }
  const ordered = [...passing.map(x => x.s), ...failing, ...unseen];
  return {scored: ordered.slice(0, maxScored), deferred: ordered.slice(maxScored), prefilter: {h1Required: h1, c13Required: c13, passing: passing.length, failing: failing.length}};
}

/** Samples of the deferred list kept in the diagnostics. */
export const deferredSamples = (deferred: string[]): string[] => deferred.slice(0, CFG.adapter.maxDeferredListed);
