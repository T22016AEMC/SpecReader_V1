import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {ChemistryEngine, StructureParserAdapter} from '../../src/engines/chemistryEngine';
import {scoreComposition} from '../../src/engines/composition/compositionScoring';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {quickC13Distance} from '../../src/engines/enumeration/c13QuickMatch';
import {traceNmrPixels} from '../../src/engines/imageAuto/nmrTrace';
import {analyzeNmrCurve} from '../../src/engines/imageAuto/nmrSignals';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {matchC13} from '../../src/engines/scientificEngines/c13Matching';
import {lookupC13} from '../../src/engines/scientificEngines/c13Lookup';
import {c13SphereCodes} from '../../src/engines/scientificEngines/c13SphereCode';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {SpectrumParser} from '../../src/engines/spectrumParser';
import {spectrum} from '../fixtures';
import {canonNoStereo, fixtureSpectra} from '../helpers/v121Golden';

// v1.5.0: 13C. The tables are HAND-WRITTEN from the values usually quoted for these compounds, not measured spectra.
const flags = V12_CONFIG as {useV1500: boolean};
beforeAll(async () => { await initializeRDKit(); }, 60_000);
afterEach(async () => { flags.useV1500 = true; await new Promise(r => setImmediate(r)); });
const graph = (s: string) => StructureParserAdapter.parseSmilesGraph(s).graph!;
const predicted = (s: string) => NMRGraphPredictor.predict13CFromStructureGraph(ChemistryEngine.parseStructureInput({smiles: s}) as never).environments;
const total = (observed: number[], smiles: string) => {
  const m = matchC13(observed.map(ppm => ({ppm})), predicted(smiles)), w = V12_CONFIG.c13Match.weight;
  return (m.values.reduce((a, b) => a + b * w, 0) + m.missing.reduce((a, x) => a + x.value * x.weight, 0)) / (m.values.length * w + m.missing.reduce((a, x) => a + x.weight, 0));
};

describe('the code of a carbon environment', () => {
  it('does not depend on the order in which the molecule is written', () => {
    const codes = (smiles: string) => { const g = graph(smiles), c = c13SphereCodes(g); return g.atoms.filter(x => x.element === 'C').map(x => c(x.index).join()).sort(); };
    const a = codes('CC(=O)Oc1ccccc1C(=O)O'); expect(codes('OC(=O)c1ccccc1OC(C)=O')).toEqual(a); expect(codes('c1(OC(=O)C)ccccc1C(O)=O')).toEqual(a); expect(new Set(a).size).toBe(9);
  });
  it('equivalent carbons get one code, ring size and the para substituent change it', () => {
    const c = c13SphereCodes(graph('Cc1ccccc1')); expect(c(2)).toEqual(c(6)); expect(c(2)).not.toEqual(c(3));
    expect(c13SphereCodes(graph('C1CC1'))(0)[0]).not.toBe(c13SphereCodes(graph('C1CCCC1'))(0)[0]);
    const at = (s: string) => c13SphereCodes(graph(s))(1); expect(at('Cc1ccc(O)cc1')[5]).not.toBe(at('Cc1ccc(C)cc1')[5]); expect(at('Cc1ccc(O)cc1')[4]).toBe(at('Cc1ccc(C)cc1')[4]);
  });
});

describe('the shift table', () => {
  it('gives the usual values within 3 ppm for every kind of carbon', () => {
    const near = (s: string, atom: number, ppm: number) => { const r = lookupC13(graph(s))(atom)!; expect(Math.abs(r.ppm - ppm), `${s} atom ${atom}: ${r.ppm}`).toBeLessThan(3); expect(r.sigma).toBeGreaterThan(0); };
    near('CCOC(C)=O', 0, 14.2); near('CCOC(C)=O', 1, 60.4); near('CCOC(C)=O', 3, 171.1); near('CC(C)=O', 1, 206.9); near('CC#N', 1, 116.4); near('c1ccccc1', 0, 128.4); near('COc1ccccc1', 2, 159.6);
    near('c1ccc2ccccc2c1', 3, 133.5); near('C=Cc1ccccc1', 0, 113.8); near('CN(C)C=O', 3, 162.6); near('C1CCCCC1', 0, 27.0); near('CC(C)(c1ccc(O)cc1)c1ccc(O)cc1', 1, 41.7);
  });
  it('an unusual surrounding comes with a wide error', () => { expect(lookupC13(graph('CCCCO'))(3)!.sigma).toBeLessThan(lookupC13(graph('FC(Br)(I)C#P'))(1)?.sigma ?? 99); });
  it('the predictor uses it; switched off it is the old one', () => {
    const co = (s: string) => Math.max(...predicted(s).map(e => e.shiftPpm)); expect(Math.abs(co('O=C1CCCO1') - 178)).toBeLessThan(2);
    const now = predicted('CC(C)(c1ccc(O)cc1)c1ccc(O)cc1').map(e => e.shiftPpm); flags.useV1500 = false; const old = predicted('CC(C)(c1ccc(O)cc1)c1ccc(O)cc1').map(e => e.shiftPpm); expect(old).not.toEqual(now); expect(old.length).toBe(now.length);
  });
  it('carries the notice of its source', () => { const head = readFileSync('src/engines/scientificEngines/c13Table.ts', 'utf8').slice(0, 1500); expect(head).toContain('Contains information from nmrshiftdb2 (www.nmrshiftdb.org), which is made available here under the nmrshiftdb2 Database License'); expect(head).toContain('derivative database'); });
});

