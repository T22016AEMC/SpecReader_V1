import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {ChemistryEngine} from '../../src/engines/chemistryEngine';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {activeForbiddenFragments} from '../../src/engines/constraints/forbiddenFragments';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {isCarbonylOvertone, missingXHBand, xhPoints} from '../../src/engines/scientificEngines/irMissingXH';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {initializeRDKit, matchesSMARTS} from '../../src/engines/scientificEngines/rdkitAdapter';
import {canonNoStereo, fixtureSpectra} from '../helpers/v121Golden';

// v1.4.10. The 1H + IR tables below are HAND-WRITTEN from the values usually quoted for these compounds, not measured spectra: they check the rules, not the accuracy.
const flags = V12_CONFIG as {useV1410: boolean};
beforeAll(async () => { await initializeRDKit(); }, 60_000);
afterEach(() => { flags.useV1410 = true; });

type H = [number, number, string];
type IR = [number, number, 1?];
const BUDGET = {timeMs: 60_000, maxStates: 12_000_000};
const spectraOf = (h: H[], ir: IR[]) => fixtureSpectra({h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: h.map(([x, integration, multiplicity]) => ({x, integration, multiplicity, j: [], ...(multiplicity === 'br s' ? {isBroad: true} : {})}))},
  ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, b]) => ({x, y, ...(b ? {isBroad: true} : {})}))}} as any, {denseBaseline: true});
async function analyse(h: H[], ir: IR[], extraInput: Record<string, unknown> = {}) { return executeSixStepAnalysis({spectra: spectraOf(h, ir), extraInput} as any, BUDGET); }
const rankIn = (r: Awaited<ReturnType<typeof analyse>>, smiles: string) => { const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === canonNoStereo(smiles)); return i < 0 ? 99 : i + 1; };

const CYCLOPENTANONE: [H[], IR[]] = [[[2.15, 4, 'm'], [1.96, 4, 'm']], [[3485, 85], [2967, 12], [2885, 40], [1745, 3], [1453, 40], [1406, 30], [1313, 75], [1272, 60], [1229, 70], [1150, 10], [1030, 70], [957, 45], [833, 45], [582, 40], [469, 50]]];
const ETHYL_LACTATE_LIKE: [H[], IR[]] = [[[4.24, 3, 'm'], [3.1, 1, 'br s'], [1.41, 3, 'd'], [1.30, 3, 't']], [[3450, 25, 1], [2985, 25], [2940, 40], [1737, 5], [1450, 40], [1375, 30], [1265, 25], [1215, 10], [1130, 8], [1045, 20], [1020, 30], [930, 60], [860, 60], [755, 70]]];
const DMAC: [H[], IR[]] = [[[3.02, 3, 's'], [2.94, 3, 's'], [2.09, 3, 's']], [[3500, 80], [2935, 40], [1647, 4], [1504, 30], [1449, 40], [1396, 8], [1359, 45], [1263, 25], [1187, 30], [1060, 60], [1035, 50], [1013, 30], [961, 65], [740, 75], [592, 40], [476, 50]]];

describe('v1.4.10: from the tables to the structure (nothing typed)', () => {
  it('cyclopentanone: C–C(=O)–C bands near 1150 no longer demand two O', async () => { expect(rankIn(await analyse(...CYCLOPENTANONE), 'O=C1CCCC1')).toBe(1); }, 120_000);
  it('ethyl lactate: one 3H multiplet holds the OCH2 and the CH–O', async () => { expect(rankIn(await analyse(...ETHYL_LACTATE_LIKE, {molecularFormula: 'C5H10O3'}), 'CCOC(=O)C(C)O')).toBe(1); }, 120_000);
  it('… and with the switch off it cannot be built even with its formula', async () => { flags.useV1410 = false; expect(rankIn(await analyse(...ETHYL_LACTATE_LIKE, {molecularFormula: 'C5H10O3'}), 'CCOC(=O)C(C)O')).toBe(99); }, 120_000);
  it('dimethylacetamide: two N–CH3 signals of one amide', async () => { expect(rankIn(await analyse(...DMAC, {molecularFormula: 'C4H9NO'}), 'CC(=O)N(C)C')).toBe(1); }, 120_000);
});

