import {ChemistryEngine, StructureParserAdapter} from '../chemistryEngine';
import {NMRGraphPredictor} from '../scientificEngines/nmrAtomicEnvironmentModel';
import {irBandMatch, irCandidateBands, type IRBandKnowledge} from '../scientificEngines/irBandKnowledge';
import {irRangeCovered, prepareIR} from '../scientificEngines/irSignalProcessing';
import {canonicalizeMolecule, matchesSMARTS} from '../scientificEngines/rdkitAdapter';
import type {ExperimentalSpectrumData, SpectralPeak} from '../../types/spectrum';
import {POLYMER_CONFIG as C} from './polymerConfig';
import {COMMON, cyclicOligomer, openUnit, repeatUnits, type RepeatUnit} from './repeatUnits';

/** One kind of H of a repeat unit; `h` is the number in ONE unit. */
export interface UnitH {ppm: number; h: number; exchangeable: boolean; aromatic: boolean}
export interface PolymerCandidate {
  smiles: string; name: string; family: string; formula: string;
  score: number; h1Score: number | null; irScore: number | null;
  /** What the 1H table was matched to, one line per kind of H. */
  h1Lines: string[];
  /** Expected bands that are missing, or strong bands the unit cannot give. */
  conflicts: string[];
}
export interface PolymerResult {
  candidates: PolymerCandidate[]; compared: number;
  /** Shown above the list: which data were used, what is missing. */
  notes: string[];
  /** Set when no list is given. */
  refusal: string | null;
}

// ---------------------------------------------------------------- the repeat unit as data
type Atom = {element: string; isAromatic: boolean; totalHydrogens: number; neighbors: {toAtom: number; order: number}[]};
/** Size of the smallest ring through an atom (0: in no ring). */
function smallestRing(atoms: Atom[], start: number): number {
  let best = 0;
  for (const n of atoms[start].neighbors) {
    const dist = new Map<number, number>([[n.toAtom, 1]]), queue = [n.toAtom];
    while (queue.length) {
      const a = queue.shift()!;
      if (a === start) break;
      for (const m of atoms[a].neighbors) if (!(a === n.toAtom && m.toAtom === start) && !dist.has(m.toAtom)) { dist.set(m.toAtom, dist.get(a)! + 1); queue.push(m.toAtom); }
    }
    const d = dist.get(start);
    if (d && (!best || d < best)) best = d;
  }
  return best;
}
const sideClass = (atoms: Atom[], y: number): string | null => {
  const a = atoms[y];
  if (a.element === 'Cl') return 'CHLORINE';
  if (a.element === 'N') return 'N_RING';
  if (a.element === 'O') return a.totalHydrogens ? 'HYDROXY' : a.neighbors.some(n => atoms[n.toAtom].neighbors.some(m => m.order === 2 && atoms[m.toAtom].element === 'O')) ? 'ACYLOXY' : 'ETHER';
  if (a.isAromatic) return 'ARYL';
  if (a.neighbors.some(n => n.order === 3)) return 'NITRILE';
  if (!a.neighbors.some(n => n.order === 2 && atoms[n.toAtom].element === 'O')) return null;
  return a.neighbors.some(n => n.order === 1 && atoms[n.toAtom].element === 'O') ? 'ESTER' : a.neighbors.some(n => n.order === 1 && atoms[n.toAtom].element === 'N') ? 'AMIDE' : 'KETONE';
};

