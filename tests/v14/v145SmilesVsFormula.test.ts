import {beforeAll, describe, expect, it} from 'vitest';
import {ChemistryEngine} from '../../src/engines/chemistryEngine';
import {classifyStructureString} from '../../src/engines/structureInputKind';
import {ChemicalGraphValidator} from '../../src/engines/candidateGeneration/graphValidator';
import {ChemicalHardConstraintValidator} from '../../src/engines/scientificEngines/chemicalHardConstraintValidator';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';

// v1.4.5 section 2: a branch-free ring SMILES (norbornane C1CC2CCC1C2 ...) was read as the molecular formula "C9" by ChemistryEngine.parseStructureInput and the candidate was rejected.
// The rule (src/engines/structureInputKind.ts) and the explicit-type entry points are pinned here. The OLD bare-string behaviour of parseStructureInput(<string>) with no method argument is still pinned by
// tests/v14/v140Bug.test.ts (assertions not changed); no code of src calls it any more.
beforeAll(async () => { await initializeRDKit(); }, 60000);

/** [name, SMILES, formula]: ring SMILES without a branch, aromatic and hetero-atom examples. */
const RINGS: [string, string, string][] = [
  ['cyclopropane', 'C1CC1', 'C3H6'], ['cyclohexane', 'C1CCCCC1', 'C6H12'], ['decalin', 'C1CCC2CCCCC2C1', 'C10H18'], ['norbornane', 'C1CC2CCC1C2', 'C7H12'],
  ['bicyclo[2.2.2]octane', 'C1CC2CCC1CC2', 'C8H14'], ['adamantane (has a branch)', 'C1C2CC3CC1CC(C2)C3', 'C10H16'],
  ['piperidine', 'C1CCNCC1', 'C5H11N'], ['THF', 'C1CCOC1', 'C4H8O'], ['thiolane', 'C1CCSC1', 'C4H8S'], ['chlorocyclohexane', 'ClC1CCCCC1', 'C6H11Cl'], ['fluorocyclohexane', 'FC1CCCCC1', 'C6H11F'],
  ['cyclohexanol', 'OC1CCCCC1', 'C6H12O'], ['methylcyclopropane', 'CC1CC1', 'C4H8'],
  ['benzene', 'c1ccccc1', 'C6H6'], ['pyridine', 'c1ccncc1', 'C5H5N'], ['toluene', 'Cc1ccccc1', 'C7H8'], ['furan', 'c1ccoc1', 'C4H4O'], ['thiophene', 'c1ccsc1', 'C4H4S'], ['2-methylthiophene', 'Cc1cccs1', 'C5H6S'],
];
const FORMULAS = ['CH4', 'C2H6O', 'C9H16', 'C15H16O2', 'C6H5NO2', 'C2H6S', 'CH3Cl', 'C2H5Br', 'C2H7N', 'C6H12O6', 'CCl4', 'CO2', 'C2N2', 'NaCl', 'C4H8O', 'CH3COOH', 'SO2', 'N2O'];

describe('classifyStructureString: the rule', () => {
  for (const [name, smi] of RINGS) it(`${name} ${smi} is a SMILES`, () => { expect(classifyStructureString(smi).kind).toBe('SMILES'); });
  for (const f of FORMULAS) it(`${f} is a formula`, () => { expect(classifyStructureString(f).kind).toBe('FORMULA'); });
  it('chains with a repeated symbol and no digit are SMILES (CCO, ClCCl, OO)', () => { for (const s of ['CCO', 'CCC', 'ClCCl', 'OO', 'NCCN']) expect(classifyStructureString(s).kind, s).toBe('SMILES'); });
  it('anything with a bracket, parenthesis, bond symbol, charge, dot or aromatic lowercase atom is never a formula', () => {
    for (const s of ['CC(C)O', 'C=CC', 'C#N', '[NH4+]', 'C/C=C/C', 'C[C@H](N)C', 'CC(=O)O', 'Cc1ccccc1', 'c1ccccc1', 'Nc1ccccc1', 'CCn1cccc1', 'C.C', 'C%10CC%10', 'CC(C)(C)C']) expect(classifyStructureString(s).kind, s).toBe('SMILES');
  });
  it('a string that could be both is AMBIGUOUS, not guessed (CO, CN, NO, CS, CCl, OC)', () => { for (const s of ['CO', 'CN', 'NO', 'CS', 'CCl', 'OC', 'C']) expect(classifyStructureString(s).kind, s).toBe('AMBIGUOUS'); });
  it('a string that is neither a SMILES nor a Hill formula is UNKNOWN (empty; repeated symbol with digits that are not ring closures)', () => { for (const s of ['', '   ', 'C2CC', 'CC2O']) expect(classifyStructureString(s).kind, JSON.stringify(s)).toBe('UNKNOWN'); });
  it('every verdict carries a reason', () => { for (const s of ['C1CC1', 'CH4', 'CO', '', 'C2CC']) expect(classifyStructureString(s).reason.length).toBeGreaterThan(2); });
});

