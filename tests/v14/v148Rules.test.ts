import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {azineCandidates, splits} from '../../src/engines/composition/azineCandidates';
import {assessNitrogenEvidence} from '../../src/engines/composition/nitrogenEvidence';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {groupedMatch} from '../../src/engines/scientificEngines/h1GroupedMatch';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {buildAutoCalibration} from '../../src/engines/imageAuto/calibrate';
import {analyzeSpectrumImage} from '../../src/engines/imageAuto/pipeline';
import {canonNoStereo, fixtureSpectra, SHAPE_BUDGET} from '../helpers/v121Golden';

beforeAll(async () => { await initializeRDKit(); }, 60_000);
const flags = V12_CONFIG as {useV148: boolean};
afterEach(() => { flags.useV148 = true; });

type H = [number, number, string];
type Ir = [number, number, boolean?];
async function rank(smiles: string, solvent: string, h: H[], ir: Ir[]): Promise<number | null> {
  const spectra = fixtureSpectra({h1: {solvent, frequencyMHz: 400, peaks: h.map(([x, integration, multiplicity]) => ({x, integration, multiplicity, j: []}))},
    ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, isBroad]) => ({x, y, ...(isBroad ? {isBroad: true} : {})}))}} as any, {denseBaseline: true});
  const r = await executeSixStepAnalysis({spectra, extraInput: {}} as any, {...SHAPE_BUDGET, maxStates: 2_500_000});
  const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === canonNoStereo(smiles));
  return i < 0 ? null : i + 1;
}
/** The band table of the user's sample (2026-12-23), strengths read off the picture. */
const MELAMINE_IR: Ir[] = [[2947, 71], [2846, 83], [3000, 81], [1557, 10], [1488, 35], [1443, 56], [1392, 29], [1339, 70], [1312, 77], [1184, 67], [1256, 77], [1165, 76], [1088, 30], [1016, 49], [918, 49], [894, 78], [868, 78], [810, 77], [638, 83], [958, 80]];

describe('v1.4.8: triazines without ring H, no formula and no weight typed', () => {
  const cases: [string, string, H[], Ir[]][] = [
    ['hexakis(methoxymethyl)melamine', 'COCN(COC)c1nc(N(COC)COC)nc(N(COC)COC)n1', [[5.10, 2, 's'], [3.34, 3, 's']], MELAMINE_IR],
    ['trimethyl cyanurate', 'COc1nc(OC)nc(OC)n1', [[4.01, 9, 's']], [[2960, 60], [1590, 12], [1500, 30], [1470, 35], [1380, 20], [1130, 40], [815, 40]]],
    ['triethyl cyanurate', 'CCOc1nc(OCC)nc(OCC)n1', [[4.45, 2, 'q'], [1.42, 3, 't']], [[2985, 55], [1570, 8], [1500, 40], [1420, 25], [1330, 30], [1130, 45], [820, 45]]],
    ['hexaethylmelamine', 'CCN(CC)c1nc(N(CC)CC)nc(N(CC)CC)n1', [[3.53, 2, 'q'], [1.13, 3, 't']], [[2970, 50], [1535, 8], [1490, 30], [1430, 35], [1300, 40], [1080, 60], [810, 50]]],
    ['trimorpholinotriazine', 'C1COCCN1c1nc(N2CCOCC2)nc(N2CCOCC2)n1', [[3.75, 1, 't'], [3.65, 1, 't']], [[2960, 55], [2850, 55], [1540, 8], [1485, 25], [1435, 35], [1115, 35], [1010, 50], [805, 50]]],
  ];
  for (const [name, smiles, h, ir] of cases) it(`${name} is in the top 5`, async () => { expect(await rank(smiles, 'CDCl3', h, ir)).toBeLessThanOrEqual(5); }, 60_000);
  it('useV148 = false: the melamine is not found (the 1.4.7 result)', async () => { flags.useV148 = false; expect(await rank(cases[0][1], 'CDCl3', cases[0][2], cases[0][3])).toBeNull(); }, 60_000);

  const evidence = (h: number[], ir: Ir[]) => assessNitrogenEvidence({spectra: {}, userFormula: null, observations: [
    ...h.map((value, i) => ({id: `h${i}`, modality: '1H_NMR', value, optional: false, shape: 'SHARP', multiplicity: 's', jHz: [], relativeIntegral: 1, relativeIntensity: null, metadata: {}})),
    ...ir.map(([value, y], i) => ({id: `i${i}`, modality: 'IR', value, optional: false, shape: 'SHARP', multiplicity: null, jHz: [], relativeIntegral: null, relativeIntensity: 100 - y, metadata: {}}))] as any}).azine;
  it('needs the strongest band at 1530–1590, a second ring band and ~810, no strong C=O, no aromatic H', () => {
    expect(evidence([5.1, 3.34], MELAMINE_IR)).toBe(true);
    expect(evidence([7.2, 3.34], MELAMINE_IR)).toBeUndefined();
    expect(evidence([5.1, 3.34], [...MELAMINE_IR, [1720, 20]])).toBeUndefined();
    expect(evidence([5.1, 3.34], MELAMINE_IR.filter(p => p[0] !== 810))).toBeUndefined();
    expect(evidence([5.1, 3.34], [...MELAMINE_IR.filter(p => p[0] !== 1557), [1557, 45]])).toBeUndefined();
  });
  it('the built molecules agree with the integrals', () => {
    const c = azineCandidates([2, 3], false);
    expect(c.find(x => x.counts.C === 15 && x.counts.N === 6 && x.counts.O === 6)).toMatchObject({k: 6, counts: {H: 30}});
    for (const x of c) expect(x.counts.H! % 5).toBe(0);
    expect(splits([6, 4, 2], [6, 6])).toBe(true);
    expect(splits([6, 4, 2], [7, 5])).toBe(false);
    expect(azineCandidates([], false)).toEqual([]);
  });
});

