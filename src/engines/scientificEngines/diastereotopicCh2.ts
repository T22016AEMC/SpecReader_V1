/**
 * v1.4.5: are the two hydrogens of a CH2 carbon diastereotopic? A pure test on the heavy-atom graph (no 3D, no RDKit calls; the graph comes from the caller).
 *
 * The replacement test: one of the two H of the carbon A is replaced by a made-up atom X, then the stereo units of the whole molecule are counted.
 * Stereo units (a set of atoms):
 *   (a) a carbon with four different substituents (sp3, non-aromatic; H counts as one kind of substituent, every heavy neighbour is compared by its graph orbit);
 *   (b) ring cis/trans: in ONE ring, the sp3 carbons that carry two different exocyclic groups; if a ring has two or more such atoms, every one of them is a unit.
 * Result: A itself is a stereo unit AND the molecule has at least two units  ->  the two H are diastereotopic (the planner's decision of 2026-12-21).
 *
 * Known limits (pure constitution): no meso forms, no axial chirality, no E/Z double bonds as units, and no conformational averaging (a ring or chain that
 * flips fast can show one signal although the two H are diastereotopic by this test). Heteroatoms (N, S, P) are never stereo units.
 */
import {orbitPartition, type AutGraph} from '../enumeration/automorphism';

export interface HeavyGraph {
  n: number;
  /** Element symbols. */
  el: string[];
  /** Hydrogens (implicit and explicit) on each heavy atom. */
  h: number[];
  charge: number[];
  /** Atom is aromatic. */
  aromatic: boolean[];
  /** order 1, 2, 3; aromatic bonds have aromatic = true (their order is then not used). */
  bonds: {a: number; b: number; order: number; aromatic: boolean}[];
  /** Rings as atom index lists (smallest rings; may be omitted: they are then computed from the bonds). */
  rings?: number[][];
}
export type Ch2Verdict = 'DIASTEREOTOPIC' | 'NOT_DIASTEREOTOPIC' | 'NOT_A_CH2' | 'FAILED';
export interface Ch2Detail {verdict: Ch2Verdict; units: number[]; reason: string}

const AROMATIC_LABEL = 10;

/** Is atom a an sp3, non-aromatic, neutral carbon with exactly two H and two heavy neighbours, all bonds single? */
export function isSp3Ch2(g: HeavyGraph, a: number): boolean {
  if (g.el[a] !== 'C' || g.aromatic[a] || g.charge[a] !== 0 || g.h[a] !== 2) return false;
  let deg = 0;
  for (const b of g.bonds) if (b.a === a || b.b === a) { if (b.aromatic || b.order !== 1) return false; deg++; }
  return deg === 2;
}

/** Smallest rings of the graph (for each bond in a ring, the shortest cycle through it), de-duplicated. */
export function smallestRings(g: HeavyGraph): number[][] {
  const adj: number[][] = Array.from({length: g.n}, () => []);
  for (const b of g.bonds) { adj[b.a].push(b.b); adj[b.b].push(b.a); }
  const seen = new Set<string>(), out: number[][] = [];
  for (const b of g.bonds) {
    // shortest path from b.a to b.b that does not use the edge itself
    const prev = new Array<number>(g.n).fill(-2);
    prev[b.a] = -1;
    const q = [b.a];
    for (let i = 0; i < q.length && prev[b.b] === -2; i++) {
      const u = q[i];
      for (const v of adj[u]) {
        if (u === b.a && v === b.b) continue;
        if (prev[v] !== -2) continue;
        prev[v] = u; q.push(v);
      }
    }
    if (prev[b.b] === -2) continue;
    const ring: number[] = [];
    for (let x = b.b; x !== -1; x = prev[x]) ring.push(x);
    const key = [...ring].sort((x, y) => x - y).join(',');
    if (!seen.has(key)) { seen.add(key); out.push(ring); }
  }
  return out;
}

function orbitsOf(g: HeavyGraph, h: number[], extraX: number | null): number[] | null {
  const n = g.n + (extraX !== null ? 1 : 0);
  const keys = new Map<string, number>();
  const label = (k: string) => { if (!keys.has(k)) keys.set(k, keys.size); return keys.get(k)!; };
  const vertexLabel: number[] = [];
  for (let i = 0; i < g.n; i++) vertexLabel.push(label(`${g.el[i]}|${g.charge[i]}|${h[i]}|${g.aromatic[i]}`));
  if (extraX !== null) vertexLabel.push(label('X'));
  const edges: AutGraph['edges'] = g.bonds.map(b => ({a: b.a, b: b.b, label: b.aromatic ? AROMATIC_LABEL : b.order}));
  if (extraX !== null) edges.push({a: extraX, b: g.n, label: 1});
  return orbitPartition({n, vertexLabel, edges});
}

