import {activeRingTemplates, v147Active} from './v147Gate';
import {v146Active} from './v146Gate';
import {v1410Active} from './v1410Gate';
import {v1411Active} from './v1411Gate';
import {ch2EnvelopeMembers, splitLabels, splitPairLikely} from '../scientificEngines/diastereotopicReading';
import {COMPOSITION_CONFIG} from '../composition/compositionConfig';
import {simplestIntegerRatio} from '../composition/nmrComposition';
import {classifySignal, NO_IR, type H1Signal, type IrAldehydeContext} from './shiftClasses';
import {v131ReadingLineActive, v140AlkeneActive, v140CoverageActive, v145DiastereotopicActive} from '../composition/planningGate';
import {V12_CONFIG, type Hybrid, type RingTemplateDef, type ShiftClassId} from './v12Config';

export type {H1Signal, IrAldehydeContext} from './shiftClasses';
export type {ShiftClassId, Hybrid} from './v12Config';

/** One observed 1H signal read as a group of atoms with the same number of hydrogens (docs/P1C_DESIGN.md §3 W1). */
export interface InventoryGroup {
  groupId: string;
  observationId: string;
  /** The first of the classes that give this reading (several classes can give the same atoms). */
  shiftClass: ShiftClassId;
  shiftClasses: ShiftClassId[];
  hTotal: number;
  /** Atoms of the group; for ARO_CH the aromatic CH atoms, which live in the ring templates. */
  atomCount: number;
  hPerAtom: number;
  element: 'C' | 'O' | 'N' | 'S';
  hybrid: Hybrid;
  exchangeable: boolean;
  aromatic: boolean;
  /** The atoms must be alkene CH (exactly one non-aromatic C=C): a vinyl reading that no sp3 class shares. */
  alkene: boolean;
  /** v1.2.3 (stop 3): the atoms are an unconstrained CH whose only non-alkene reading is an ester / acetal O–CH with an unknown IR gate: the reading waits for round 2 (counts as "vinyl" for the rounds). Absent = false. */
  deferred?: boolean;
  /** Singlet rule: the carbon neighbours of these atoms carry no hydrogen. */
  singletNoHNeighbors: boolean;
  /** The atoms of this signal must be topologically equivalent (D2: not for m / unresolved / broad signals). */
  equivalent: boolean;
  /** v1.4.5: this group is the merge of two 1H signals (the two hydrogens of each CH2 sit in different signals): every atom must be a CH2 that passes the diastereotopic replacement test (leaf stage 'diastereotopic'). */
  dtPair?: string[];
}
/** One ring (or fused ring system) with `ch` aromatic CH positions and every substitution pattern of those positions (up to the template symmetry). */
export interface RingInstancePlan {
  templateId: string;
  ch: number;
  /** Substituted (open, H = 0) positions per pattern, ascending template atom indices. */
  substituentPositionPatterns: number[][];
  substituents: number;
}
export interface AromaticRingPlan {
  rings: RingInstancePlan[];
  aromaticCh: number;
  /** Rings counted against maxAromaticRings (a fused pair counts 2). */
  ringCount: number;
}
export interface AppliedConstraint {id: string; detail: string; observationIds: string[]}
export interface InventoryAlternative {
  id: string;
  k: number;
  /** v1.4.7: how many of the extra exchangeable H sit on a ring N (pyrrole type). */
  ringExtra?: number;
  /** v1.4.7: the two extra exchangeable H are one unlisted NH2. */
  extraPerAtom?: 2;
  extraExchangeable: number;
  extraElement: 'O' | 'N' | 'S' | null;
  groups: InventoryGroup[];
  rings: AromaticRingPlan;
  /** Heavy atoms of the formula that are in no group and no ring: H = 0. */
  zeroHAtoms: Record<string, number>;
  /** Some group is a constrained vinyl reading (these readings are run after the others). */
  hasVinyl: boolean;
  applied: AppliedConstraint[];
  notes: string[];
}
export type InventoryIncompleteReason = 'INVENTORY_ALTERNATIVES_TRUNCATED' | 'AROMATIC_TEMPLATE_LIMITED';
export interface InventorySignalSummary {
  observationId: string;
  shiftPpm: number;
  relativeIntegral: number | null;
  /** Integer of the simplest ratio. */
  ratio: number | null;
  multiplicity: string | null;
  broad: boolean;
  classes: ShiftClassId[];
  /** v1.3.1 (C, display only): every class this signal can be read as, including the deferred ones (second round: ester / acetal O–CH, alkene readings) that `classes` leaves out. Present only while the reading-line flag is on. */
  readableClasses?: ShiftClassId[];
  singletRuleApplied: boolean;
  equivalenceRequired: boolean;
  /** v1.2.1 (B3): a vinyl H count of this signal exists only because of the extended window (IR conjugated C=O). */
  vinylRelaxed?: boolean;
}
/** One way to read the integrals: integer ratio × k (+ unobserved exchangeable H) = the formula's hydrogens. */
export interface InventoryCombination {k: number; extraExchangeable: number; ratio: number[]; ratioSum: number}
/** Why a reading was voided: the first three say the reading cannot hold the formula (element counts, hydrogens), the last that no shift class explains a signal. */
export type VoidKind = 'ELEMENT_SHORTAGE' | 'HYDROGEN_MISMATCH' | 'EXCHANGEABLE_ATOM_SHORTAGE' | 'NO_SHIFT_CLASS';
export const FORMULA_INCOMPATIBLE_VOIDS: readonly VoidKind[] = ['ELEMENT_SHORTAGE', 'HYDROGEN_MISMATCH', 'EXCHANGEABLE_ATOM_SHORTAGE'];
export interface AtomInventoryResult {
  status: 'BUILT' | 'NOT_AVAILABLE';
  reason: string | null;
  alternatives: InventoryAlternative[];
  truncated: boolean;
  incompleteReasons: InventoryIncompleteReason[];
  /** (k, extra exchangeable H) combinations that satisfy H − e = k·S. */
  kCombinations: InventoryCombination[];
  signals: InventorySignalSummary[];
  ratioSum: number | null;
  /** Readings that could not be used, with how often (formula element shortage, no shift class, …). */
  voided: {kind: VoidKind; reason: string; count: number}[];
  /** Aromatic CH counts the template library cannot explain (AROMATIC_TEMPLATE_LIMITED). */
  aromaticLimited: {k: number; extraExchangeable: number; aromaticCh: number; reason: string}[];
  /** The 1H coverage is not confirmed complete: scoring halves the penalty for predicted environments that were not observed (stage 3). */
  coverageComplete: boolean;
}
export interface AtomInventoryInput {
  signals: H1Signal[];
  formula: Record<string, number>;
  solvent: string;
  coverageComplete: boolean;
  ir?: IrAldehydeContext;
  /** N-specific evidence exists (opens N_CH, pyridine and N as exchangeable-atom element). */
  nitrogenAllowed?: boolean;
  /** v1.2.1 (B3): the =CH2 / =CH shift windows apply (the no-formula path only; a user formula keeps the v1.2.0 range). */
  vinylWindows?: boolean;
  /** v1.2.3 (stop 3): the ester / acetal O–CH classes (V12_CONFIG.esterMethine) apply. */
  esterMethine?: boolean;
  /** The planning feasibility check: deferred ester / acetal readings are left out (see ClassifyContext.esterPlainOnly). */
  esterPlainOnly?: boolean;
}