export interface UnitModel {unit: RepeatUnit; smiles: string; open: string; formula: string; hs: UnitH[]}
/** The kinds of H of one repeat unit inside a long chain. */
export function modelOf(unit: RepeatUnit, solvent: string): UnitModel | null {
  const atomsOf = (s: string) => ChemistryEngine.parseStructureInput({smiles: s} as never) as unknown as {molecularFormula: string; atomCounts: Record<string, number>};
  const headDistance = backbonePerUnit(unit.unit), n = Math.max(1, Math.ceil(C.minBackboneAtoms / headDistance));
  const canon = canonicalizeMolecule(cyclicOligomer(unit.unit, n)), open = canonicalizeMolecule(openUnit(unit.unit));
  if (!canon.valid || !open.valid) return null;
  const structure = atomsOf(canon.canonical);
  const pred = NMRGraphPredictor.predict1HFromStructureGraph(structure as never, {solvent: solvent as never});
  const graph = StructureParserAdapter.parseSmilesGraph(canon.canonical).graph as unknown as {atoms: Atom[]} | null;
  const atoms = graph?.atoms ?? [];
  const vinyl = unit.family === '乙烯基聚合物';
  const hs: UnitH[] = pred.environments.map(e => {
    const i = e.atomIndices?.[0], a = i === undefined ? undefined : atoms[i];
    let ppm = e.shiftPpm;
    if (vinyl && a && i !== undefined && !e.isExchangeable) ppm = vinylShift(atoms, i, ppm) ?? ppm;
    return {ppm, h: (e.integration ?? 0) / n, exchangeable: Boolean(e.isExchangeable), aromatic: Boolean(a?.isAromatic)};
  });
  return {unit, smiles: canon.canonical, open: open.canonical, formula: formulaOfUnit(structure.atomCounts, n), hs};
}
function vinylShift(atoms: Atom[], i: number, base: number): number | null {
  const a = atoms[i], main = (j: number) => atoms[j].element === 'C' && !atoms[j].isAromatic && smallestRing(atoms, j) >= C.minBackboneAtoms;
  const sideOf = (c: number): {cls: string | null; methyl: boolean} => {
    const out = atoms[c].neighbors.map(n => n.toAtom).filter(j => !main(j));
    const methyl = out.find(j => atoms[j].element === 'C' && atoms[j].totalHydrogens === 3 && atoms[j].neighbors.length === 1);
    const y = out.find(j => j !== methyl);
    return {cls: y === undefined ? null : sideClass(atoms, y), methyl: methyl !== undefined};
  };
  const table = (cls: string | null) => (cls ? C.vinylBackbone[cls] : undefined);
  if (main(i)) {
    if (a.totalHydrogens === 1) return table(sideOf(i).cls)?.[0] ?? null;
    if (a.totalHydrogens === 2) { const c = a.neighbors.map(n => n.toAtom).find(j => main(j) && atoms[j].totalHydrogens < 2); if (c === undefined) return null; const s = sideOf(c); return table(s.cls)?.[s.methyl ? 2 : 1] ?? null; }
    return null;
  }
  const parent = a.neighbors.map(n => n.toAtom).find(main);
  // ortho H of a ring that hangs on the chain
  if (a.isAromatic && a.totalHydrogens === 1 && a.neighbors.some(n => atoms[n.toAtom].isAromatic && atoms[n.toAtom].neighbors.some(m => main(m.toAtom)))) return base + C.arylOrthoShift;
  if (a.totalHydrogens === 3 && a.neighbors.length === 1 && parent !== undefined) return table(sideOf(parent).cls)?.[3] ?? null;
  return null;
}
/** Backbone atoms of one unit: the shortest way between the two open bonds (iodine stands for them here). */
export function backbonePerUnit(u: string): number {
  const cached = perUnit.get(u);
  if (cached) return cached;
  const atoms = (StructureParserAdapter.parseSmilesGraph(u.replace('«', '(I)').replace('»', '(I)')).graph as unknown as {atoms: Atom[]} | null)?.atoms ?? [];
  const ends = atoms.flatMap((a, k) => (a.element === 'I' ? [k] : [])), dist = new Map<number, number>([[ends[0], 0]]), queue = [ends[0]];
  while (queue.length && !dist.has(ends[1])) { const a = queue.shift()!; for (const m of atoms[a]?.neighbors ?? []) if (!dist.has(m.toAtom)) { dist.set(m.toAtom, dist.get(a)! + 1); queue.push(m.toAtom); } }
  const v = Math.max(1, (dist.get(ends[1]) ?? 2) - 1);
  perUnit.set(u, v);
  return v;
}
const perUnit = new Map<string, number>();
const ORDER = ['C', 'H', 'Cl', 'N', 'O', 'S', 'Si'];
const formulaOfUnit = (counts: Record<string, number>, n: number): string => ORDER.filter(e => counts[e]).map(e => { const k = counts[e] / n; return e + (k === 1 ? '' : Number(k.toFixed(2))); }).join('');

