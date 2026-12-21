import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {ChemistryEngine} from '../../src/engines/chemistryEngine';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {WorkbenchOrchestrator} from '../../src/engines/workbenchOrchestrator';
import {scoreScientificEvidence} from '../../src/engines/scientificEngines/evidenceLedger';
import {fixtureSpectra} from '../helpers/v121Golden';
import type {V121Fixture} from '../helpers/v121Golden';
import {usePreV142Defaults} from '../helpers/v142PreDefaults';
// v1.4.2 stop 36 (E): this file pins results recorded under the defaults before 1.4.2; the new rule sets (on by default since 1.4.2) are switched to their old values here. No expected value changed.
usePreV142Defaults();

// v1.4.0 stop 2, task 1: methanol / THF (and cyclopentane, cyclohexanol …) got NO 1H environment. Root cause (a bug outside the flag): ChemistryEngine.parseStructureInput(<string>) reads a string that is only
// letters and ring digits (no branch, no '=', no aromatic) as a MOLECULAR FORMULA: 'CO' (distinct symbols), 'C1CCOC1' (a digit). The structure then has smiles "" and the 1H / 13C predictors return nothing.
// The candidate ledger passes a SMILES as a bare string, so it was exposed. Fixed in 1.4.1 under a flag; retired in 1.4.5 (always on, and a bare string is typed by parseStructureText).
const was = {h1: V12_CONFIG.useV140H1};
beforeAll(async () => { await initializeRDKit(); }, 60000);
afterAll(() => { V12_CONFIG.useV140H1 = was.h1; });

const fx = (id: string, formula: string, smiles: string, h1: {x: number; integration: number; multiplicity: string}[]): V121Fixture => ({
  id, description: 'Fulmer 2010 SI Table S7 shifts (CDCl3), see tests/fixtures/v140/h1Truth.json', targetSmiles: smiles, formula,
  h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: h1}, ir: {yAxis: 'transmittance percent', coverageCm1: [4000, 450], calibrated: true, peaks: [{x: 2970, y: 40}, {x: 1100, y: 20}]},
});
const bundleOf = (f: V121Fixture) => WorkbenchOrchestrator.prepareModeAEvidence(fixtureSpectra(f, {denseBaseline: true}), {}).bundle;

describe('which strings are read as formulas', () => {
  // v1.4.5 (edited with the planner's consent, 2026-12-21: the old assertions pinned the bug itself). A bare string with no type goes through parseStructureText: decidable -> read as decided, undecidable -> an error.
  it('a bare string is typed by parseStructureText: a ring SMILES keeps its SMILES (also for methanol-type ambiguity: CO is an error, not a guess); the object form never loses it; a branched / unsaturated / aromatic SMILES is fine either way', () => {
    for (const smi of ['C1CCOC1', 'C1CCCC1', 'OC1CCCCC1', 'NC1CCCCC1']) {
      expect(ChemistryEngine.parseStructureInput(smi).smiles, `string ${smi}`).toBe(smi);
      expect(ChemistryEngine.parseStructureInput({smiles: smi}).smiles, `object ${smi}`).toBe(smi);
    }
    const co = ChemistryEngine.parseStructureInput('CO');
    expect(co.parseFailed, 'string CO').toBe(true);
    expect(co.smiles, 'string CO').toBe('');
    expect(ChemistryEngine.parseStructureInput({smiles: 'CO'}).smiles, 'object CO').toBe('CO');
    for (const smi of ['CCO', 'CC(C)O', 'C=CCC', 'Cc1ccccc1', 'CC(=O)OCC']) expect(ChemistryEngine.parseStructureInput(smi).smiles, smi).toBe(smi);
  });
  it('the predictor itself is fine: given the SMILES it predicts THF (OCH2 / CH2) and methanol (CH3)', () => {
    const thf = NMRGraphPredictor.predict1HFromStructureGraph(ChemistryEngine.parseStructureInput({smiles: 'C1CCOC1'}), {solvent: 'CDCl3'}).environments;
    expect(thf.length).toBeGreaterThanOrEqual(2);
    expect(NMRGraphPredictor.predict1HFromStructureGraph(ChemistryEngine.parseStructureInput({smiles: 'CO'}), {solvent: 'CDCl3'}).environments.length).toBeGreaterThanOrEqual(1);
    expect(NMRGraphPredictor.predict1HFromStructureGraph(ChemistryEngine.parseStructureInput('C1CCOC1'), {solvent: 'CDCl3'}).environments.length).toBeGreaterThanOrEqual(2);   // v1.4.5: the bare string is typed (a ring SMILES), the old "no environments" bug is gone
  });
});

describe('the candidate ledger', () => {
  const THF = fx('THF', 'C4H8O', 'C1CCOC1', [{x: 3.76, integration: 4, multiplicity: 'm'}, {x: 1.85, integration: 4, multiplicity: 'm'}]);
  const MEOH = fx('MEOH', 'CH4O', 'CO', [{x: 3.49, integration: 3, multiplicity: 's'}]);
  const h1Score = (smi: string, f: V121Fixture) => scoreScientificEvidence(smi, bundleOf(f)).modalityScores['1H_NMR'] as number;
  // v1.4.5: the flag v140.parseFix is retired (always on): the ledger reads a candidate SMILES as a SMILES. The old flag-off half of this test (THF / methanol scored on an empty prediction) is removed.
  it('THF and methanol get 1H support from the ledger (the SMILES is never read as a formula)', () => {
    expect(h1Score('C1CCOC1', THF)).toBeGreaterThan(10); expect(h1Score('CO', MEOH)).toBeGreaterThan(10);
  });
  // Task 1 alone (the SMILES-vs-formula parse) changes nothing for a candidate the old path already parsed. The flag now ALSO switches on the task-3 additive rules, which move ethyl acetate's OCH2 (4.30 to 4.20,
  // pinned in v140Rules.test.ts), so this check uses toluene, which no additive rule touches (v140Rules: unrecognised / aromatic structures are left alone). The tolerance is unchanged.
  it('flag on or off, a candidate that was never affected scores the same (toluene)', () => {
    const f = fx('TOL', 'C7H8', 'Cc1ccccc1', [{x: 7.17, integration: 5, multiplicity: 'm'}, {x: 2.34, integration: 3, multiplicity: 's'}]);
    V12_CONFIG.useV140H1 = false; const off = scoreScientificEvidence('Cc1ccccc1', bundleOf(f)).totalScore;
    V12_CONFIG.useV140H1 = true; const on = scoreScientificEvidence('Cc1ccccc1', bundleOf(f)).totalScore;
    expect(on).toBeCloseTo(off, 9);
  });
});
