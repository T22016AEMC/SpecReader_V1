import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {capScored, h1ClassGap, topologyClasses} from '../../src/engines/enumeration/prefilter';
import {overlapSigns} from '../../src/engines/imageAuto/nmrSignals';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {ch2EnvelopeMembers, dtObservedPairs, splitPairLikely, splitSignalSurplus} from '../../src/engines/scientificEngines/diastereotopicReading';
import {observedVariants, quickH1Distance, shiftDistance} from '../../src/engines/scientificEngines/h1QuickMatch';
import {oddityOf} from '../../src/engines/scientificEngines/oddityPrior';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PeakObservationTable} from '../../src/components/PeakObservationTable';
import {canonNoStereo, fixtureSpectra} from '../helpers/v121Golden';

// v1.4.11. The 1H + IR tables below are HAND-WRITTEN from the values usually quoted for these compounds, not measured spectra: they check the rules, not the accuracy.
const flags = V12_CONFIG as {useV1411: boolean};
beforeAll(async () => { await initializeRDKit(); }, 60_000);
// lets the test worker answer its host between two long synchronous tests
afterEach(async () => { flags.useV1411 = true; await new Promise(r => setImmediate(r)); });

type H = [number, number, string];
type IR = [number, number, number?];
const BUDGET = {timeMs: 60_000, maxStates: 12_000_000};
const PGME: [H[], IR[]] = [[[3.92, 1, 'm'], [3.38, 3, 's'], [3.34, 1, 'dd'], [3.19, 1, 'dd'], [2.8, 1, 'br'], [1.13, 3, 'd']], [[3420.0, 20.0, 1], [2974.0, 20.0, 0], [2931.0, 25.0, 0], [2890.0, 25.0, 0], [2829.0, 40.0, 0], [1457.0, 35.0, 0], [1409.0, 55.0, 0], [1376.0, 35.0, 0], [1330.0, 60.0, 0], [1274.0, 65.0, 0], [1197.0, 35.0, 0], [1140.0, 25.0, 0], [1104.0, 5.0, 0], [1086.0, 10.0, 0], [1040.0, 40.0, 0], [962.0, 40.0, 0], [923.0, 45.0, 0], [842.0, 50.0, 0]]];
const CYCLOHEXANOL: [H[], IR[]] = [[[3.6, 1, 'm'], [2.1, 1, 'br'], [1.9, 2, 'm'], [1.73, 2, 'm'], [1.54, 1, 'm'], [1.22, 5, 'm']], [[3344.0, 12.0, 1], [2932.0, 3.0, 0], [2855.0, 8.0, 0], [2666.0, 80.0, 0], [1452.0, 20.0, 0], [1363.0, 35.0, 0], [1297.0, 50.0, 0], [1258.0, 55.0, 0], [1238.0, 55.0, 0], [1174.0, 60.0, 0], [1139.0, 45.0, 0], [1068.0, 8.0, 0], [1025.0, 35.0, 0], [968.0, 15.0, 0], [889.0, 40.0, 0], [844.0, 65.0, 0], [789.0, 70.0, 0], [657.0, 50.0, 0]]];
const obs = (h: H[]) => h.map(([position, relativeIntegral, multiplicity]) => ({position, relativeIntegral, multiplicity}));
async function analyse(h: H[], ir: IR[], extraInput: Record<string, unknown> = {}) {
  return executeSixStepAnalysis({spectra: fixtureSpectra({h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: h.map(([x, integration, multiplicity]) => ({x, integration, multiplicity: multiplicity === 'br' ? 'br s' : multiplicity, j: [], ...(multiplicity === 'br' ? {isBroad: true} : {})}))},
    ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, b]) => ({x, y, ...(b ? {isBroad: true} : {})}))}} as any, {denseBaseline: true}), extraInput} as any, BUDGET);
}
const rankIn = (r: Awaited<ReturnType<typeof analyse>>, smiles: string) => { const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === canonNoStereo(smiles)); return i < 0 ? 99 : i + 1; };

describe('v1.4.11: from the tables to the structure', () => {
  it('1-methoxy-2-propanol: the two H of the OCH2 are two signals; the formula is found as well', async () => { const r = await analyse(...PGME); expect(rankIn(r, 'COCC(C)O')).toBeLessThanOrEqual(5); }, 180_000);
  it('cyclohexanol: five CH2 whose H are spread over four multiplets', async () => { expect(rankIn(await analyse(...CYCLOHEXANOL, {molecularFormula: 'C6H12O'}), 'OC1CCCCC1')).toBe(1); }, 180_000);
  it('… and with the switch off it cannot be built even with its formula', async () => { flags.useV1411 = false; expect(rankIn(await analyse(...CYCLOHEXANOL, {molecularFormula: 'C6H12O'}), 'OC1CCCCC1')).toBe(99); }, 180_000);
});

describe('v1.4.11: which signals can be the two H of one CH2', () => {
  it('odd H counts on both sides, or two doublets', () => {
    expect(splitPairLikely('dd', 'dd', 1, 1)).toBe(true); expect(splitPairLikely('d', 'd', 2, 2)).toBe(true);
    expect(splitPairLikely('m', 'm', 2, 2)).toBe(false); expect(splitPairLikely('m', 'm', 1, 2)).toBe(false);
  });
  it('1-methoxy-2-propanol has a pair, two ordinary 2H multiplets (caprolactam) have none', () => {
    expect(dtObservedPairs(obs(PGME[0])).length).toBe(1);
    expect(dtObservedPairs(obs([[6.8, 1, 'br'], [3.21, 2, 'm'], [2.46, 2, 'm'], [1.7, 6, 'm']]))).toEqual([]);
  });
  it('the envelope of a ring needs two odd multiplets: cyclohexanol yes, cyclohexanone 4:4:2 no', () => {
    expect(splitSignalSurplus(obs(CYCLOHEXANOL[0]))).toBeGreaterThanOrEqual(3);
    expect(ch2EnvelopeMembers(obs([[2.3, 4, 't'], [1.9, 4, 'm'], [1.7, 2, 'm']]), [2, 2, 1])).toEqual([]);
  });
});