describe('two-way comparison', () => {
  const env = (shiftPpm: number, deptType = 'CH', uncertaintyPpm = 1) => ({shiftPpm, deptType, uncertaintyPpm});
  it('a carbon without a line and a line without a carbon both cost', () => {
    const fit = matchC13([{ppm: 20}, {ppm: 60}], [env(20), env(60)]), less = matchC13([{ppm: 20}, {ppm: 60}], [env(20)]), more = matchC13([{ppm: 20}, {ppm: 60}], [env(20), env(60), env(130)]);
    expect(Math.min(...fit.values)).toBeGreaterThan(.8); expect(fit.missing).toEqual([]); expect(less.values[1]).toBe(0); expect(more.missing).toHaveLength(1); expect(more.missing[0].value).toBeLessThan(.01);
  });
  it('a missing carbon without H costs less; a carbon next to a line may share it', () => {
    const q = matchC13([{ppm: 20}], [env(20), env(130, 'C')]).missing[0], h = matchC13([{ppm: 20}], [env(20), env(130)]).missing[0]; expect(q.weight).toBeLessThan(h.weight);
    expect(matchC13([{ppm: 128.5}], [env(128.5), env(128.9)]).missing[0].value).toBeGreaterThan(.4); // .6 until v1.5.1 (c13Match151.shared)
  });
  it('a vague prediction is worth less than a sharp one that fits equally well', () => { expect(matchC13([{ppm: 60}], [env(60, 'CH', 8)]).values[0]).toBeLessThan(matchC13([{ppm: 60}], [env(60, 'CH', 1)]).values[0]); });
  it.each([
    ['ethyl acetate / methyl propionate', 'CCOC(C)=O', 'CCC(=O)OC', [171.1, 60.4, 21.0, 14.2], [174.9, 51.5, 27.5, 9.2]],
    ['p-cresol / anisole', 'Cc1ccc(O)cc1', 'COc1ccccc1', [153.0, 130.0, 129.9, 115.1, 20.5], [159.6, 129.5, 120.7, 114.0, 55.1]],
    ['3-picoline / 4-picoline', 'Cc1cccnc1', 'Cc1ccncc1', [150.1, 147.1, 136.2, 132.8, 123.1, 18.4], [149.8, 147.0, 124.7, 20.9]],
    ['2-butanone / butanal', 'CCC(C)=O', 'CCCC=O', [209.3, 36.9, 29.4, 7.9], [202.7, 45.7, 15.7, 13.7]],
    ['t-butanol / 1-butanol', 'CC(C)(C)O', 'CCCCO', [69.1, 31.2], [62.6, 34.9, 19.0, 13.9]],
    ['1-octene / vinylcyclohexane', 'CCCCCCC=C', 'C=CC1CCCCC1', [139.2, 114.1, 33.9, 31.8, 29.0, 28.9, 22.7, 14.1], [144.9, 111.9, 41.9, 32.6, 26.3, 26.1]],
    ['acetophenone / 4-methylbenzaldehyde', 'CC(=O)c1ccccc1', 'Cc1ccc(C=O)cc1', [198.1, 137.1, 133.1, 128.5, 128.3, 26.6], [191.9, 145.5, 134.2, 129.8, 129.7, 21.8]],
  ] as [string, string, string, number[], number[]][])('%s: each line list prefers its own compound', (_n, a, b, la, lb) => {
    expect(total(la, a)).toBeGreaterThan(total(la, b) + .1); expect(total(lb, b)).toBeGreaterThan(total(lb, a) + .1);
    expect(quickC13Distance(a, la)).toBeLessThan(quickC13Distance(b, la)); expect(quickC13Distance(b, lb)).toBeLessThan(quickC13Distance(a, lb));
  });
});