/** The replacement test for the CH2 carbon `a` (see the header). */
export function diastereotopicCh2Detail(g: HeavyGraph, a: number): Ch2Detail {
  if (!isSp3Ch2(g, a)) return {verdict: 'NOT_A_CH2', units: [], reason: '不是 sp3、非芳香、恰有兩個 H 的碳'};
  const h = g.h.slice();
  h[a] -= 1;                       // one H became X
  const orbit = orbitsOf(g, h, a);
  if (!orbit) return {verdict: 'FAILED', units: [], reason: '對稱軌道搜尋超過上限'};
  const n = g.n + 1;
  const nbrs: number[][] = Array.from({length: n}, () => []);
  const allBonds = [...g.bonds, {a, b: g.n, order: 1, aromatic: false}];
  for (const b of allBonds) { nbrs[b.a].push(b.b); nbrs[b.b].push(b.a); }
  const hOf = (i: number) => (i === g.n ? 0 : h[i]);
  const sp3 = (i: number): boolean => {
    if (i === g.n || g.el[i] !== 'C' || g.aromatic[i] || g.charge[i] !== 0) return false;
    let deg = 0;
    for (const b of allBonds) if (b.a === i || b.b === i) { if (b.aromatic || b.order !== 1) return false; deg++; }
    return deg + hOf(i) === 4;
  };
  const units = new Set<number>();
  // (a) four different substituents
  for (let i = 0; i < g.n; i++) {
    if (!sp3(i) || hOf(i) > 1) continue;
    const o = nbrs[i].map(x => orbit[x]);
    if (new Set(o).size === o.length) units.add(i);
  }
  // (b) ring cis/trans: sp3 carbons with two different exocyclic groups, two or more in the same ring
  const rings = (g.rings ?? smallestRings(g));
  for (const ring of rings) {
    const inRing = new Set(ring);
    const marked: number[] = [];
    for (const i of ring) {
      if (!sp3(i)) continue;
      const exo = nbrs[i].filter(x => !inRing.has(x));
      const groups = exo.map(x => `${orbit[x]}`);
      for (let k = 0; k < hOf(i); k++) groups.push('H');
      if (groups.length !== 2 || groups[0] === groups[1]) continue;
      marked.push(i);
    }
    if (marked.length >= 2) for (const i of marked) units.add(i);
  }
  const list = [...units].sort((x, y) => x - y);
  const ok = units.has(a) && units.size >= 2;
  return {
    verdict: ok ? 'DIASTEREOTOPIC' : 'NOT_DIASTEREOTOPIC', units: list,
    reason: ok ? `換成 X 後立體單元 ${list.length} 個，包含這個碳本身` : units.has(a) ? `換成 X 後只有 ${list.length} 個立體單元（至少要 2 個）` : '換成 X 後這個碳本身不是立體單元',
  };
}

// ---------------------------------------------------------------------------------------------------- cache
const cache = new Map<string, Ch2Detail>();
const CACHE_LIMIT = 40_000;
export const diastereotopicStats = {calls: 0, hits: 0, failed: 0};
const graphKey = (g: HeavyGraph): string => `${g.el.join(',')}|${g.h.join(',')}|${g.charge.join(',')}|${g.aromatic.map(Number).join('')}|${g.bonds.map(b => `${b.a}-${b.b}:${b.aromatic ? 'a' : b.order}`).join(',')}`;

/** Cached replacement test (the cache key is the labelled graph, so the same molecule with another atom order is computed again). */
export function diastereotopicCh2(g: HeavyGraph, a: number): Ch2Detail {
  const key = `${graphKey(g)}#${a}`;
  diastereotopicStats.calls++;
  const hit = cache.get(key);
  if (hit) { diastereotopicStats.hits++; return hit; }
  const r = diastereotopicCh2Detail(g, a);
  if (r.verdict === 'FAILED') diastereotopicStats.failed++;
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, r);
  return r;
}

/** True only for a clear DIASTEREOTOPIC verdict (a failed search is NOT allowed to merge). */
export const isDiastereotopicCh2 = (g: HeavyGraph, a: number): boolean => diastereotopicCh2(g, a).verdict === 'DIASTEREOTOPIC';
