import {beforeAll, describe, expect, it} from 'vitest';
import {inferComposition} from '../../src/engines/composition/inferComposition';
import {activeRingTemplates, v147Active} from '../../src/engines/constraints/v147Gate';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {classifySignal, NO_IR} from '../../src/engines/constraints/shiftClasses';
import {createReasoningPlan} from '../../src/engines/reasoning/hypothesisGenerator';
import {repairVariants} from '../../src/engines/reasoning/inputRepair';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {oddityOf} from '../../src/engines/scientificEngines/oddityPrior';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {WorkbenchOrchestrator} from '../../src/engines/workbenchOrchestrator';
import {conclusionBullets} from '../../src/ui/conclusion';
import {parseMolecularWeight, weightStateText} from '../../src/ui/molecularWeightInput';
import {canonNoStereo, fixtureSpectra, SHAPE_BUDGET} from '../helpers/v121Golden';

beforeAll(async () => { await initializeRDKit(); }, 60_000);
type P = [number, number | null, string];
type B = [number, number, 'broad'?];
const spectraOf = (h1: P[], ir: B[], solvent = 'CDCl3'): any => fixtureSpectra({
  h1: {solvent, frequencyMHz: 400, peaks: h1.map(([x, integration, multiplicity]) => ({x, integration, multiplicity, j: []}))},
  ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, b]) => ({x, y, ...(b ? {isBroad: true} : {})}))},
} as any, {denseBaseline: true});
const run = (spectra: any, extraInput: any = {}) => executeSixStepAnalysis({spectra, extraInput}, {...SHAPE_BUDGET, maxStates: 1_500_000});
const rankOf = (r: any, smiles: string) => r.rankedCandidates.findIndex((c: any) => canonNoStereo(c.smiles) === canonNoStereo(smiles)) + 1;

// The user's own tables (IR strengths estimated).
const BPA = spectraOf([[9.17, 1, 's'], [6.98, 2, 'd'], [6.64, 2, 'd'], [1.53, 3, 's']], [[3356, 20, 'broad'], [2973, 45], [1613, 40], [1511, 10], [1448, 35], [1363, 55], [1297, 50], [1241, 12], [1181, 25], [831, 20]], 'DMSO-d6');
const HMMM = spectraOf([[5.10, 2, 's'], [3.34, 3, 's']], [[2942, 65], [2825, 65], [1560, 15], [1493, 20], [1387, 25], [1339, 40], [1096, 20], [1013, 30], [907, 65], [812, 65]]);
const CRESOL_WRONG = spectraOf([[7.13, 1, 'unresolved'], [6.79, 1, 'unresolved'], [6.66, 1, 'unresolved'], [5.09, 1, 'd'], [2.28, 3, 's']], [[3338, 20, 'broad'], [2917, 60], [1620, 40], [1599, 30], [1487, 25], [1277, 30], [1156, 15], [776, 15], [689, 25]]);
const DMF = spectraOf([[8.02, 1, 's'], [2.96, 3, 's'], [2.88, 3, 's']], [[2930, 50], [1675, 5], [1388, 25], [1092, 30], [659, 40]]);