// ---------------------------------------------------------------- 1H
interface Signal {ppm: number; integral: number | null; broad: boolean}
const IGNORED = ['NOISE', 'SOLVENT', 'IMPURITY', 'REFERENCE_TMS', 'WATER'];
const ignored = (p: SpectralPeak) => [p.userClassification, p.role, p.signalRole].some(r => r && IGNORED.includes(String(r)));
export function signalsOf(s: ExperimentalSpectrumData | undefined): {signals: Signal[]; dropped: number[]} {
  const raw = (s?.peaks ?? []).filter(p => Number.isFinite(p.x) && !ignored(p)).map(p => ({ppm: p.x, integral: p.integration ?? p.integral ?? null, broad: Boolean(p.isBroad) || String(p.multiplicity ?? '').startsWith('br')}));
  const all = raw.every(p => (p.integral ?? 0) > 0), total = raw.reduce((t, p) => t + (p.integral ?? 0), 0);
  const lines = C.solventLines[String(s?.nmrSolvent ?? '')] ?? [];
  const residual = (p: Signal) => lines.some(v => Math.abs(v - p.ppm) <= C.solventTolerance) && all && p.integral! / total <= C.solventMaxShare;
  return {signals: raw.filter(p => !residual(p)).map(p => (all ? p : {...p, integral: null})), dropped: raw.filter(residual).map(p => p.ppm)};
}
const gaussian = (d: number, s: number) => Math.exp(-0.5 * (d / s) ** 2);
const fmt = (v: number, d = 2) => String(Number(v.toFixed(d)));

/** Compares a 1H table with the kinds of H of a unit. A kind may give several signals (tacticity) and a signal may hold several kinds (overlap); only the ratio of the integrals counts. 0–100. */
export function matchH1(signals: Signal[], hs: UnitH[]): {score: number; lines: string[]} {
  const H = C.h1, kinds = hs.filter(h => !h.exchangeable && h.h > 0).sort((a, b) => b.ppm - a.ppm), ex = hs.filter(h => h.exchangeable);
  const obs = [...signals].sort((a, b) => b.ppm - a.ppm);
  // an O–H / N–H of the unit may show up as one signal anywhere in its wide window; it does not count for or against
  const exch = obs.filter(o => ex.length && (o.broad || o.ppm > 8.4) && !kinds.some(k => Math.abs(k.ppm - o.ppm) < 0.35)).slice(0, ex.length);
  const rows = obs.filter(o => !exch.includes(o));
  if (!rows.length || !kinds.length) return {score: 0, lines: []};
  const known = rows.every(o => o.integral !== null), hTotal = kinds.reduce((t, k) => t + k.h, 0);
  const share = (o: Signal) => (known ? o.integral! / rows.reduce((t, q) => t + q.integral!, 0) : 1 / rows.length);
  const solve = (scale: number) => {
    const n = rows.length, m = kinds.length, best: number[][] = Array.from({length: n + 1}, () => new Array(m + 1).fill(-Infinity)), from: ([number, number] | null)[][] = Array.from({length: n + 1}, () => new Array(m + 1).fill(null));
    best[0][0] = 0;
    const value = (i: number, a: number, j: number, b: number) => {
      const O = rows.slice(i, i + a), K = kinds.slice(j, j + b), h = K.reduce((t, k) => t + k.h, 0);
      if (O[0].ppm - O[a - 1].ppm > H.signalsSpan || K[0].ppm - K[b - 1].ppm > H.kindsSpan) return -Infinity;
      const w = O.reduce((t, o) => t + (o.integral ?? 1), 0), centre = O.reduce((t, o) => t + o.ppm * (o.integral ?? 1), 0) / w;
      const shift = K.reduce((t, k) => t + k.h * gaussian(centre - k.ppm, k.aromatic ? H.aromaticSigma : H.shiftSigma), 0) / h;
      return (h / hTotal) * shift * (known ? gaussian(Math.log(w / (scale * h)), H.integralLnSigma) : 1);
    };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      if (best[i][j] === -Infinity) continue;
      const go = (a: number, b: number, v: number) => { if (i + a <= n && j + b <= m && best[i][j] + v > best[i + a][j + b]) { best[i + a][j + b] = best[i][j] + v; from[i + a][j + b] = [a, b]; } };
      if (i < n) go(1, 0, -share(rows[i]) * (known && share(rows[i]) <= H.minorShare ? 0.5 : H.skipSignalCost));
      if (j < m) go(0, 1, 0);
      for (let b = 1; b <= H.maxKindsPerSignal && j + b <= m && i < n; b++) go(1, b, value(i, 1, j, b));
      for (let a = 2; a <= H.maxSignalsPerKind && i + a <= n && j < m; a++) go(a, 1, value(i, a, j, 1));
    }
    const blocks: [number, number, number, number][] = [];
    for (let i = n, j = m; i > 0 || j > 0;) { const f = from[i][j]!; blocks.unshift([i - f[0], f[0], j - f[1], f[1]]); i -= f[0]; j -= f[1]; }
    return {total: best[n][m], blocks};
  };
  const all = known ? rows.reduce((t, o) => t + o.integral!, 0) : 1;
  let r = solve(all / hTotal);
  if (known) {
    // the scale again, from the matched part only (end groups and unmatched kinds left out)
    let w = 0, h = 0;
    for (const [i, a, j, b] of r.blocks) if (a && b) { w += rows.slice(i, i + a).reduce((t, o) => t + o.integral!, 0); h += kinds.slice(j, j + b).reduce((t, k) => t + k.h, 0); }
    if (w > 0 && h > 0) { const second = solve(w / h); if (second.total > r.total) r = second; }
  }
  const lines = r.blocks.filter(([, a, , b]) => a || b).map(([i, a, j, b]) => {
    const o = rows.slice(i, i + a).map(q => fmt(q.ppm)).join('、'), k = kinds.slice(j, j + b).map(q => `${fmt(q.ppm)}（${fmt(q.h, 1)}H）`).join('、');
    return !b ? `${o} ppm：這個單元沒有對應的氫` : !a ? `預測 ${k}：表中沒有對應的峰` : `${o} ppm ← 預測 ${k}`;
  });
  return {score: Math.max(0, 100 * r.total), lines};
}