describe('v1.4.10: IR', () => {
  it('a strong band counts more than a ripple', async () => {
    const r = await analyse(...CYCLOPENTANONE, {molecularFormula: 'C5H8O'}), w = (x: number) => r.rankedCandidates[0].scientificScoreLedger!.entries.find(e => e.sourceModality === 'IR' && Math.abs(Number(e.evidenceId.split(':').pop()) - x) < 3)!.weight;
    expect(w(1745)).toBeGreaterThan(2.5 * w(1229));
  }, 120_000);
  const p = (x: number, y: number, isBroad = false) => ({id: String(x), x, y, isBroad}) as any;
  const list = [p(2960, 80), p(1715, 100), p(1450, 60), p(1370, 60), p(1200, 70), p(1100, 60), p(900, 30), p(750, 30)];
  it('no O–H / N–H band: said only when the region was looked at and the 1H shows no exchangeable signal', () => {
    expect(missingXHBand({peaks: list} as any, [])).toBe(true);
    expect(missingXHBand({peaks: [...list, p(3400, 70, true)]} as any, [])).toBe(false);
    expect(missingXHBand({peaks: list.filter(x => x.x !== 2960)} as any, [])).toBe(false);
    expect(missingXHBand({peaks: list.slice(0, 5)} as any, [])).toBe(false);
    expect(missingXHBand({peaks: list} as any, [{isBroad: true, x: 5} as any])).toBe(false);
    expect(xhPoints('CCO')).toBeGreaterThan(0); expect(xhPoints('CC(N)=O')).toBeGreaterThan(0); expect(xhPoints('CC(C)=O')).toBe(0); expect(xhPoints('CN1CCCC1=O')).toBe(0);
  });
  it('the weak C=O overtone near 3405 is no O–H', () => {
    const weak = p(3405, 15), strong = p(3405, 80);
    expect(isCarbonylOvertone(weak, [...list, weak])).toBe(true); expect(isCarbonylOvertone(strong, [...list, strong])).toBe(false);
    expect(missingXHBand({peaks: [...list, weak]} as any, [])).toBe(true);
  });
});

describe('v1.4.10: 1H shifts', () => {
  const shifts = (smiles: string) => (NMRGraphPredictor.predict1HFromStructureGraph(ChemistryEngine.parseStructureInput({smiles} as any), {solvent: 'CDCl3'} as any).environments as any[]).filter(e => !e.isExchangeable);
  it('ring CH2 and C–H two bonds from N or C=O lie where they are usually quoted', () => {
    const near = (smiles: string, h: number, ppm: number, tol = 0.2) => expect(Math.min(...shifts(smiles).filter(e => e.integration === h).map(e => Math.abs(e.shiftPpm - ppm))), `${smiles} ${ppm}`).toBeLessThanOrEqual(tol);
    near('O=C1CCCC1', 4, 1.96); near('O=C1CCCC1', 4, 2.15); near('O=C1CCCN1', 2, 2.13); near('CCN(CC)C(C)=O', 6, 1.14); near('C=C(C)C(=O)OC', 3, 1.94); near('CC(=O)CC(=O)OCC', 2, 3.44);
  });
  it('the truth table that was not used for the numbers does not get worse', () => {
    const truth = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/v140/h1Truth2.json'), 'utf8')).compounds as {smiles: string; signals: {ppm: number; nH: number}[]}[];
    const large = (on: boolean) => {
      flags.useV1410 = on;
      return truth.reduce((t, c) => { const e = c.smiles ? shifts(c.smiles) : []; return t + (e.length ? c.signals.filter(s => typeof s.ppm === 'number' && Math.min(...e.map(x => Math.abs(x.shiftPpm - s.ppm) + (x.integration === s.nH ? 0 : .5))) > .25).length : 0); }, 0);
    };
    expect(large(true)).toBeLessThan(large(false));
  });
});

describe('v1.4.10: a short bridge over any six-membered aromatic ring is refused', () => {
  const hit = (smiles: string) => activeForbiddenFragments().some(f => matchesSMARTS(smiles, f.smarts) === true);
  it('triazine cage yes; ordinary triazines, naphthalene, quinoline, carbazole no', () => {
    expect(hit('COC12OCc3nc1nc2n3')).toBe(true); expect(hit('CC1(C)c2ccc(cc2)Oc2ccc1cc2')).toBe(true);
    for (const s of ['COCN(COC)c1nc(N(COC)COC)nc(N(COC)COC)n1', 'c1ccc2ccccc2c1', 'c1ccc2ncccc2c1', 'c1ccc2c(c1)[nH]c1ccccc12', 'c1ccc2cc3ccccc3cc2c1', 'c1cc2ccc3cccc4ccc(c1)c2c34', 'O=C1c2ccccc2C(=O)c2ccccc21', 'CC(C)(c1ccc(O)cc1)c1ccc(O)cc1', 'Cc1ccc(Oc2ccc(C)cc2)cc1']) expect(hit(s), s).toBe(false);
  });
});
