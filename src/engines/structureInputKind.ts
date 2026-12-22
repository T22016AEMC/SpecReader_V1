/**
 * v1.4.5: is a bare string a SMILES or a molecular formula? (Pure string rule, no RDKit, no chemistry tables except the element symbols.)
 *
 * Why this exists: until 1.4.4 ChemistryEngine.parseStructureInput read ANY string made of element symbols and digits as a formula as soon as it had no '(', '=', '#', '[' or 'c'
 * and "a digit rescued the repeated-symbol check". A branch-free ring SMILES such as norbornane C1CC2CCC1C2 was therefore taken for the formula "C9", and the validators then
 * rejected the candidate. The rule below never decides from "letters and digits" alone.
 *
 * The rule, in this order (first match wins):
 *  1. Empty string                                                                      -> UNKNOWN
 *  2. Any character other than ASCII letters and digits (bracket, parenthesis, bond symbol = # : / \ @ % + - . * $, space ...)
 *     -> SMILES (the string cannot be a formula; whatever else it is, the SMILES parser reports it)
 *  3. The string must split completely into tokens "Uppercase[lowercase]digits*". A lowercase letter that is not the second letter of a token
 *     (aromatic c n o s ..., or a digit followed by a lowercase letter) -> SMILES
 *  4. Every token symbol must be a real element symbol, otherwise -> SMILES (for example "Cc", "Oc" in "CCc1ccccc1")
 *  5. A bare H, or any element outside the SMILES organic subset {B C N O P S F Cl Br I}, cannot be written outside [] in SMILES -> FORMULA
 *  6. Only organic-subset atoms, no H (the hard part). A digit may be a ring-closure label (SMILES) or an atom count (formula):
 *       a. the digits are well-formed ring closures (every label occurs an even number of times, consecutive occurrences of a label sit on two different atoms that are
 *          not neighbours in the chain) -> SMILES
 *       b. no digit at all: some element symbol repeated (CCO, ClCCl)                       -> SMILES
 *                           every symbol different (CO, CN, NO, CS, CCl)                     -> AMBIGUOUS (methanol / carbon monoxide ...): the caller must say which
 *       c. digits that are not ring closures: no symbol repeated (CO2, CCl4, C2N2, N2O)      -> FORMULA
 *                                             a symbol repeated (C2CC)                       -> UNKNOWN (neither a valid SMILES nor a Hill formula)
 *
 * A caller that knows what it holds must NOT call this: it passes {smiles} / {formula} (or the method argument) to parseStructureInput. This function is only for text typed by a person.
 */
export type StructureStringKind = 'FORMULA' | 'SMILES' | 'AMBIGUOUS' | 'UNKNOWN';
export interface StructureStringClass {kind: StructureStringKind; reason: string}

const ELEMENTS = new Set((
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'
).split(' '));
const ORGANIC_SUBSET = new Set(['B', 'C', 'N', 'O', 'P', 'S', 'F', 'Cl', 'Br', 'I']);

/** Ring-closure digits of a branch-free chain: one atom per token, every digit character is a label (SMILES semantics). */
function ringClosuresWellFormed(digitsPerAtom: string[]): boolean {
  const positions = new Map<string, number[]>();
  digitsPerAtom.forEach((ds, atom) => { for (const d of ds) positions.set(d, [...(positions.get(d) ?? []), atom]); });
  if (!positions.size) return false;
  for (const list of positions.values()) {
    if (list.length % 2 !== 0) return false;
    for (let i = 0; i < list.length; i += 2) if (list[i + 1] - list[i] < 2) return false;
  }
  return true;
}

export function classifyStructureString(raw: string): StructureStringClass {
  const s = (raw ?? '').trim();
  if (!s) return {kind: 'UNKNOWN', reason: '空字串'};
  if (!/^[A-Za-z0-9]+$/.test(s)) return {kind: 'SMILES', reason: '含括號、方括號、鍵符號或其他只有 SMILES 會用的字元，不可能是分子式'};
  const tokens: {sym: string; digits: string}[] = [];
  const re = /([A-Z][a-z]?)(\d*)/y;
  let pos = 0;
  while (pos < s.length) {
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) return {kind: 'SMILES', reason: '含小寫芳香原子或不是「大寫字母＋可選小寫＋數字」的片段，不是分子式'};
    tokens.push({sym: m[1], digits: m[2]});
    pos = re.lastIndex;
  }
  if (tokens.some(t => !ELEMENTS.has(t.sym))) return {kind: 'SMILES', reason: '有不是元素符號的片段（例如 Cc、Oc），不是分子式'};
  if (tokens.some(t => t.sym === 'H' || !ORGANIC_SUBSET.has(t.sym))) return {kind: 'FORMULA', reason: 'SMILES 的括號外不能寫 H 或有機子集以外的元素，所以只能是分子式'};
  const hasDigits = tokens.some(t => t.digits);
  const repeated = new Set(tokens.map(t => t.sym)).size !== tokens.length;
  if (hasDigits && ringClosuresWellFormed(tokens.map(t => t.digits))) return {kind: 'SMILES', reason: '數字成對出現在不相鄰的原子上，是環閉合標記'};
  if (!hasDigits) {
    return repeated
      ? {kind: 'SMILES', reason: '同一元素符號重複且沒有數字：鏈狀 SMILES（分子式每種元素只寫一次）'}
      : {kind: 'AMBIGUOUS', reason: '每個元素符號只出現一次且沒有數字：可以是 SMILES 也可以是分子式（例如 CO 是甲醇或一氧化碳）'};
  }
  return repeated
    ? {kind: 'UNKNOWN', reason: '元素符號重複、數字又不是成對的環閉合：既不是合法 SMILES 也不是 Hill 分子式'}
    : {kind: 'FORMULA', reason: '數字不是成對的環閉合標記，是原子個數'};
}