// ------------------------------------------------------------------------------------------------ ring patterns
/** The CH position sets of a template with `ch` aromatic CH, one per symmetry class, as substituent (open) position lists. */
export function substitutionPatterns(t: RingTemplateDef, ch: number): number[][] {
  const per = t.peripheral;
  if (ch < 0 || ch > per.length) return [];
  const seen = new Set<string>();
  const out: number[][] = [];
  const chosen: number[] = [];
  const canonical = (set: number[]): string => {
    let best: string | null = null;
    for (const perm of t.symmetries) {
      const key = set.map(i => perm[i]).sort((a, b) => a - b).join(',');
      if (best === null || key < best) best = key;
    }
    return best!;
  };
  const rec = (start: number): void => {
    if (chosen.length === ch) {
      const key = canonical(chosen);
      if (!seen.has(key)) {
        seen.add(key);
        // The listed pattern is the substituted positions of the canonical image.
        const chSet = new Set(key === '' ? [] : key.split(',').map(Number));
        out.push(per.filter(p => !chSet.has(p)));
      }
      return;
    }
    for (let i = start; i < per.length; i++) { chosen.push(per[i]); rec(i + 1); chosen.pop(); }
  };
  rec(0);
  return out.sort((a, b) => a.join(',') < b.join(',') ? -1 : a.join(',') > b.join(',') ? 1 : 0);
}

interface RingInstance {tIndex: number; ch: number}
const templateCost = (t: RingTemplateDef): Record<string, number> => { const c: Record<string, number> = {}; for (const e of t.elements) c[e] = (c[e] ?? 0) + 1; return c; };

/**
 * All ring combinations (multisets of rings) whose CH counts sum to A and that use at most `maxRings` rings. Ignores the formula.
 * A ring whose every peripheral position is CH has no attachment site: the caller keeps such a combination only when the ring is all there is.
 */
function ringCombinations(A: number, templates: RingTemplateDef[], maxRings: number): RingInstance[][] {
  const out: RingInstance[][] = [];
  const items: RingInstance[] = [];
  templates.forEach((t, tIndex) => { for (let ch = 1; ch <= t.peripheral.length; ch++) items.push({tIndex, ch}); });
  const cur: RingInstance[] = [];
  const rec = (from: number, left: number, ringsLeft: number): void => {
    if (left === 0) { out.push(cur.slice()); return; }
    for (let i = from; i < items.length; i++) {
      const it = items[i], t = templates[it.tIndex];
      if (it.ch > left || t.rings > ringsLeft) continue;
      cur.push(it); rec(i, left - it.ch, ringsLeft - t.rings); cur.pop();
    }
  };
  rec(0, A, maxRings);
  return out;
}

/**
 * Every integer ratio the integrals admit (not only the simplest): value / unit must be within the integral tolerance of an integer ≥ 1.
 * The simplest ratio alone can hide the right reading (integrals 1 and 9 also read as 1 : 8 with a larger unit), so each admissible ratio
 * whose sum fits a (k, e) is kept; the coarser one (larger unit) comes first.
 */