// ---------------------------------------------------------------- IR
interface Check {smarts: string; expects: [number, number]; also?: [number, number]; label: string; needsBand: boolean; minRel: number; maxRel?: number}
/** Bands that decide for or against a group: `needsBand` = a unit with the group must show the band; in every case a band at or above minRel needs a unit with the group. */
const CHECKS: Check[] = [
  {smarts: '[CX3]=[OX1]', expects: [1630, 1850], label: '強 C=O 帶', needsBand: true, minRel: 0.5},
  {smarts: '[CX2]#[NX1]', expects: [2215, 2260], label: 'C≡N 帶', needsBand: true, minRel: 0.15},
  {smarts: '[OX2H,#7;H1,H2]', expects: [3180, 3600], label: 'O–H／N–H 帶', needsBand: true, minRel: 0.3},
  {smarts: '[#6]-[OX2]', expects: [1000, 1300], label: '強 C–O 帶', needsBand: true, minRel: 0.6},
  {smarts: 'c', expects: [1575, 1615], also: [1485, 1518], label: '芳香環帶', needsBand: true, minRel: 0.5},
];
/** The C=O position tells the classes apart better than the wide bands of the general table. */
const CARBONYL: {smarts: string; range: [number, number]}[] = [
  {smarts: '[OX2][CX3](=O)[OX2]c', range: [1755, 1790]}, {smarts: '[OX2][CX3](=O)[OX2]C', range: [1735, 1765]}, {smarts: 'O=C1c2ccccc2C(=O)N1', range: [1710, 1785]}, {smarts: '[NX3][CX3](=O)[OX2]', range: [1690, 1740]},
  {smarts: '[NX3;!$(N(C=O)C=O)][CX3](=O)[#6]', range: [1625, 1695]}, {smarts: 'c[CX3](=O)[OX2]', range: [1705, 1740]}, {smarts: '[CX4,H][CX3](=O)[OX2H]', range: [1690, 1725]}, {smarts: '[CX4,H][CX3](=O)[OX2]c', range: [1742, 1772]}, {smarts: '[CX4,H][CX3](=O)[OX2][CX4]', range: [1715, 1755]}, {smarts: 'c[CX3](=O)c', range: [1640, 1670]}, {smarts: '[CX4][CX3](=O)[CX4]', range: [1700, 1725]},
];
export interface PreparedIr {peaks: SpectralPeak[]; rel: (p: SpectralPeak) => number | null; covered: (a: number, b: number) => boolean}
export function irOf(s: ExperimentalSpectrumData | undefined): PreparedIr | null {
  if (!s?.peaks?.length) return null;
  const prepared = prepareIR(s), peaks = prepared.peaks.filter(p => !ignored(p));
  if (!peaks.length) return null;
  const top = Math.max(0, ...peaks.filter(p => p.intensityKnown !== false).map(p => p.y));
  return {peaks, rel: p => (p.intensityKnown === false || top <= 0 ? null : p.y / top), covered: (a, b) => irRangeCovered(s, a, b)};
}
export function matchIr(ir: PreparedIr, smiles: string): {score: number; conflicts: string[]} {
  const base: IRBandKnowledge[] = irCandidateBands(smiles, true), conflicts: string[] = [];
  // the general table has no band of its own for amide II / III (N–H bend with C–N stretch), the strongest marks of a polyamide after the C=O
  const amide = base.find(k => k.id === 'amide-co');
  // nor one for the C=O of an open carbonate, which lies above the esters
  const ester = base.find(k => k.id === 'ester-sat') ?? base.find(k => k.id === 'ester-conj');
  if (ester && matchesSMARTS(smiles, '[OX2][CX3](=O)[OX2]') === true) base.push({...ester, id: 'carbonate-open', label: '碳酸酯 C=O', range: [1740, 1785]});
  const bands = amide && matchesSMARTS(smiles, '[NX3;H1,H2][CX3]=[OX1]') === true ? [...base, {...amide, id: 'amide-ii', label: '醯胺 II', range: [1510, 1570] as [number, number], companions: [[1625, 1695]] as [number, number][]}, {...amide, id: 'amide-iii', label: '醯胺 III', range: [1200, 1305] as [number, number], intensity: 'medium' as const, specificity: 'LOW' as const, companions: [[1625, 1695]] as [number, number][]}] : base;
  let w = 0, v = 0;
  for (const p of ir.peaks) {
    const weight = 0.25 + 0.75 * (ir.rel(p) ?? 0.5);
    w += weight; v += weight * Math.max(0, ...bands.map(k => irBandMatch(k, p, ir.peaks, ir.covered)));
  }
  let points = 0;
  const strongest = (r: readonly [number, number]) => ir.peaks.filter(p => p.x >= r[0] && p.x <= r[1]).reduce<{x: number; r: number | null} | null>((b, p) => { const q = ir.rel(p); return !b || (q ?? 0) > (b.r ?? 0) ? {x: p.x, r: q} : b; }, null);
  for (const c of CHECKS) {
    const has = matchesSMARTS(smiles, c.smarts) === true, seen = strongest(c.expects) ?? (c.also ? strongest(c.also) : null);
    if (has && c.needsBand && !seen) { points += C.ir.mismatchPoints; conflicts.push(`IR 沒有這個單元應有的${c.label}（${c.expects.join('–')}）`); }
    if (!has && seen && seen.r !== null && seen.r >= c.minRel && !(c.label.includes('C–O') && matchesSMARTS(smiles, '[Si,S,F,$(N-C)]') === true)) { points += C.ir.mismatchPoints; conflicts.push(`IR ${Math.round(seen.x)} 的${c.label}，這個單元無法解釋`); }
  }
  const co = strongest([1630, 1850]), windows = CARBONYL.filter(k => matchesSMARTS(smiles, k.smarts) === true).map(k => k.range);
  if (co && windows.length && (co.r === null || co.r >= 0.4)) {
    const off = Math.min(...windows.map(([a, b]) => Math.max(a - co.x, 0, co.x - b)));
    if (off > 3) { points += Math.min(C.ir.mismatchPoints, off * 0.7); conflicts.push(`IR C=O 在 ${Math.round(co.x)}，這類單元通常在 ${windows.map(r => r.join('–')).join('、')}`); }
  }
  return {score: Math.max(0, Math.min(100, (w > 0 ? (100 * v) / w : 0) - points)), conflicts};
}

