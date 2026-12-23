import type {RingTemplateDef} from './v12Config';

/**
 * v1.4.7: the ring library beyond benzene, naphthalene and pyridine. Until 1.4.6 the aromatic CH of a furan, thiophene, pyrrole, indole, quinoline, anthracene ... had no template, so such a compound could not be built at all,
 * not even with its formula typed. Two things the old templates could not say:
 *  - `ringH`: a ring N that carries its own H (pyrrole type). The H is one of the exchangeable H of the table (a signal read as N-H, or a missing one), see buildAtomInventory;
 *  - `alwaysOpen`: a ring N that is always substituted (N-alkyl pyrrole).
 * The symmetry permutations are computed from the graph, not written by hand.
 */
function symmetriesOf(elements: string[], bonds: [number, number, 1 | 2][], tag: (i: number) => string): number[][] {
  const n = elements.length, adj = Array.from({length: n}, () => new Set<number>());
  for (const [a, b] of bonds) { adj[a].add(b); adj[b].add(a); }
  const key = (i: number) => `${elements[i]}|${adj[i].size}|${tag(i)}`;
  const out: number[][] = [], map: number[] = [], used = new Set<number>();
  const rec = (i: number): void => {
    if (i === n) { out.push(map.slice()); return; }
    for (let j = 0; j < n; j++) {
      if (used.has(j) || key(i) !== key(j)) continue;
      let ok = true;
      for (let h = 0; h < i && ok; h++) if (adj[i].has(h) !== adj[j].has(map[h])) ok = false;
      if (!ok) continue;
      map.push(j); used.add(j); rec(i + 1); map.pop(); used.delete(j);
    }
  };
  rec(0);
  return out;
}
type Bonds = [number, number, 1 | 2][];
function ring(id: string, el: string, bonds: Bonds, rings: number, o: {closed?: number[]; ringH?: number[]; alwaysOpen?: number[]; needs?: Partial<Record<'N' | 'O' | 'S', number>>} = {}): RingTemplateDef {
  const elements = el.split(''), fixed = new Set([...(o.closed ?? []), ...(o.ringH ?? []), ...(o.alwaysOpen ?? [])]);
  return {
    id, elements, bonds, rings, peripheral: elements.map((_, i) => i).filter(i => !fixed.has(i)), v147: true,
    symmetries: symmetriesOf(elements, bonds, i => (o.ringH?.includes(i) ? 'h' : o.alwaysOpen?.includes(i) ? 'o' : fixed.has(i) ? 'c' : 'p')),
    ...(elements.includes('N') ? {requiresN: true} : {}), ...(o.ringH ? {ringH: o.ringH} : {}), ...(o.alwaysOpen ? {alwaysOpen: o.alwaysOpen} : {}),
  };
}
// five-membered: atom 0 = the hetero atom, 1-4 = C2..C5
const FIVE: Bonds = [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 2], [4, 0, 1]];
// benzo-fused five-membered: 0 = hetero, 1 = C2, 2 = C3, 3 = C3a, 4-7 = C4..C7, 8 = C7a
const BENZO5: Bonds = [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 1], [4, 5, 2], [5, 6, 1], [6, 7, 2], [7, 8, 1], [8, 0, 1], [3, 8, 2]];
// naphthalene-type six-six: 0-3, 4 = fusion, 5-8, 9 = fusion
const SIXSIX: Bonds = [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 1], [5, 6, 2], [6, 7, 1], [7, 8, 2], [8, 9, 1], [9, 0, 1], [4, 9, 2]];

export const V147_RING_TEMPLATES: RingTemplateDef[] = [
  ring('furan', 'OCCCC', FIVE, 1, {closed: [0]}),
  ring('thiophene', 'SCCCC', FIVE, 1, {closed: [0]}),
  ring('pyrroleNH', 'NCCCC', FIVE, 1, {ringH: [0]}),
  ring('pyrroleNR', 'NCCCC', FIVE, 1, {alwaysOpen: [0]}),
  // imidazole: 0 = N1, 1 = C5, 2 = C4, 3 = N3, 4 = C2
  ring('imidazoleNH', 'NCCNC', FIVE, 1, {ringH: [0], closed: [3]}),
  ring('imidazoleNR', 'NCCNC', FIVE, 1, {alwaysOpen: [0], closed: [3]}),
  // pyrazole: 0 = N1, 1 = C5, 2 = C4, 3 = C3, 4 = N2
  ring('pyrazoleNH', 'NCCCN', FIVE, 1, {ringH: [0], closed: [4]}),
  ring('pyrazoleNR', 'NCCCN', FIVE, 1, {alwaysOpen: [0], closed: [4]}),
  ring('pyrimidine', 'NCNCCC', [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1]], 1, {closed: [0, 2]}),
  ring('pyrazine', 'NCCNCC', [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1]], 1, {closed: [0, 3]}),
  // 1,3,5-triazine: atoms 1, 3, 5 = C. Also offered with no ring H at all (melamine type), see buildAtomInventory
  ring('triazine', 'NCNCNC', [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1]], 1, {closed: [0, 2, 4]}),
  ring('benzofuran', 'OCCCCCCCC', BENZO5, 2, {closed: [0, 3, 8]}),
  ring('benzothiophene', 'SCCCCCCCC', BENZO5, 2, {closed: [0, 3, 8]}),
  ring('indoleNH', 'NCCCCCCCC', BENZO5, 2, {ringH: [0], closed: [3, 8]}),
  ring('indoleNR', 'NCCCCCCCC', BENZO5, 2, {alwaysOpen: [0], closed: [3, 8]}),
  ring('benzimidazoleNH', 'NCNCCCCCC', BENZO5, 2, {ringH: [0], closed: [2, 3, 8]}),
  ring('quinoline', 'NCCCCCCCCC', SIXSIX, 2, {closed: [0, 4, 9]}),
  ring('isoquinoline', 'CNCCCCCCCC', SIXSIX, 2, {closed: [1, 4, 9]}),
  // anthracene: 0-3, 4 = 4a, 5 = 10, 6 = 10a, 7-10, 11 = 8a, 12 = 9, 13 = 9a
  ring('anthracene', 'CCCCCCCCCCCCCC', [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 6, 1], [6, 7, 2], [7, 8, 1], [8, 9, 2], [9, 10, 1], [10, 11, 2], [11, 12, 1], [12, 13, 2], [13, 0, 1], [4, 13, 1], [6, 11, 1]], 3, {closed: [4, 6, 11, 13]}),
  // phenanthrene: 0-3, 4 = 4a, 5 = 4b, 6-9, 10 = 8a, 11 = 9, 12 = 10, 13 = 10a
  ring('phenanthrene', 'CCCCCCCCCCCCCC', [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 1], [5, 6, 1], [6, 7, 2], [7, 8, 1], [8, 9, 2], [9, 10, 1], [10, 11, 1], [11, 12, 2], [12, 13, 1], [13, 0, 1], [4, 13, 2], [5, 10, 2]], 3, {closed: [4, 5, 10, 13]}),
];
