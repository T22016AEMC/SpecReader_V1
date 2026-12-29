import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {irAldehydeContext} from '../../src/engines/constraints/v12Evidence';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {canonNoStereo, fixtureSpectra} from '../helpers/v121Golden';

// v1.4.12: the tables as the PAGE hands them over. Two marks that the test fixtures add and the page never sets hid two faults: `isBroad` on a signal labelled br s, and the declaration that the IR covers its whole range.
// The 1H + IR tables are HAND-WRITTEN from the values usually quoted for these compounds, not measured spectra (same as v1411Rules.test.ts).
const flags = V12_CONFIG as {useV1412: boolean};
beforeAll(async () => { await initializeRDKit(); }, 60_000);
afterEach(async () => { flags.useV1412 = true; await new Promise(r => setImmediate(r)); });

type H = [number, number, string];
type IR = [number, number, number?];
const BUDGET = {timeMs: 60_000, maxStates: 12_000_000};
const PGME: [H[], IR[]] = [[[3.92, 1, 'm'], [3.38, 3, 's'], [3.34, 1, 'dd'], [3.19, 1, 'dd'], [2.8, 1, 'br'], [1.13, 3, 'd']], [[3420.0, 20.0, 1], [2974.0, 20.0, 0], [2931.0, 25.0, 0], [2890.0, 25.0, 0], [2829.0, 40.0, 0], [1457.0, 35.0, 0], [1409.0, 55.0, 0], [1376.0, 35.0, 0], [1330.0, 60.0, 0], [1274.0, 65.0, 0], [1197.0, 35.0, 0], [1140.0, 25.0, 0], [1104.0, 5.0, 0], [1086.0, 10.0, 0], [1040.0, 40.0, 0], [962.0, 40.0, 0], [923.0, 45.0, 0], [842.0, 50.0, 0]]];
const CYCLOHEXANOL: [H[], IR[]] = [[[3.6, 1, 'm'], [2.1, 1, 'br'], [1.9, 2, 'm'], [1.73, 2, 'm'], [1.54, 1, 'm'], [1.22, 5, 'm']], [[3344.0, 12.0, 1], [2932.0, 3.0, 0], [2855.0, 8.0, 0], [2666.0, 80.0, 0], [1452.0, 20.0, 0], [1363.0, 35.0, 0], [1297.0, 50.0, 0], [1258.0, 55.0, 0], [1238.0, 55.0, 0], [1174.0, 60.0, 0], [1139.0, 45.0, 0], [1068.0, 8.0, 0], [1025.0, 35.0, 0], [968.0, 15.0, 0], [889.0, 40.0, 0], [844.0, 65.0, 0], [789.0, 70.0, 0], [657.0, 50.0, 0]]];
async function likeThePage([h, ir]: [H[], IR[]], extraInput: Record<string, unknown> = {}) {
  const spectra = fixtureSpectra({h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: h.map(([x, integration, multiplicity]) => ({x, integration, multiplicity: multiplicity === 'br' ? 'br s' : multiplicity, j: []}))},
    ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, b]) => ({x, y, ...(b ? {isBroad: true} : {})}))}} as any, {denseBaseline: true}) as any;
  spectra.IR.observationCoverage = 'PARTIAL';
  return executeSixStepAnalysis({spectra, extraInput} as any, BUDGET);
}
const rankIn = (r: Awaited<ReturnType<typeof likeThePage>>, smiles: string) => { const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === canonNoStereo(smiles)); return i < 0 ? 99 : i + 1; };

describe('v1.4.12: a signal labelled br s is a broad signal', () => {
  it('1-methoxy-2-propanol, nothing typed', async () => { expect(rankIn(await likeThePage(PGME), 'COCC(C)O')).toBeLessThanOrEqual(5); }, 180_000);
  it('cyclohexanol, nothing typed', async () => { expect(rankIn(await likeThePage(CYCLOHEXANOL), 'OC1CCCCC1')).toBeLessThanOrEqual(5); }, 180_000);
  it('with the switch off the OH is read as a C-H and the formula cannot be built', async () => { flags.useV1412 = false; expect(rankIn(await likeThePage(CYCLOHEXANOL, {molecularFormula: 'C6H12O'}), 'OC1CCCCC1')).toBe(99); }, 180_000);
});

describe('v1.4.12: a strong ester C=O band counts without a declared complete range', () => {
  const o = (value: number, relativeIntensity: number) => ({id: `IR:${value}`, signalId: `IR:${value}`, modality: 'IR', value, relativeIntensity, optional: false}) as any;
  const state = (list: any[], covered: boolean) => irAldehydeContext(list, covered).esterCarbonyl;
  it('present: STRONG either way; an alkene band next to it keeps the question open', () => {
    expect(state([o(1737, 100), o(1240, 90)], false)).toBe('STRONG'); expect(state([o(1737, 100), o(1240, 90)], true)).toBe('STRONG');
    expect(state([o(1737, 100), o(1650, 40)], false)).toBe('UNKNOWN');
  });
  it('absent: only a covered range may say so', () => { expect(state([o(1240, 100)], true)).toBe('ABSENT'); expect(state([o(1240, 100)], false)).toBe('UNKNOWN'); });
  it('switch off: 1.4.11', () => { flags.useV1412 = false; expect(state([o(1737, 100)], false)).toBe('UNKNOWN'); });
});
