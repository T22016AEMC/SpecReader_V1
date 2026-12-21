import {beforeAll, describe, expect, it} from 'vitest';
import {initializeRDKit, heavyGraphFromSmiles} from '../../src/engines/scientificEngines/rdkitAdapter';
import {diastereotopicCh2Detail, isSp3Ch2} from '../../src/engines/scientificEngines/diastereotopicCh2';

// v1.4.5: the replacement test (one H of the CH2 becomes X; A itself is a stereo unit and the molecule has >= 2 units). The textbook answers of the planner's decision (2026-12-21), atom by atom.
beforeAll(async () => { await initializeRDKit(); }, 60000);

/** The verdicts of the CH2 carbons of `smiles`, keyed by atom index of the parsed molecule. */
function verdicts(smiles: string): Map<number, string> {
  const g = heavyGraphFromSmiles(smiles)!;
  expect(g, smiles).not.toBeNull();
  const out = new Map<number, string>();
  for (let a = 0; a < g.n; a++) if (isSp3Ch2(g, a)) out.set(a, diastereotopicCh2Detail(g, a).verdict);
  return out;
}
const verdictAt = (smiles: string, atom: number) => verdicts(smiles).get(atom);

describe('replacement test: diastereotopic CH2 (textbook answers)', () => {
  // [name, SMILES, atom index of the CH2, expected]
  const YES: [string, string, number][] = [
    ['cyclohexanol C2', 'OC1CCCCC1', 2],
    ['methylcyclohexane C2', 'CC1CCCCC1', 2],
    ['methylcyclohexane C3', 'CC1CCCCC1', 3],
    ['methylcyclohexane C4', 'CC1CCCCC1', 4],
    ['2-methyl-1-butanol C1', 'OCC(C)CC', 1],
    ['2-methyl-1-butanol C3', 'OCC(C)CC', 4],
    ['2-butanol C3', 'CC(O)CC', 3],
    ['3-methylpentane C2', 'CCC(C)CC', 1],
    ['phenylalanine beta-CH2', 'NC(Cc1ccccc1)C(=O)O', 2],
    ['citric acid CH2', 'OC(=O)CC(O)(C(=O)O)CC(=O)O', 3],
    ['glycerol CH2', 'OCC(O)CO', 1],
    ['norbornane C2', 'C1CC2CCC1C2', 1],
    ['norbornane C3', 'C1CC2CCC1C2', 0],
    ['ethyl 2-methylbutanoate C3', 'CCC(C)C(=O)OCC', 1],
    ['ethyl 2-methylbutanoate OCH2 (by the definition: a stereocentre C2 is in the molecule)', 'CCC(C)C(=O)OCC', 7],
    ['3-methylcyclohexanone C2', 'CC1CCCC(=O)C1', 7],
  ];
  const NO: [string, string, number][] = [
    ['ethanol CH2', 'CCO', 1],
    ['diethyl ether CH2', 'CCOCC', 1],
    ['ethyl acetate OCH2', 'CC(=O)OCC', 4],
    ['1-propanol C1', 'CCCO', 2],
    ['propane CH2', 'CCC', 1],
    ['benzyl alcohol CH2', 'OCc1ccccc1', 1],
    ['cyclohexane CH2', 'C1CCCCC1', 0],
    ['cyclohexanone C2', 'O=C1CCCCC1', 2],
  ];
  it.each(YES)('%s: diastereotopic', (_n, smi, atom) => { expect(verdictAt(smi, atom)).toBe('DIASTEREOTOPIC'); });
  it.each(NO)('%s: not diastereotopic', (_n, smi, atom) => { expect(verdictAt(smi, atom)).toBe('NOT_DIASTEREOTOPIC'); });
  it('prints every CH2 of the list (for the report)', () => {
    const rows: string[] = [];
    for (const [n, smi, atom] of [...YES, ...NO]) rows.push(`${n}\t${smi}\tatom ${atom}\t${verdictAt(smi, atom)}`);
    console.log(rows.join('\n'));
  });
});