describe('v1.4.11: the list that is cut before the scoring', () => {
  it('a CH2 with two different H may stand for two signals, never more', () => {
    const t = topologyClasses('OC1CCCCC1', true)!;
    expect(t.hClasses).toBe(5); expect(t.dtClasses).toBe(3);
    expect(h1ClassGap(t, 6, 3)).toBe(0); expect(h1ClassGap(t, 6, 0)).toBe(-1); expect(h1ClassGap(t, 9, 6)).toBe(-1); expect(h1ClassGap(t, 4, 0)).toBe(1);
  });
  it('the distance of two hydrogen distributions', () => {
    expect(shiftDistance([{ppm: 1, h: 3}], [{ppm: 1, h: 6}])).toBe(0);
    expect(shiftDistance([{ppm: 1, h: 3}], [{ppm: 2, h: 3}])).toBeCloseTo(1, 9);
    expect(shiftDistance([{ppm: 1, h: 1}, {ppm: 3, h: 1}], [{ppm: 2, h: 2}])).toBeCloseTo(1, 9);
    expect(observedVariants([{position: 1, relativeIntegral: null, multiplicity: 's'}])).toBeNull();
  });
  it('the right molecule is closer than its isomers', () => {
    const o = observedVariants(obs(PGME[0]))!, d = (s: string) => quickH1Distance(s, o, 'CDCl3');
    expect(d('COCC(C)O')).toBeLessThan(d('CCCC(O)O')); expect(d('COCC(C)O')).toBeLessThan(d('CC(C)COO'));
  });
  it('nothing is lost: scored + deferred = the input', () => {
    const list = ['COCC(C)O', 'CCOCCO', 'CCCCOO', 'OCCCCO', 'CC(O)C(C)O', 'CCC(O)CO'], r = capScored(list, {h1: 5, h1Split: 1, h1Signals: obs(PGME[0]), c13: null}, 3);
    expect(r.scored).toHaveLength(3); expect(r.scored).toContain('COCC(C)O'); expect([...r.scored, ...r.deferred].sort()).toEqual([...list].sort());
  });
});

describe('v1.4.11: small rules', () => {
  it('a saturated bicycle costs a little, a single ring nothing', () => { expect(oddityOf('OC1CC2CCC1C2', []).penalty - oddityOf('OC1CCCCC1', []).penalty).toBe(3); });
  it('parts no spectrum can show or deny cost points: an epoxide without H, two rings held by short para bridges', () => {
    expect(oddityOf('CC1(c2ccc(O)cc2)OC1(C)c1ccc(O)cc1', []).penalty).toBe(4); expect(oddityOf('c1ccc(C2CO2)cc1', []).penalty).toBe(0); expect(oddityOf('CC1(C)CO1', []).penalty).toBe(0);
    expect(oddityOf('CC1=C(C)c2ccc(cc2)Oc2ccc1cc2', []).penalty).toBe(12); expect(oddityOf('Cc1ccc(Oc2ccc(C)cc2)cc1', []).penalty).toBe(0); expect(oddityOf('C1Cc2ccc(cc2)CCc2ccc1cc2', []).penalty).toBe(0);
  });
  it('signs of an overlap on automatic marks (display only)', () => {
    const s = (x: object) => ({multiplicity: 'm' as const, spacingsHz: [7, 7], integrationRaw: 2, lines: [{fwhm: 2}, {fwhm: 2}, {fwhm: 2}], ...x}) as Parameters<typeof overlapSigns>[0];
    expect(overlapSigns(s({}), 2)).toEqual([]);
    expect(overlapSigns(s({spacingsHz: [20, 15, 18]}), 2)).toEqual([{kind: 'WIDE', hz: 53}]);
    expect(overlapSigns(s({integrationRaw: 2.4}), 2)).toEqual([{kind: 'NOT_INTEGER', raw: 2.4}]);
    expect(overlapSigns(s({multiplicity: 't', integrationRaw: 2.4}), 2)).toEqual([]);
    expect(overlapSigns(s({multiplicity: null, spacingsHz: [], lines: [{fwhm: 20}], integrationRaw: 1}), 2)).toEqual([{kind: 'BROAD_LINE'}]);
  });
  it('the hint is shown on an automatic 1H mark only', () => {
    const html = (peak: object) => renderToStaticMarkup(createElement(PeakObservationTable, {spectrum: {peaks: [{id: 'a', x: 1.2, y: 50, integration: 5, multiplicity: 'm', ...peak}]} as any, modality: '1H_NMR', selectedId: null, onSelect() {}, onUpdate() {}, onDelete() {}}));
    const auto = {detectionSource: 'AUTO_IMAGE_DETECTION', provenance: 'AI_DETECTED'};
    expect(html({...auto, autoEstimate: {overlap: '範圍寬 60 Hz'}})).toContain('可能重疊：範圍寬 60 Hz');
    expect(html({...auto, autoEstimate: {}})).not.toContain('可能重疊');
    expect(html({...auto, manualEdited: true, userModified: true, autoEstimate: {overlap: '範圍寬 60 Hz'}})).not.toContain('可能重疊');
  });
});