describe('formula and whole analysis', () => {
  const ctx = {nmr: {c13: {count: 6, observationIds: [], optionalCount: 0, complete: false, deptHydrogenMin: null, deptIds: [], carbonylIds: [], heteroSp3Ids: [], aromaticIds: [], nitrileIds: []}, h1: null, elementEvidence: [], limitations: []}, isotopes: {}, features: [], elementEvidence: []} as any;
  it('more carbons than lines is symmetry, not a fault (switch off: a deduction per carbon)', () => {
    const s = (C: number) => scoreComposition({C, H: 16, O: 2}, 0, null, ctx, false).score, off = () => { flags.useV1500 = false; const d = s(10) - s(15); flags.useV1500 = true; return d; };
    expect(off()).toBeGreaterThan(s(10) - s(15) + 1);
  });
  type H = [number, number, string];
  const run = async (h: H[], ir: [number, number, number?][], c: number[]) => {
    const sp = fixtureSpectra({h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: h.map(([x, integration, multiplicity]) => ({x, integration, multiplicity, j: []}))}, ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, b]) => ({x, y, ...(b ? {isBroad: true} : {})}))}} as any, {denseBaseline: true}) as any;
    sp.IR.observationCoverage = 'PARTIAL';
    sp['13C_NMR'] = {...spectrum('13C_NMR', c.map((x, i) => ({id: `13C-${i}`, manualPeak: true, x, y: 50})) as any), nmrSolvent: 'CDCl3', spectrometerFrequencyMHz: 100};
    return executeSixStepAnalysis({spectra: sp, extraInput: {}} as any, {timeMs: 60_000, maxStates: 12_000_000});
  };
  const rank = (r: Awaited<ReturnType<typeof run>>, s: string) => r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === canonNoStereo(s)) + 1;
  it('bisphenol A is first and clearly ahead, without formula or mass', async () => {
    const r = await run([[9.2, 2, 'br s'], [6.98, 4, 'd'], [6.64, 4, 'd'], [1.53, 6, 's']], [[3350, 60, 1], [3030, 85], [2970, 70], [1610, 60], [1600, 60], [1510, 15], [1440, 50], [1360, 60], [1240, 15], [1220, 20], [1175, 15], [1085, 70], [1010, 75], [825, 25], [565, 60]], [154.9, 141.1, 127.3, 114.5, 41.0, 30.8]);
    expect(rank(r, 'CC(C)(c1ccc(O)cc1)c1ccc(O)cc1')).toBe(1);
    expect(r.rankedCandidates[0].scoreBreakdown!.totalScore - r.rankedCandidates[1].scoreBreakdown!.totalScore).toBeGreaterThan(10);
  }, 240_000);
  it('ethyl acetoacetate', async () => {
    expect(rank(await run([[4.19, 2, 'q'], [3.45, 2, 's'], [2.27, 3, 's'], [1.28, 3, 't']], [[2985, 60], [1743, 5], [1719, 8], [1368, 40], [1317, 30], [1263, 25], [1152, 20], [1040, 30]], [200.7, 167.2, 61.3, 50.1, 30.1, 14.1]), 'CCOC(=O)CC(C)=O')).toBe(1);
  }, 240_000);
});

describe('13C pictures', () => {
  const W = 700, H = 300, frame = {left: 40, right: 660, top: 20, bottom: 260};
  const picture = (px: number[], noise = 0) => {
    const data = new Uint8ClampedArray(W * H * 4).fill(255), dot = (x: number, y: number) => { const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; };
    for (let x = 40; x <= 660; x++) { dot(x, 20); dot(x, 260); dot(x, 250 - (noise && x % 7 === 3 ? noise : 0)); } for (let y = 20; y <= 260; y++) { dot(40, y); dot(660, y); }
    px.forEach((x, i) => { for (let y = 60 + 25 * i; y <= 250; y++) dot(x, y); }); return {width: W, height: H, data};
  };
  const ppmAt = (px: number) => (650 - px) * .4;
  it('every line becomes one signal at its place, the noise none', () => {
    const lines = [150, 263, 402, 590], r = analyzeNmrCurve(traceNmrPixels(picture(lines, 3) as any, frame).curve, {ppmAt}), kept = SpectrumParser.c13ImageSignals(r);
    expect(kept.map(s => Math.round(s.centerPx - .5))).toEqual(lines); expect(kept.every(s => s.multiplicity === null && s.integration === null)).toBe(true);
  });
});