// ---------------------------------------------------------------- the analysis
/** `yieldNow` lets a cancel message in between the units. */
export async function analysePolymer(spectra: Partial<Record<string, ExperimentalSpectrumData>>, options: {shouldCancel?: () => boolean; yieldNow?: () => Promise<void>} = {}): Promise<PolymerResult> {
  const notes: string[] = [], {signals, dropped} = signalsOf(spectra['1H_NMR']), ir = irOf(spectra.IR);
  if (!signals.length && !ir) return {candidates: [], compared: 0, notes, refusal: '資料不足：聚合物模式需要 ¹H 或 IR 的峰表。'};
  if (dropped.length) notes.push(`¹H ${dropped.map(v => fmt(v)).join('、')} ppm 是溶劑、水或 TMS 的位置而且很小，沒有列入比對。`);
  if (!signals.length) notes.push('沒有 ¹H：只用 IR 比對，只能分出官能基類型，側鏈長短分不出來。');
  else if (signals.some(s => s.integral === null)) notes.push('¹H 沒有完整的積分：只比對位移，相近的結構分不開。');
  if (!ir) notes.push(spectra.IR ? 'IR 已載入但沒有標出峰：只用 ¹H 比對。請回第 1 頁標記 IR 的峰。' : '沒有 IR：只用 ¹H 比對。');
  const solvent = String(spectra['1H_NMR']?.nmrSolvent ?? 'CDCl3'), out: PolymerCandidate[] = [];
  let compared = 0;
  for (const u of repeatUnits()) {
    if (compared % 25 === 0) await options.yieldNow?.();
    if (options.shouldCancel?.()) return {candidates: [], compared, notes, refusal: '已取消。'};
    const m = modelOf(u, solvent);
    if (!m) continue;
    compared++;
    const h = signals.length ? matchH1(signals, m.hs) : null, i = ir ? matchIr(ir, m.smiles) : null;
    const wh = h ? C.weights.h1 : 0, wi = i ? C.weights.ir : 0;
    out.push({smiles: m.open, name: u.name, family: u.family, formula: m.formula, h1Score: h ? Math.round(h.score) : null, irScore: i ? Math.round(i.score) : null, score: Math.round(((h?.score ?? 0) * wh + (i?.score ?? 0) * wi) / (wh + wi)), h1Lines: h?.lines ?? [], conflicts: i?.conflicts ?? []});
  }
  // without 1H the units of one class have the same bands: the ordinary materials go first, and the note above says that the list cannot decide
  if (!signals.length) for (const c of out) if (COMMON.has(c.name)) c.score = Math.min(100, c.score + C.irOnlyCommonPoints);
  out.sort((a, b) => b.score - a.score || Number(COMMON.has(b.name)) - Number(COMMON.has(a.name)) || (b.h1Score ?? 0) - (a.h1Score ?? 0) || a.smiles.length - b.smiles.length || a.smiles.localeCompare(b.smiles));
  const best = out[0]?.score ?? 0;
  if (best < C.minScore) return {candidates: [], compared, notes, refusal: `資料不足，或這個聚合物不在程式能組出的骨架之內：最接近的重複單元也只有 ${best} 分。`};
  const close = out.filter(c => best - c.score <= C.tiePoints).length;
  if (close > 1) notes.push(`前 ${close} 個重複單元的分數相差在 ${C.tiePoints} 分以內，這些資料分不開它們，請一起參考。`);
  return {candidates: out.filter(c => c.score >= C.minScore).slice(0, C.maxShown), compared, notes, refusal: null};
}
