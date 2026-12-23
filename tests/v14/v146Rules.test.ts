import {v146Active} from '../../src/engines/constraints/v146Gate';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {beforeAll, describe, expect, it} from 'vitest';
import {valenceBondSum} from '../../src/engines/aromaticValence';
import {ChemicalGraphValidator} from '../../src/engines/candidateGeneration/graphValidator';
import {ChemistryEngine} from '../../src/engines/chemistryEngine';
import {classifySignal, NO_IR} from '../../src/engines/constraints/shiftClasses';
import {activeForbiddenFragments} from '../../src/engines/constraints/forbiddenFragments';
import {prepareIR} from '../../src/engines/scientificEngines/irSignalProcessing';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {initializeRDKit, matchesSMARTS} from '../../src/engines/scientificEngines/rdkitAdapter';

beforeAll(async () => { await initializeRDKit(); }, 60_000);
const shifts = (smiles: string) => (NMRGraphPredictor.predict1HFromStructureGraph(ChemistryEngine.parseStructureInput({smiles} as any), {solvent: 'CDCl3'} as any).environments as any[]).map(e => e.shiftPpm).sort((a, b) => b - a);

describe('v1.4.6 A1: aromatic valence', () => {
  const RINGS = ['c1ccccc1', 'c1ccc2ccccc2c1', 'c1ccc2cc3ccccc3cc2c1', 'c1ccc2c(c1)ccc1ccccc12', 'c1ccc2ncccc2c1', 'c1ccoc1', 'c1ccsc1', 'c1cc[nH]c1', 'Cn1cccc1', 'c1ccc2[nH]ccc2c1', 'c1ccc2occc2c1', 'c1ccc2sccc2c1', 'c1ccc2c(c1)[nH]c1ccccc12', 'O=c1ccc2ccccc2o1', 'c1c[nH]cn1', 'O=Cc1ccc2ccccc2c1'];
  for (const s of RINGS) it(`${s} is not rejected`, () => { expect((ChemicalGraphValidator as any).validateCandidateSmiles(s).valid).toBe(true); });
  it('a real five-valent carbon is still counted as five', () => { expect(valenceBondSum('C', [2, 2, 1], 0)).toBe(5); expect(valenceBondSum('C', [1.5, 1.5, 1], 1) + 1).toBe(5); });
});
describe('v1.4.6 A2: fused-ring shifts', () => {
  it('naphthalene has two different shifts and the two naphthaldehydes differ', () => {
    expect(new Set(shifts('c1ccc2ccccc2c1'))).toEqual(new Set([7.84, 7.48]));
    expect(shifts('O=Cc1cccc2ccccc12')).not.toEqual(shifts('O=Cc1ccc2ccccc2c1'));
    expect(shifts('O=Cc1cccc2ccccc12')[1]).toBeGreaterThan(8.8);
  });
  it('biphenyl is read as two benzene rings, not one twelve-membered ring', () => { expect(new Set(shifts('c1ccc(-c2ccccc2)cc1')).size).toBe(3); });
});
describe('v1.4.6 A3: peri H', () => {
  const ctx = {solvent: 'CDCl3', formulaElements: new Set(['C', 'H', 'O']), nitrogenAllowed: false, ir: NO_IR};
  const classes = (shiftPpm: number, multiplicity: string) => classifySignal({observationId: 'x', shiftPpm, relativeIntegral: 1, multiplicity, broad: false, optional: false}, ctx).matches.map(m => m.classId);
  it('9.26 d may be aromatic, 9.26 s may not', () => { expect(classes(9.26, 'd')).toContain('ARO_CH'); expect(classes(9.26, 's')).not.toContain('ARO_CH'); });
});
describe('v1.4.6 B1: IR marks without a traced curve', () => {
  it('have an unknown intensity instead of all being strong', () => {
    const s: any = {modality: 'IR', sourceType: 'IMAGE_EXPERIMENTAL', digitizedFromImage: true, points: [], peaks: [{id: 'a', x: 1700, y: 65}, {id: 'b', x: 1200, y: 65}], imageCalibration: {source: 'USER_CALIBRATED'}, yUnit: ''};
    expect(prepareIR(s).peaks.map((p: any) => p.intensityKnown)).toEqual([false, false]);
  });
});
describe('v1.4.6: one-atom peri bridge', () => {
  const smarts = activeForbiddenFragments().find(f => f.id === 'PERI_BRIDGE_1')!.smarts;
  it('hits the four-membered ring, not acenaphthene or naphthalene', () => {
    expect(matchesSMARTS('O=CC1(O)c2cccc3cccc1c23', smarts)).toBe(true);
    for (const s of ['c1cc2c3c(cccc3c1)CC2', 'c1ccc2ccccc2c1', 'O=Cc1cccc2ccccc12']) expect(matchesSMARTS(s, smarts)).toBe(false);
  });
});
describe('v1.4.6: total switch', () => {
  it('useV146 = false gives the v1.4.5 behaviour back; so does any older switch', () => {
    const c = V12_CONFIG as {useV146: boolean; useV143Select: boolean};
    for (const k of ['useV146', 'useV143Select'] as const) {
      c[k] = false;
      try {
        expect(v146Active()).toBe(false);
        expect(valenceBondSum('C', [1.5, 1.5, 1.5], 0)).toBe(5);
        expect(new Set(shifts('c1ccc2ccccc2c1'))).toEqual(new Set([7.45]));
        expect(activeForbiddenFragments().some(f => f.id === 'PERI_BRIDGE_1')).toBe(false);
      } finally { c[k] = true; }
    }
    expect(v146Active()).toBe(true);
  });
});