describe('ring SMILES are structures, not formulas', () => {
  for (const [name, smi, formula] of RINGS) {
    it(`${name}: {smiles} and (string, 'SMILES') give the structure with formula ${formula}`, () => {
      for (const p of [ChemistryEngine.parseStructureInput({smiles: smi}), ChemistryEngine.parseStructureInput(smi, 'SMILES'), ChemistryEngine.parseStructureText(smi)]) {
        expect(p.parseFailed ?? false).toBe(false);
        expect(p.isFormulaOnly).toBe(false);
        expect(p.smiles).toBe(smi);
        expect(p.molecularFormula).toBe(formula);
        expect(p.hasVerifiableConnectivity).toBe(true);
      }
    });
  }
  it('the two validators accept norbornane with its own formula (they rejected it while "C9" was its declared formula)', () => {
    const smi = 'C1CC2CCC1C2', declared = ChemistryEngine.parseStructureInput({smiles: smi}).molecularFormula;
    expect(declared).toBe('C7H12');
    const g = ChemicalGraphValidator.validateCandidateSmiles(smi, 'C7H12');
    expect(g.valid, g.reason).toBe(true);
    const h = ChemicalHardConstraintValidator.validateCandidateStructure(smi, declared, 'C7H12');
    expect(h.validationErrors).toEqual([]);
    expect(h.isValid).toBe(true);
    expect(h.formulaMatch).toBe(true);
  });
  it('the same holds for the other ring SMILES', () => {
    // furan / thiophene (aromatic o, s) are left out: the valence checks count the aromatic O / S of these rings as valence 3 / (3) (a separate, older problem of the valence check that runs before the SMILES / formula decision; reported in V145_REPORT.md)
    for (const [name, smi, formula] of RINGS.filter(r => !/[os]/.test(r[1]))) {
      const g = ChemicalGraphValidator.validateCandidateSmiles(smi, formula);
      expect(g.valid, `${name}: ${g.reason}`).toBe(true);
      const declared = ChemistryEngine.parseStructureInput({smiles: smi}).molecularFormula;
      const h = ChemicalHardConstraintValidator.validateCandidateStructure(smi, declared, formula);
      expect(h.isValid, `${name}: ${h.validationErrors.join('; ')}`).toBe(true);
    }
  });
});

describe('molecular formulas are still formulas', () => {
  for (const f of ['CH4', 'C2H6O', 'C9H16', 'C15H16O2', 'C6H5NO2', 'C2H6S', 'CH3Cl', 'C2H5Br', 'CCl4']) {
    it(`${f}: parseStructureText and {formula} give a formula-only structure`, () => {
      for (const p of [ChemistryEngine.parseStructureText(f), ChemistryEngine.parseStructureInput({formula: f}), ChemistryEngine.parseStructureInput(f, 'Molecular Formula')]) {
        expect(p.parseFailed ?? false).toBe(false);
        expect(p.isFormulaOnly).toBe(true);
        expect(p.smiles).toBe('');
        expect(p.molecularFormula).toBe(ChemistryEngine.formatFormula(ChemistryEngine.parseFormulaCounts(f)));
      }
    });
  }
  it('C9H16 keeps 9 carbons and 16 hydrogens', () => { expect(ChemistryEngine.parseStructureText('C9H16').atomCounts).toEqual({C: 9, H: 16}); });
});

describe('a string that cannot be told apart is an error that asks for the type', () => {
  for (const s of ['CO', 'CN', 'C2CC', '']) {
    it(`parseStructureText(${JSON.stringify(s)}) fails with a message and no structure`, () => {
      const p = ChemistryEngine.parseStructureText(s);
      expect(p.parseFailed).toBe(true);
      expect(p.smiles).toBe('');
      expect(p.parseErrorMessage ?? '').not.toBe('');
      if (s) expect(p.parseErrorMessage).toMatch(/SMILES/);
      if (s === 'CO') expect(p.parseErrorMessage).toMatch(/分子式/);
    });
  }
  it('the same strings are fine once the type is given', () => {
    expect(ChemistryEngine.parseStructureInput({smiles: 'CO'}).smiles).toBe('CO');
    expect(ChemistryEngine.parseStructureInput('CO', 'SMILES').molecularFormula).toBe('CH4O');
    expect(ChemistryEngine.parseStructureInput({formula: 'CO'}).molecularFormula).toBe('CO');
  });
});