describe('v1.4.7: molecular weight box', () => {
  it('reads plain numbers and says why it cannot read others', () => {
    expect(parseMolecularWeight('')).toEqual({value: undefined, problem: null});
    for (const [t, v] of [['228', 228], [' 228.29 ', 228.29], ['390 g/mol', 390], ['２２８', 228], ['228 Da', 228]] as const) expect(parseMolecularWeight(t).value).toBe(v);
    for (const t of ['C15H16O2', '約 228', '5', '99999', '-228']) { const r = parseMolecularWeight(t); expect(r.value).toBeUndefined(); expect(r.problem).toBeTruthy(); }
    expect(weightStateText('228', true)).toContain('不使用');
  });
  it('the card says the formula came from the weight', () => {
    expect(conclusionBullets({evidence: [], userFormula: null, userWeight: 228, candidateFormula: 'C15H16O2'}).at(-1)).toContain('分子量 228');
  });
});
describe('v1.4.7: molecular weight in the search', () => {
  it('bisphenol A and hexa(methoxymethyl)melamine are first with only the weight', async () => {
    expect(rankOf(await run(BPA, {molecularWeight: 228}), 'CC(C)(c1ccc(O)cc1)c1ccc(O)cc1')).toBe(1);
    expect(rankOf(await run(HMMM, {molecularWeight: 390}), 'COCN(COC)c1nc(N(COC)COC)nc(N(COC)COC)n1')).toBe(1);
  }, 120_000);
  it('the weight is ignored when a formula is typed', async () => {
    const r = await run(BPA, {molecularFormula: 'C15H16O2', molecularWeight: 100});
    expect(r.bundle.userMolecularWeight).toBeUndefined();
    expect(r.rankedCandidates.every(c => c.molecularFormula === 'C15H16O2')).toBe(true);
  }, 60_000);
  it('a weight no formula can have gives no structure and says so', async () => {
    const r = await run(BPA, {molecularWeight: 17});
    expect(r.rankedCandidates).toHaveLength(0);
    expect(r.generationStatus?.message).toContain('分子量');
  }, 60_000);
});
describe('v1.4.7: missing data', () => {
  it('1H without integrals: no invented structures, and the message names the signals', async () => {
    const r = await run(spectraOf([[7.2, null, 'm'], [2.3, null, 's']], [[1600, 40], [1495, 30], [729, 10]]));
    expect(r.rankedCandidates).toHaveLength(0);
    expect(r.generationStatus?.message).toContain('沒有積分');
  }, 60_000);
});
describe('v1.4.7: one wrong number in the 1H table', () => {
  it('m-cresol with one H too few and the OH written as a doublet is still found, and the assumption is told', async () => {
    const r = await run(CRESOL_WRONG, {molecularWeight: 108});
    expect(r.inputRepair?.text).toContain('積分');
    const n = rankOf(r, 'Cc1cccc(O)c1');
    expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(5);
    expect(r.inputSpectra?.['1H_NMR']?.peaks?.find(p => p.x === 7.13)?.integration).toBe(1);
  }, 120_000);
  it('every variant changes at most one integral', () => {
    for (const v of repairVariants({spectra: CRESOL_WRONG, extraInput: {}})) {
      const now = v.spectra['1H_NMR']!.peaks!, was = CRESOL_WRONG['1H_NMR'].peaks;
      expect(now.filter((p, i) => p.integration !== was[i].integration).length).toBeLessThanOrEqual(1);
    }
  });
});
describe('v1.4.7: amides without an N–H', () => {
  it('a low C=O with nothing to conjugate with is N evidence; DMF is found by its weight', async () => {
    const r = await run(DMF);
    expect(r.reasoningTrace?.nitrogenEvidence?.mode).toBe('EVIDENCE');
    expect(rankOf(r, 'CN(C)C=O')).toBeGreaterThan(0);
    expect(rankOf(await run(DMF, {molecularWeight: 73}), 'CN(C)C=O')).toBe(1);
  }, 60_000);
  it('an aryl ketone is not', () => {
    const p = WorkbenchOrchestrator.prepareModeAEvidence(spectraOf([[7.9, 2, 'd'], [7.55, 1, 't'], [7.45, 2, 't'], [2.6, 3, 's']], [[1685, 5], [1599, 40], [1360, 30], [1266, 15], [761, 20]]), {});
    expect(createReasoningPlan(p.bundle).nitrogenEvidence?.mode).toBe('NONE');
  });
  it('8.02 s is a formyl H only when the formula has N and O (or two O)', () => {
    const c = (els: string[], multiplicity = 's', oxygenCount = 1) => classifySignal({observationId: 'x', shiftPpm: 8.02, relativeIntegral: 1, multiplicity, broad: false, optional: false}, {solvent: 'CDCl3', formulaElements: new Set(els), nitrogenAllowed: true, ir: NO_IR, oxygenCount}).matches.map(m => m.classId);
    expect(c(['C', 'H', 'N', 'O'])).toContain('ALDEHYDE');
    expect(c(['C', 'H', 'O'])).not.toContain('ALDEHYDE');
    expect(c(['C', 'H', 'O'], 's', 2)).toContain('ALDEHYDE');
    expect(c(['C', 'H', 'N', 'O'], 'd')).not.toContain('ALDEHYDE');
  });
});
describe('v1.4.7: rare linkages', () => {
  it('ordinary molecules cost nothing', () => {
    for (const s of ['Cc1ccccc1', 'CC(C)(c1ccc(O)cc1)c1ccc(O)cc1', 'C=C(C)C(=O)OC', 'O=[N+]([O-])c1ccccc1', 'CN(C)C=O', 'c1ccncc1', 'c1c[nH]cn1', 'COCN(COC)c1nc(N(COC)COC)nc(N(COC)COC)n1', 'O=C1CCCCC1', 'CCOC(C)=O', 'N#Cc1ccccc1']) expect(oddityOf(s, []).penalty, s).toBe(0);
  });
  it('a ynol ether, a nitroso and a cyclobutadiene cost points; the band of the linkage cancels its cost', () => {
    for (const s of ['CC#COc1ccccc1', 'CN=O', 'C1=CC=C1']) expect(oddityOf(s, []).penalty, s).toBeGreaterThan(0);
    expect(oddityOf('C#Cc1ccccc1', []).penalty).toBeGreaterThan(0);
    expect(oddityOf('C#Cc1ccccc1', [2110]).penalty).toBe(0);
  });
});
describe('v1.4.7: total switch', () => {
  it('useV147 = false, or any older switch, turns every rule off', () => {
    const c = V12_CONFIG as {useV147: boolean; useV146: boolean};
    for (const k of ['useV147', 'useV146'] as const) {
      c[k] = false;
      try {
        expect(v147Active()).toBe(false);
        expect(activeRingTemplates()).toBe(V12_CONFIG.ringTemplates);
        const p = WorkbenchOrchestrator.prepareModeAEvidence(BPA, {molecularWeight: 228});
        const plan = createReasoningPlan(p.bundle);
        const r = inferComposition({bundle: p.bundle, observations: plan.observations, userFormula: null, nitrogen: plan.nitrogenEvidence});
        expect(plan.nitrogenEvidence?.mode).toBe('NONE');
        expect(new Set(r.hypotheses.map(h => h.counts.C)).size).toBeGreaterThan(1);
      } finally { c[k] = true; }
    }
    expect(v147Active()).toBe(true);
  });
});