export function admissibleRatios(values: number[]): number[][] {
  if (!values.length || values.some(v => !(v > 0))) return [];
  const tol = COMPOSITION_CONFIG.h1IntegralTolerance, maxM = COMPOSITION_CONFIG.h1MaxRatioMultiplier;
  const units = new Set<number>();
  for (const v of values) for (let m = 1; m <= maxM; m++) units.add(v / m);
  const out: number[][] = [];
  const seen = new Set<string>();
  for (const u of [...units].sort((a, b) => b - a)) {
    const ratio = values.map(v => v / u);
    if (!ratio.every(r => Math.round(r) >= 1 && Math.abs(r - Math.round(r)) <= tol)) continue;
    const rounded = ratio.map(Math.round);
    const key = rounded.join(',');
    if (!seen.has(key)) { seen.add(key); out.push(rounded); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the inventory
interface Option {
  classIds: ShiftClassId[];
  element: 'C' | 'O' | 'N' | 'S';
  hPerAtom: number;
  atomCount: number;
  aromatic: boolean;
  hybrid: Hybrid;
  exchangeable: boolean;
  alkene: boolean;
  deferred?: boolean;
  /** v1.2.3: some match was an ordinary (not alkene, not deferred) class / some match was a deferred ester / acetal class. */
  plainClass?: boolean;
  deferredClass?: boolean;
  /** v1.4.5: the option of a merged diastereotopic signal. */
  dtPair?: string[];
  rank: number;
}

/** v1.4.6 (A5): an aromatic multiplet that is not one of the simple patterns of an equivalent set (td, dd, ddd ...) is usually several overlapping positions, so its H are not required to be equivalent. */
const isAromaticOverlap = (s: H1Signal): boolean => v146Active() && s.multiplicity !== null && s.shiftPpm >= 6.3 && s.shiftPpm <= V12_CONFIG.aromaticPeriMaxPpm && !['s', 'd', 't', "AA'BB'"].includes(s.multiplicity);
const isRelaxed = (s: H1Signal): boolean =>
  isAromaticOverlap(s) ||
  (V12_CONFIG.equivalenceRelaxedWhenBroad && s.broad) ||
  (s.multiplicity === null ? V12_CONFIG.equivalenceRelaxedWhenMultiplicityUnknown : V12_CONFIG.equivalenceRelaxedMultiplicities.includes(s.multiplicity));

/**
 * v1.4.0 (useV140H1 and v140.alkene): besides the reading of every signal on its own, two signals that can be the two hydrogens of one terminal =CH2 (see V12_CONFIG.geminalVinylPair) are read as ONE =CH2 carbon:
 * the inventory is built once more with the pair merged into a single signal (integral sum, mean shift) and its alternatives are appended (ids prefixed "gp:", note GEMINAL_VINYL_PAIR). Flag off = the function below.
 */
export function buildAtomInventory(input: AtomInventoryInput): AtomInventoryResult {
  const withVinyl = buildWithVinylPairs(input);
  const pairs = v145DiastereotopicActive() ? addDiastereotopicReadings(input, withVinyl.result, withVinyl.used) : withVinyl.result;
  const all = v1411Active() ? addEnvelopeReadings(input, pairs) : pairs;
  return v1410Active() ? addMixedReadings(input, all) : all;
}

/** v1.4.11 (V12_CONFIG.ch2Envelope): the multiplets of a saturated ring read together as CH2 carbons (and up to maxMethine CH); ids "env:…", placed before the others. */
function addEnvelopeReadings(input: AtomInventoryInput, base: AtomInventoryResult): AtomInventoryResult {
  const E = V12_CONFIG.ch2Envelope, sig = input.signals.filter(s => !s.optional);
  if (sig.length < 2 || sig.some(s => !(s.relativeIntegral !== null && s.relativeIntegral > 0))) return base;
  const ratio = simplestIntegerRatio(sig.map(s => s.relativeIntegral!));
  const idx = ch2EnvelopeMembers(sig.map(s => ({position: s.broad || s.exchangeable ? undefined : s.shiftPpm, relativeIntegral: s.relativeIntegral, multiplicity: s.multiplicity})), ratio);
  if (!ratio || !idx.length) return base;
  const members = idx.map(i => sig[i]), total = idx.reduce((t, i) => t + ratio[i], 0), sum = members.reduce((t, s) => t + s.relativeIntegral!, 0), unit = sum / total;
  const centre = Number((members.reduce((t, s) => t + s.shiftPpm * s.relativeIntegral!, 0) / sum).toFixed(3)), first = members[0], second = members[1];
  const ctx = classifyContextOf(input);
  const classes = [...new Set(members.flatMap(s => classifySignal({...s, shiftPpm: s.shiftPpm}, ctx).matches.filter(m => !m.def.exchangeable && m.def.hybrid === 'SP3' && (m.hPerAtom ?? m.def.hPerAtom).includes(2)).map(m => m.def.id)))];
  const extra: InventoryAlternative[] = [];
  for (let ch = total % 2; ch <= E.maxMethine; ch += 2) {
    const ch2 = (total - ch) / 2;
    if (ch2 < 2 || ch2 + ch > E.maxCarbons) continue;
    const signals = input.signals.filter(s => s === first || (ch > 0 && s === second) || !members.includes(s)).map(s =>
      s === first ? {...s, shiftPpm: centre, relativeIntegral: unit * ch2 * 2, multiplicity: 'm', dt: {observationIds: members.map(m => m.observationId), classes}}
      : ch > 0 && s === second ? {...s, shiftPpm: centre, relativeIntegral: unit * ch, multiplicity: 'm'} : s);
    const alt = buildWithVinylPairs({...input, signals}).result;   // a =CH2 pair elsewhere in the table (cyclohexyl methacrylate) stays possible
    if (alt.status !== 'BUILT') continue;
    for (const a of alt.alternatives) {
      if (ch > 0 && a.groups.some(g => g.observationId === second.observationId && g.hPerAtom !== 1)) continue;
      extra.push({...a, id: `env:${ch}:${a.id}`, notes: [...a.notes, `CH2_ENVELOPE：${members.map(m => m.observationId).join('、')} 合併讀成 ${ch2} 個 CH2${ch ? `＋${ch} 個 CH` : ''}（飽和環的氫互相重疊，只用總氫數）`]});
    }
  }
  if (!extra.length) return base;
  return {...base, status: 'BUILT', reason: null, alternatives: [...extra.slice(0, E.extraAlternativesMax), ...base.alternatives]};   // first: two odd multiplets in the envelope are the usual picture of a ring, and these readings are quick to search
}

/**
 * v1.4.10 (V12_CONFIG.mixedSignals): one aliphatic multiplet that holds two kinds of H (the OCH2 and the CH–O of ethyl lactate lie together at 4.25, 3H). Every signal was read as n atoms of ONE kind, so such a molecule could not be built even with its formula typed.
 * The signal is split into two parts (whole units of the integral ratio) at the same shift and the inventory is built again; the readings are appended after all others (ids "mx:…", note MIXED_SIGNAL).
 */
function addMixedReadings(input: AtomInventoryInput, base: AtomInventoryResult): AtomInventoryResult {
  const M = V12_CONFIG.mixedSignals, sig = input.signals.filter(s => !s.optional);
  const heavy = Object.entries(input.formula).reduce((t, [el, n]) => t + (el === 'H' ? 0 : n), 0);
  if (heavy > M.maxHeavy || !sig.length || sig.some(s => !(s.relativeIntegral !== null && s.relativeIntegral > 0))) return base;
  const ratio = simplestIntegerRatio(sig.map(s => s.relativeIntegral!));
  if (!ratio) return base;
  const mixed = sig.map((s, i) => ({s, r: ratio[i]})).filter(({s, r}) => r >= 3 && r <= M.maxUnits && !s.broad && !s.exchangeable && !s.dt && s.multiplicity !== null && M.multiplicities.includes(s.multiplicity) && s.shiftPpm >= M.windowPpm[0] && s.shiftPpm <= M.windowPpm[1]).slice(0, M.maxSignals);
  const extra: InventoryAlternative[] = [];
  for (const {s, r} of mixed) for (let small = 1; small <= r / 2 && extra.length < M.extraAlternativesMax; small++) {
    const unit = s.relativeIntegral! / r;
    const signals = input.signals.flatMap(x => (x === s ? [{...x, relativeIntegral: unit * (r - small)}, {...x, relativeIntegral: unit * small}] : [x]));
    const alt = buildAtomInventoryCore({...input, signals});
    if (alt.status !== 'BUILT') continue;
    // two parts with the same H per atom are the old reading of the signal as one group
    for (const a of alt.alternatives) {
      const parts = a.groups.filter(g => g.observationId === s.observationId);
      if (parts.length === 2 && parts[0].hPerAtom === parts[1].hPerAtom) continue;
      extra.push({...a, id: `mx:${s.observationId}:${small}:${a.id}`, notes: [...a.notes, `MIXED_SIGNAL：${s.observationId} 讀成兩種氫重疊（${parts.map(g => `${g.atomCount} 個 CH${g.hPerAtom > 1 ? g.hPerAtom : ''}`).join('＋')}）`]});
    }
  }
  if (!extra.length) return base;
  const kept = extra.slice(0, M.extraAlternativesMax);
  return {...base, status: 'BUILT', reason: null, alternatives: [...base.alternatives, ...kept]};
}

/** The v1.4.0 reading of the paragraph above; `used` = the observation ids merged into a =CH2 pair (the v1.4.5 pairing leaves them alone). */
function buildWithVinylPairs(input: AtomInventoryInput): {result: AtomInventoryResult; used: Set<string>} {
  const base = buildAtomInventoryCore(input);
  if (!v140AlkeneActive()) return {result: base, used: new Set()};
  const G = V12_CONFIG.geminalVinylPair, sig = input.signals.filter(s => !s.optional);
  const eligible = (s: H1Signal) => !s.broad && !s.exchangeable && s.relativeIntegral !== null && s.relativeIntegral > 0 && s.shiftPpm >= G.windowPpm[0] && s.shiftPpm <= G.windowPpm[1] && s.multiplicity !== null && (G.multiplicities.includes(s.multiplicity) || (v146Active() && G.v146Multiplicities.includes(s.multiplicity)));
  const pairs: [H1Signal, H1Signal][] = [], used = new Set<string>();
  const cand: [number, H1Signal, H1Signal][] = [];
  for (let i = 0; i < sig.length; i++) for (let j = i + 1; j < sig.length; j++) {
    const a = sig[i], b = sig[j];
    if (eligible(a) && eligible(b) && Math.abs(a.shiftPpm - b.shiftPpm) <= G.maxDeltaPpm && Math.abs(a.relativeIntegral! - b.relativeIntegral!) <= 0.15 * Math.max(a.relativeIntegral!, b.relativeIntegral!)) cand.push([Math.abs(a.shiftPpm - b.shiftPpm), a, b]);
  }
  for (const [, a, b] of cand.sort((x, y) => x[0] - y[0])) if (!used.has(a.observationId) && !used.has(b.observationId)) { pairs.push([a, b]); used.add(a.observationId); used.add(b.observationId); }
  if (!pairs.length) return {result: base, used: new Set()};
  const drop = new Set(pairs.map(([, b]) => b.observationId));
  const merged: H1Signal[] = input.signals.filter(s => !drop.has(s.observationId)).map(s => {
    const p = pairs.find(([a]) => a.observationId === s.observationId);
    return p ? {...s, shiftPpm: Number(((p[0].shiftPpm + p[1].shiftPpm) / 2).toFixed(3)), relativeIntegral: p[0].relativeIntegral! + p[1].relativeIntegral!, multiplicity: 'm'} : s;
  });
  const alt = buildAtomInventoryCore({...input, signals: merged});
  if (alt.status !== 'BUILT' || !alt.alternatives.length) return {result: base, used: new Set()};
  const note = `GEMINAL_VINYL_PAIR：${pairs.map(([a, b]) => `${a.observationId}＋${b.observationId}`).join('、')} 讀成同一個 =CH2 碳（兩個 1H）`;
  const extra = alt.alternatives.map(x => ({...x, id: `gp:${x.id}`, notes: [...x.notes, note]}));
  return {used, result: {...base, status: 'BUILT', reason: null, alternatives: [...base.alternatives, ...extra], kCombinations: base.kCombinations.length ? base.kCombinations : alt.kCombinations, ratioSum: base.ratioSum ?? alt.ratioSum, signals: base.signals.length ? base.signals : alt.signals, truncated: base.truncated || alt.truncated, incompleteReasons: [...new Set([...base.incompleteReasons, ...alt.incompleteReasons])], voided: base.voided}};
}

/**
 * v1.4.5 (V12_CONFIG.v145.diastereotopic): two 1H signals that can be the two hydrogens of CH2 carbons with diastereotopic H are also read as ONE signal (docs/V145_DIASTEREOTOPIC_DESIGN.md, observation side O1-O4).
 * Pairs: greedy by smallest |delta shift|, a signal is used once, not a signal of a =CH2 pair; at most v145.pMax pairs are used. Variants: every non-empty subset of the chosen pairs (all pairs first).
 * For each variant the inventory is built again with the pairs merged (integral sum, mean shift, multiplicity m, only CH2 readings in the shared sp3 classes) and its alternatives are appended after everything else
 * (ids "dt:<pairs>:<id>", note DIASTEREOTOPIC_PAIR), at most v145.extraAlternativesMax of them. The reading without the merge is never removed. The structure side (every merged CH2 passes the replacement test) is a leaf check.
 */
function addDiastereotopicReadings(input: AtomInventoryInput, base: AtomInventoryResult, vinylUsed: Set<string>): AtomInventoryResult {
  const D = V12_CONFIG.v145, sig = input.signals.filter(s => !s.optional);
  if (sig.length < 2 || sig.some(s => !(s.relativeIntegral !== null && s.relativeIntegral > 0))) return base;
  const ctx = classifyContextOf(input);
  const sp3Classes = (s: H1Signal): string[] => classifySignal(s, ctx).matches.filter(m => !m.def.exchangeable && m.def.hybrid === 'SP3' && (m.hPerAtom ?? m.def.hPerAtom).includes(2)).map(m => m.def.id);
  const eligible = (s: H1Signal) => !s.broad && !s.exchangeable && !vinylUsed.has(s.observationId) && s.shiftPpm >= D.windowPpm[0] && s.shiftPpm <= D.windowPpm[1] && s.multiplicity !== null && splitLabels().includes(s.multiplicity);
  const classes = new Map<string, string[]>();
  for (const s of sig) if (eligible(s)) { const c = sp3Classes(s); if (c.length) classes.set(s.observationId, c); }
  const oddRatio = v1411Active() ? simplestIntegerRatio(sig.map(s => s.relativeIntegral!)) : null;   // v1.4.11, see splitPairLikely
  const cand: {d: number; a: H1Signal; b: H1Signal; shared: string[]}[] = [];
  for (let i = 0; i < sig.length; i++) for (let j = i + 1; j < sig.length; j++) {
    const a = sig[i], b = sig[j], ca = classes.get(a.observationId), cb = classes.get(b.observationId);
    if (!ca || !cb) continue;
    if (oddRatio && !splitPairLikely(a.multiplicity, b.multiplicity, oddRatio[i], oddRatio[j])) continue;
    const shared = ca.filter(c => cb.includes(c));
    const d = Math.abs(a.shiftPpm - b.shiftPpm);
    if (shared.length && d <= D.deltaMaxPpm && Math.abs(a.relativeIntegral! - b.relativeIntegral!) <= D.integralTolerance * Math.max(a.relativeIntegral!, b.relativeIntegral!)) cand.push({d, a, b, shared});
  }
  if (!cand.length) return base;
  const used = new Set<string>(), chosen: typeof cand = [];
  let capped = false;
  for (const c of cand.sort((x, y) => x.d - y.d)) {
    if (used.has(c.a.observationId) || used.has(c.b.observationId)) continue;
    if (chosen.length >= D.pMax) { capped = true; continue; }
    chosen.push(c); used.add(c.a.observationId); used.add(c.b.observationId);
  }
  const subsets: typeof cand[] = [];
  for (let mask = (1 << chosen.length) - 1; mask >= 1; mask--) subsets.push(chosen.filter((_, i) => mask & (1 << i)));
  subsets.sort((x, y) => y.length - x.length);
  const extra: InventoryAlternative[] = [];
  let sigs = base.signals, kc = base.kCombinations, ratioSum = base.ratioSum, truncated = base.truncated;
  const reasons = new Set(base.incompleteReasons);
  for (const sub of subsets) {
    const drop = new Set(sub.map(p => p.b.observationId));
    const merged: H1Signal[] = input.signals.filter(s => !drop.has(s.observationId)).map(s => {
      const p = sub.find(x => x.a.observationId === s.observationId);
      return p ? {...s, shiftPpm: Number(((p.a.shiftPpm + p.b.shiftPpm) / 2).toFixed(3)), relativeIntegral: p.a.relativeIntegral! + p.b.relativeIntegral!, multiplicity: 'm', dt: {observationIds: [p.a.observationId, p.b.observationId], classes: p.shared}} : s;
    });
    const alt = buildAtomInventoryCore({...input, signals: merged});
    if (alt.status !== 'BUILT' || !alt.alternatives.length) continue;
    const label = sub.map(p => `${p.a.observationId}+${p.b.observationId}`).join(',');
    const note = `DIASTEREOTOPIC_PAIR：${sub.map(p => `${p.a.observationId}＋${p.b.observationId}`).join('、')} 讀成同一組 CH2（兩個 H 分在兩個訊號；每個 CH2 要通過非對映異位的替換測試）`;
    const capNote = capped ? [`DIASTEREOTOPIC_PAIR_CAPPED：配對超過 ${D.pMax} 對，只使用 Δδ 最小的 ${D.pMax} 對`] : [];
    for (const x of alt.alternatives) extra.push({...x, id: `dt:${label}:${x.id}`, notes: [...x.notes, note, ...capNote]});
    if (!sigs.length) sigs = alt.signals;
    if (!kc.length) kc = alt.kCombinations;
    ratioSum = ratioSum ?? alt.ratioSum;
    truncated = truncated || alt.truncated;
    for (const r of alt.incompleteReasons) reasons.add(r);
  }
  if (!extra.length) return base;
  const kept = extra.slice(0, D.extraAlternativesMax);
  if (kept.length < extra.length) { truncated = true; reasons.add('INVENTORY_ALTERNATIVES_TRUNCATED'); }
  return {...base, status: 'BUILT', reason: null, alternatives: [...base.alternatives, ...kept], kCombinations: kc, ratioSum, signals: sigs, truncated, incompleteReasons: [...reasons], voided: base.voided};
}

/** The classification context of an inventory input (shared by the core and the v1.4.5 pairing). */
function classifyContextOf(input: AtomInventoryInput): Parameters<typeof classifySignal>[1] {
  const formulaElements = new Set(Object.entries(input.formula).filter(([, n]) => n > 0).map(([e]) => e));
  const ir = input.ir ?? NO_IR;
  return {solvent: input.solvent, carbonCount: input.formula.C ?? 0, formulaElements, nitrogenAllowed: Boolean(input.nitrogenAllowed), ir, vinylWindows: input.vinylWindows, ...(input.esterMethine ? {esterMethine: true, oxygenCount: input.formula.O ?? 0, ...(input.esterPlainOnly ? {esterPlainOnly: true} : {})} : {})};
}

function buildAtomInventoryCore(input: AtomInventoryInput): AtomInventoryResult {
  const cfg = V12_CONFIG;
  const base: AtomInventoryResult = {status: 'NOT_AVAILABLE', reason: null, alternatives: [], truncated: false, incompleteReasons: [], kCombinations: [], signals: [], ratioSum: null, voided: [], aromaticLimited: [], coverageComplete: input.coverageComplete};
  const signals = input.signals.filter(s => !s.optional);
  if (!signals.length) return {...base, reason: '沒有可用的 1H 訊號（自動判定的溶劑峰不計）'};
  const missing = signals.filter(s => !(s.relativeIntegral !== null && s.relativeIntegral > 0));
  if (missing.length) return {...base, reason: `${missing.length} 個 1H 訊號沒有積分，無法建立原子清單（沿用 v1.1.7 彈性原子路徑）`};
  const simplest = simplestIntegerRatio(signals.map(s => s.relativeIntegral!));
  if (!simplest) return {...base, reason: '1H 積分無法化為整數比，無法建立原子清單（沿用 v1.1.7 彈性原子路徑）'};
  const H = input.formula.H ?? 0;
  const formulaElements = new Set(Object.entries(input.formula).filter(([, n]) => n > 0).map(([e]) => e));
  const nitrogenAllowed = Boolean(input.nitrogenAllowed);
  const ir = input.ir ?? NO_IR;
  // (ratio, k, e) readings with H − e = k·S; readings that give the same hydrogens per signal and the same e are one reading.
  const kCombinations: InventoryCombination[] = [];
  const seenReading = new Set<string>();
  for (const ratio of cfg.inventoryRatioReadings === 'SIMPLEST' ? [simplest] : admissibleRatios(signals.map(s => s.relativeIntegral!))) {
    const S = ratio.reduce((a, b) => a + b, 0);
    for (let e = 0; e <= cfg.maxExtraExchangeable; e++) for (let k = 1; k <= (v147Active() ? cfg.maxKKnownFormula : cfg.maxK); k++) {
      if (H - e !== k * S) continue;
      const key = `${e}|${ratio.map(r => r * k).join(',')}`;
      if (seenReading.has(key)) continue;
      seenReading.add(key);
      kCombinations.push({k, extraExchangeable: e, ratio, ratioSum: S});
    }
  }
  kCombinations.sort((a, b) => a.extraExchangeable - b.extraExchangeable || a.k - b.k);
  const ratio = simplest, S = simplest.reduce((a, b) => a + b, 0);

  const voided = new Map<string, {kind: VoidKind; reason: string; count: number}>();
  const bump = (kind: VoidKind, reason: string) => { const key = `${kind}|${reason}`; const old = voided.get(key); if (old) old.count++; else voided.set(key, {kind, reason, count: 1}); };
  const result: AtomInventoryResult = {...base, status: 'BUILT', kCombinations, ratioSum: S, signals: []};
  const classNotes: string[] = [];
  const classified = signals.map(s => { const c = classifySignal(s, classifyContextOf(input)); classNotes.push(...c.notes); return c; });
  const singletClean = signals.map((s, i) => s.multiplicity === 's' && !s.broad && signals.every((o, j) => j === i || Math.abs(o.shiftPpm - s.shiftPpm) > cfg.singletOverlapPpm));
  signals.forEach((s, i) => result.signals.push({
    observationId: s.observationId, shiftPpm: s.shiftPpm, relativeIntegral: s.relativeIntegral, ratio: ratio[i], multiplicity: s.multiplicity, broad: s.broad,
    classes: [...new Set(classified[i].matches.filter(m => !m.deferred).map(m => m.classId))], singletRuleApplied: singletClean[i], equivalenceRequired: !isRelaxed(s),
    ...(v131ReadingLineActive() ? {readableClasses: [...new Set(classified[i].matches.map(m => m.classId))]} : {}),
    ...(classified[i].matches.some(m => m.relaxed) ? {vinylRelaxed: true} : {}),
  }));
  if (!kCombinations.length) {
    result.reason = `分子式 H=${H} 與積分的整數比總和 S=${S} 不相容：沒有 k∈1…${cfg.maxK}、額外可交換 H∈0…${cfg.maxExtraExchangeable} 使 H − e = k·S`;
    bump('HYDROGEN_MISMATCH', result.reason);
    result.voided = [...voided.values()];
    return result;
  }

  const templates = activeRingTemplates().filter(t => (!t.requiresN || (nitrogenAllowed && (input.formula.N ?? 0) >= 1)) && (!t.v147 || Object.entries(templateCost(t)).every(([el, n]) => n <= (input.formula[el] ?? 0))));
  const heavyTotal = Object.entries(input.formula).reduce((s, [e, n]) => s + (e === 'H' ? 0 : n), 0);
  const ringCache = new Map<number, RingInstance[][]>();
  const classOrder = (id: ShiftClassId) => { const i = cfg.shiftClasses.findIndex(c => c.id === id); return i < 0 ? cfg.shiftClasses.length + cfg.esterMethine.classes.findIndex(c => c.id === id) : i; };
  const hPref = (m: number) => { const i = cfg.hPerAtomPreference.indexOf(m); return i < 0 ? cfg.hPerAtomPreference.length : i; };

  const exchangeElements = (): ('O' | 'N' | 'S')[] => {
    const out: ('O' | 'N' | 'S')[] = [];
    if ((input.formula.O ?? 0) > 0) out.push('O');
    if ((input.formula.N ?? 0) > 0 && (nitrogenAllowed || !out.length)) out.push('N');
    if (v140CoverageActive() && !out.length && (input.formula.S ?? 0) > 0) out.push('S');   // v1.4.0 stop 10: thiol S-H only when there is no O and no N
    return out;
  };

  for (const {k, extraExchangeable: e, ratio: rr} of kCombinations) {
    const runVoid = (kind: VoidKind, reason: string) => bump(kind, `k=${k}, 額外可交換 H=${e}：${reason}`);
    // Options per signal for this k: n_i = k·r_i hydrogens.
    const optionsPer: Option[][] = [];
    let dead = false;
    for (let i = 0; i < signals.length && !dead; i++) {
      const n = k * rr[i];
      const merged = new Map<string, Option>();
      const dt = signals[i].dt;
      for (const m of classified[i].matches) {
        const def = m.def;
        // v1.4.5: a merged diastereotopic signal is only a CH2 reading: carbon, two H per atom, one of the sp3 classes both signals share.
        if (dt && (def.exchangeable || def.hybrid !== 'SP3' || !dt.classes.includes(def.id))) continue;
        if (def.id === 'ARO_CH' || def.id === 'ARO_CH_NALPHA') {
          const key = 'C|1|ar';
          const o = merged.get(key);
          if (o) o.classIds.push(def.id); else merged.set(key, {classIds: [def.id], element: 'C', hPerAtom: 1, atomCount: n, aromatic: true, hybrid: 'AR', exchangeable: false, alkene: false, rank: 0});
          continue;
        }
        const elements: ('C' | 'O' | 'N' | 'S')[] = def.exchangeable ? exchangeElements() : ['C'];
        for (const element of elements) for (const h of m.hPerAtom ?? (v147Active() && def.exchangeable && element === 'N' ? [1, 2] : def.hPerAtom)) {   // v1.4.7: an NH2 is one N with two H
          if (n % h !== 0) continue;
          if (dt && h !== 2) continue;
          const key = `${element}|${h}|${def.exchangeable ? 'x' : 'c'}`;
          const o = merged.get(key);
          const flagPlain = def.id !== 'VINYL_CH' && !m.deferred, flagDeferred = Boolean(m.deferred);
          if (o) { if (!o.classIds.includes(def.id)) o.classIds.push(def.id); if (flagPlain) o.plainClass = true; if (flagDeferred) o.deferredClass = true; }
          else merged.set(key, {classIds: [def.id], element, hPerAtom: h, atomCount: n / h, aromatic: false, hybrid: def.hybrid, exchangeable: def.exchangeable, alkene: false, rank: 0, ...(flagPlain ? {plainClass: true} : {}), ...(flagDeferred ? {deferredClass: true} : {}), ...(dt ? {dtPair: dt.observationIds} : {})});
        }
      }
      // A broad (or user-marked exchangeable) signal is read as OH/NH first; otherwise the class order of the table decides.
      const exchFirst = signals[i].broad || Boolean(signals[i].exchangeable);
      const order = (id: ShiftClassId) => (id === 'EXCHANGEABLE' && exchFirst ? -1 : classOrder(id));
      // A vinyl reading is only constrained when no other class gives the same atoms (an unconstrained reading contains every alkene one).
      for (const o of merged.values()) {
        // v1.2.3: a deferred ester / acetal class does not make the alkene reading unconstrained-and-first; the option is unconstrained (it contains every alkene reading) but runs in round 2.
        o.alkene = cfg.vinylRequiresAlkene && !o.aromatic && !o.exchangeable && o.classIds.every(c => c === 'VINYL_CH');
        if (o.deferredClass && !o.plainClass && !o.aromatic && !o.exchangeable) o.deferred = true;
      }
      const list = [...merged.values()].sort((a, b) => {
        const ca = Math.min(...a.classIds.map(order)), cb = Math.min(...b.classIds.map(order));
        return ca - cb || hPref(a.hPerAtom) - hPref(b.hPerAtom) || (a.element < b.element ? -1 : a.element > b.element ? 1 : 0);
      });
      list.forEach((o, idx) => { o.rank = idx; });
      if (!list.length) { runVoid('NO_SHIFT_CLASS', `訊號 ${signals[i].observationId}（${signals[i].shiftPpm} ppm，${n}H）沒有任何位移類別／每原子 H 數可以解釋`); dead = true; break; }
      optionsPer.push(list);
    }
    if (dead) continue;

    const alternatives: InventoryAlternative[] = [];
    let examined = 0, cut = false;
    const maxLevel = optionsPer.reduce((s, l) => s + l.length - 1, 0);
    const chosen: Option[] = [];
    // v1.4.7: the H on the ring N of a plan (pyrrole, indole, imidazole ...): taken from a signal read as N-H, else from the extra exchangeable H. null = the reading has no such H. `freed` = the atoms that no longer need a place outside the ring.
    const ringHydrogens = (plan: RingInstance[], combo: Option[], extra: number, extraElement: 'O' | 'N' | 'S' | null): {count: number; group: number | null; freed: Record<string, number>} | null => {
      const count = plan.reduce((s, it) => s + (templates[it.tIndex].ringH?.length ?? 0), 0);
      if (!count) return {count: 0, group: null, freed: {}};
      const group = combo.findIndex(o => o.exchangeable && o.element === 'N' && o.hPerAtom === 1 && o.atomCount >= count);
      if (group >= 0) return {count, group, freed: {N: count}};
      return extra >= count && extraElement ? {count, group: null, freed: {[extraElement]: count}} : null;
    };
    const makeAlternatives = (combo: Option[], ePer: 1 | 2 = 1): InventoryAlternative[] => {
      examined++;
      const need: Record<string, number> = {};
      const add = (el: string, n: number) => { need[el] = (need[el] ?? 0) + n; };
      let A = 0;
      combo.forEach(o => { if (o.aromatic) A += o.atomCount; else add(o.element, o.atomCount); });
      let extraElement: 'O' | 'N' | 'S' | null = null;
      if (e > 0) {
        const els = exchangeElements();
        const usable = ePer === 2 ? (els.includes('N') && (input.formula.N ?? 0) - (need.N ?? 0) >= 1 ? 'N' : undefined) : els.find(el => (input.formula[el] ?? 0) - (need[el] ?? 0) >= e);
        if (!usable) { runVoid('EXCHANGEABLE_ATOM_SHORTAGE', `額外 ${e} 個可交換 H 沒有足夠的 O／N 原子可放`); return []; }
        extraElement = usable; add(usable, e / ePer);
      }
      for (const [el, n] of Object.entries(need)) if (n > (input.formula[el] ?? 0)) { runVoid('ELEMENT_SHORTAGE', `原子清單需要 ${n} 個 ${el}，分子式只有 ${input.formula[el] ?? 0} 個`); return []; }
      // Ring combinations for the aromatic CH.
      let plans: RingInstance[][] = [[]];
      let limited = false;
      // v1.4.7: a fully substituted triazine has no H on the ring, so no signal announces it; it is offered whenever the free atoms can hold it (melamine resins, triazine cross-linkers).
      if (A === 0 && v147Active()) {
        const tri = templates.findIndex(t => t.id === 'triazine');
        if (tri >= 0 && (['C', 'N'] as const).every(el => (input.formula[el] ?? 0) - (need[el] ?? 0) >= 3)) plans = [[{tIndex: tri, ch: 0}], []];
      }
      if (A > 0) {
        if (!ringCache.has(A)) ringCache.set(A, ringCombinations(A, templates, cfg.maxAromaticRings));
        const all = ringCache.get(A)!;
        // The library explains A only by combinations in which every ring has an attachment site (or the single ring is all there is).
        const isFull = (it: RingInstance) => it.ch === templates[it.tIndex].peripheral.length && !templates[it.tIndex].alwaysOpen?.length;
        if (!all.some(p => p.length === 1 || !p.some(isFull))) {
          limited = true;
          plans = [];
        } else {
          plans = all.filter(p => {
            const cost: Record<string, number> = {};
            for (const it of p) for (const [el, n] of Object.entries(templateCost(templates[it.tIndex]))) cost[el] = (cost[el] ?? 0) + n;
            const rh = ringHydrogens(p, combo, ePer === 1 ? e : 0, extraElement);
            if (rh === null) return false;
            if (!Object.entries(cost).every(([el, n]) => n + (need[el] ?? 0) - (rh.freed[el] ?? 0) <= (input.formula[el] ?? 0))) return false;
            // A ring with no substituent position cannot be joined to anything: only valid when it is the whole molecule.
            if (p.some(isFull)) return p.length === 1 && Object.values(cost).reduce((a, b) => a + b, 0) === heavyTotal;
            return true;
          });
        }
      }
      if (limited) {
        result.aromaticLimited.push({k, extraExchangeable: e, aromaticCh: A, reason: `芳香 CH ${A} 個無法由模板庫解釋（${templates.map(t => t.id).join('、')}；最多 ${cfg.maxAromaticRings} 環）`});
        return [];
      }
      if (!plans.length) { runVoid('ELEMENT_SHORTAGE', `芳香 CH ${A} 個的環模板組合都超出分子式的原子數`); return []; }
      const out: InventoryAlternative[] = [];
      plans.sort((a, b) => {
        const ra = a.reduce((s, it) => s + templates[it.tIndex].rings, 0), rb = b.reduce((s, it) => s + templates[it.tIndex].rings, 0);
        if (ra !== rb) return ra - rb;
        const ka = a.map(it => `${String(it.tIndex).padStart(2, '0')}${String(99 - it.ch).padStart(2, '0')}`).join('|');
        const kb = b.map(it => `${String(it.tIndex).padStart(2, '0')}${String(99 - it.ch).padStart(2, '0')}`).join('|');
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
      for (const plan of plans) {
        const ringNeed: Record<string, number> = {};
        for (const it of plan) for (const [el, n] of Object.entries(templateCost(templates[it.tIndex]))) ringNeed[el] = (ringNeed[el] ?? 0) + n;
        const rh = ringHydrogens(plan, combo, ePer === 1 ? e : 0, extraElement)!;
        const zero: Record<string, number> = {};
        for (const [el, n] of Object.entries(input.formula)) {
          if (el === 'H') continue;
          const left = n - (need[el] ?? 0) + (rh.freed[el] ?? 0) - (ringNeed[el] ?? 0);
          if (left > 0) zero[el] = left;
        }
        // Rings need an attachment site unless they are all there is: checked by the enumerator (CLOSED/connectivity), not here.
        const groups: InventoryGroup[] = combo.map((o, i) => ({
          groupId: `g${i + 1}`, observationId: signals[i].observationId, shiftClass: o.classIds[0], shiftClasses: [...o.classIds], hTotal: k * rr[i], atomCount: o.atomCount, hPerAtom: o.hPerAtom,
          element: o.element, hybrid: o.hybrid, exchangeable: o.exchangeable, aromatic: o.aromatic, alkene: o.alkene, ...(o.deferred ? {deferred: true} : {}),
          singletNoHNeighbors: singletClean[i] && !o.exchangeable && !o.aromatic, equivalent: !isRelaxed(signals[i]), ...(o.dtPair ? {dtPair: o.dtPair} : {}),
        }));
        const rings: AromaticRingPlan = {
          rings: plan.map(it => { const t = templates[it.tIndex]; const patterns = substitutionPatterns(t, it.ch); return {templateId: t.id, ch: it.ch, substituentPositionPatterns: patterns, substituents: t.peripheral.length - it.ch}; }),
          aromaticCh: A, ringCount: plan.reduce((s, it) => s + templates[it.tIndex].rings, 0),
        };
        const applied: AppliedConstraint[] = [];
        for (const g of groups) {
          if (g.singletNoHNeighbors) applied.push({id: 'SINGLET_NO_H_NEIGHBORS', detail: `${g.groupId}：單峰、不寬、與其他訊號相距 > ${cfg.singletOverlapPpm} ppm → 相鄰碳 H=0`, observationIds: [g.observationId]});
          if (g.equivalent && g.atomCount > 1) applied.push({id: 'EQUIVALENT_ATOMS', detail: `${g.groupId}：${g.atomCount} 個原子必須拓樸等價`, observationIds: [g.observationId]});
        }
        const hSum = groups.reduce((s, g) => s + g.hTotal, 0) + e;
        if (rh.count) {
          // The N-H of the ring is part of the ring fragment: its atoms leave the group (or the extra H) they were read from.
          if (rh.group !== null) { groups[rh.group].atomCount -= rh.count; }
          applied.push({id: 'RING_NH', detail: `${rh.count} 個可交換 H 位於芳香環的 N 上`, observationIds: rh.group !== null ? [groups[rh.group].observationId] : []});
        }
        if (hSum !== H) { runVoid('HYDROGEN_MISMATCH', `清單 H 總和 ${hSum} 不等於分子式 H ${H}`); continue; }
        if (groups.some(g => g.alkene)) applied.push({id: 'ALKENE_CH', detail: `${groups.filter(g => g.alkene).map(g => g.groupId).join('、')}：烯基 CH 必須恰有一個非芳香 C=C 雙鍵`, observationIds: groups.filter(g => g.alkene).map(g => g.observationId)});
        out.push({id: '', k, extraExchangeable: e, extraElement, ...(rh.count && rh.group === null ? {ringExtra: rh.count} : {}), ...(ePer === 2 ? {extraPerAtom: 2 as const} : {}), groups: groups.filter(g => g.atomCount > 0), rings, zeroHAtoms: zero, hasVinyl: groups.some(g => g.alkene || g.deferred), applied, notes: [...classNotes]});
      }
      return out;
    };
    const rec = (i: number, level: number): void => {
      if (cut) return;
      if (i === optionsPer.length) {
        if (level !== 0) return;
        if (examined >= cfg.maxCombinationsExamined) { cut = true; return; }
        levelBuffer.push(...makeAlternatives(chosen.slice()));
        if (v147Active() && e === 2 && nitrogenAllowed && (input.formula.N ?? 0) >= 1) levelBuffer.push(...makeAlternatives(chosen.slice(), 2));
        return;
      }
      const lim = Math.min(level, optionsPer[i].length - 1);
      for (let r = 0; r <= lim; r++) { chosen.push(optionsPer[i][r]); rec(i + 1, level - r); chosen.pop(); if (cut) return; }
    };
    let levelBuffer: InventoryAlternative[] = [];
    let truncatedHere = false;
    for (let level = 0; level <= maxLevel && !cut; level++) {
      levelBuffer = [];
      rec(0, level);
      alternatives.push(...levelBuffer);
      if (alternatives.length > cfg.maxInventoryAlternatives) { truncatedHere = true; break; }
    }
    if (cut) truncatedHere = true;
    const kept = alternatives.slice(0, cfg.maxInventoryAlternatives);
    kept.forEach((a, idx) => { a.id = `inv-k${k}-e${e}-${String(idx + 1).padStart(2, '0')}`; });
    result.alternatives.push(...kept);
    if (truncatedHere) {
      result.truncated = true;
      if (!result.incompleteReasons.includes('INVENTORY_ALTERNATIVES_TRUNCATED')) result.incompleteReasons.push('INVENTORY_ALTERNATIVES_TRUNCATED');
    }
  }
  if (result.aromaticLimited.length) result.incompleteReasons.push('AROMATIC_TEMPLATE_LIMITED');
  result.voided = [...voided.values()];
  if (!result.alternatives.length && !result.reason) result.reason = '所有替代解讀都作廢或無法表達';
  return result;
}
