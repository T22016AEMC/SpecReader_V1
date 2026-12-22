import {v146Active} from './constraints/v146Gate';

/**
 * v1.4.6 (A1): bond-order sum of an atom of a parsed SMILES graph, as an integer valence.
 * Aromatic bonds are stored as 1.5, so the plain sum is wrong for three kinds of atoms: a ring-fusion carbon (3 x 1.5 = 4.5, rounded to 5: every naphthalene, quinoline, indole ... was rejected as a five-valent carbon),
 * a furan-type O and a thiophene-type S (2 x 1.5 = 3 instead of 2), and an N with three connections (pyrrole N-H / N-R: 4 instead of 3).
 * The Kekule count is used instead: an aromatic C has exactly one double bond in the ring system unless its double bond is exocyclic; aromatic O, S and three-connected N have none.
 */
export function valenceBondSum(element: string, bondOrders: readonly number[], totalHydrogens: number, formalCharge = 0): number {
  const aromatic = bondOrders.filter(o => o === 1.5).length;
  const raw = bondOrders.reduce((s, o) => s + o, 0);
  if (!v146Active() || aromatic === 0 || formalCharge !== 0) return Math.round(raw);
  const others = raw - aromatic * 1.5;
  if (element === 'C') return others >= 2 ? aromatic + others : aromatic + 1 + others;
  if (element === 'O' || element === 'S') return aromatic === 2 && others === 0 ? 2 : Math.round(raw);
  if (element === 'N' && aromatic === 2 && bondOrders.length + totalHydrogens === 3) return 2 + others;
  return Math.round(raw);
}