describe('v1.4.8: other samples the user measured, no formula and no weight typed', () => {
  it('2-naphthaldehyde: overlapped ring H (3H + 3H)', async () => {
    const bands = [2722, 3366, 480, 606, 630, 744, 775, 831, 870, 911, 966, 1008, 1022, 1115, 1144, 1173, 1214, 1258, 1351, 1402, 1441, 1462, 1509, 1579, 1599, 1628, 1657, 1696, 2833, 3066];
    expect(await rank('O=Cc1ccc2ccccc2c1', 'CDCl3', [[10.13, 1, ''], [8.29, 1, ''], [7.91, 3, ''], [7.62, 3, '']], bands.map(x => [x, x === 1696 ? 5 : 40] as Ir))).toBeLessThanOrEqual(3);
  }, 60_000);
  it('bisphenol A: the methyl shift', async () => {
    expect(await rank('CC(C)(c1ccc(O)cc1)c1ccc(O)cc1', 'DMSO-d6', [[9.17, 1, 's'], [6.98, 2, 'd'], [6.64, 2, 'd'], [1.53, 3, 's']],
      [[3356, 20, true], [2973, 45], [1613, 40], [1511, 10], [1448, 35], [1363, 55], [1297, 50], [1241, 12], [1181, 25], [1149, 45], [1103, 65], [1081, 60], [1015, 65], [831, 20], [758, 60], [564, 50]])).toBe(1);
  }, 60_000);
  it('groupedMatch: a labelled doublet holds one kind of H only', () => {
    const pred = [8.0, 7.9, 7.6].map(shiftPpm => ({shiftPpm, integration: 1})), base = [[0.9, 0.9, 0.3], [0.2, 0.3, 0.9]];
    const at = (label: string) => groupedMatch(base, [{ppm: 7.95, integral: 2, label, exchangeable: false}, {ppm: 7.6, integral: 1, label: 'd', exchangeable: false}], pred);
    expect(at('m')?.absorbed.size).toBe(1);
    expect(at('d')).toBeNull();
  });
});

describe('v1.4.8: IR axis with misread numbers', () => {
  const frame = {left: 71.5, right: 848.5};
  const px: Record<number, number> = {4000: 71, 3000: 222.02, 2000: 371.48, 1500: 520.9, 1000: 669.5, 500: 818.98, 400: 848.75};
  const read = (wrong: Record<number, number> = {}, skip: number[] = []) => Object.keys(px).map(Number).filter(v => !skip.includes(v)).map(v => ({value: wrong[v] ?? v, pixelX: px[v], confidence: 80, aligned: v !== 4000 && v !== 400}));
  it.each([['500 read as 300', {500: 300}], ['1500 as 1900 and 500 as 900', {1500: 1900, 500: 900}], ['nothing misread', {}]])('%s', (_n, wrong) => {
    const r = buildAutoCalibration('IR', read(wrong as Record<number, number>), frame);
    expect(r.ok).toBe(true);
    if (r.ok) for (const k of r.knots) expect(Math.abs(px[k.physicalX] - k.pixelX)).toBeLessThan(1);
  });
  it('refuses when a misread number is confirmed by nothing', () => {
    expect(buildAutoCalibration('IR', read({1000: 1800}, [1500, 500, 400]), frame).ok).toBe(false);
    expect(buildAutoCalibration('IR', read({3000: 8000, 1500: 1900, 1000: 7000, 500: 900}), frame).ok).toBe(false);
  });
  it('never returns a wrong axis for one misread digit', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let n = 0; n < 1500; n++) {
      const w = 400 + rnd() * 1400, at = (v: number) => (v >= 2000 ? 60 + w * 0.4 * (4000 - v) / 2000 : 60 + w * 0.4 + w * 0.6 * (2000 - v) / 1600);
      const t = [4000, 3500, 3000, 2500, 2000, 1500, 1000, 500, 400].filter(v => v % 1000 === 0 || v === 400 || rnd() < 0.6).map(v => ({value: v, pixelX: at(v) + (rnd() - 0.5) * 1.2, confidence: 60 + rnd() * 35, aligned: rnd() < 0.7}));
      const i = Math.floor(rnd() * t.length), s = String(t[i].value);
      t[i].value = Number(`${1 + Math.floor(rnd() * 9)}${s.slice(1)}`);
      const r = buildAutoCalibration('IR', t, {left: 60, right: 60 + w});
      if (r.ok) for (const k of r.knots) expect(Math.abs(at(k.physicalX) - k.pixelX)).toBeLessThan(4);
    }
  });
  it('a frame drawn around the whole picture uses the plot frame inside it', async () => {
    const width = 400, height = 300, data = new Uint8ClampedArray(width * height * 4).fill(255);
    const dot = (x: number, y: number) => { const i = (y * width + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; };
    for (let x = 40; x <= 360; x++) { dot(x, 20); dot(x, 250); }
    for (let y = 20; y <= 250; y++) { dot(40, y); dot(360, y); }
    const a = await analyzeSpectrumImage({width, height, data}, {fileName: 'x.png', ocr: async () => [], frame: {left: 0, top: 0, right: width, bottom: height}});
    expect(a.frame.bottom).toBeCloseTo(250.5, 0);
    expect(a.frameFromUser).toBe(true);
  });
});
