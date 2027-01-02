import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {ChemistryEngine, StructureParserAdapter} from '../../src/engines/chemistryEngine';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {tables} from '../compound-sweep/tables';
import {spectrum} from '../fixtures';
import {canonNoStereo, SHAPE_BUDGET} from '../helpers/v121Golden';
import {c13MatchSettings} from '../../src/engines/constraints/v1510Gate';
import {aromaticC13} from '../../src/engines/scientificEngines/c13Aromatic';
import {aromaticCodes} from '../../src/engines/scientificEngines/c13AromaticCode';
import {c13Allowance, totalWithoutC13} from '../../src/engines/scientificEngines/c13Guard';
import {lookupC13} from '../../src/engines/scientificEngines/c13Lookup';
import {matchC13} from '../../src/engines/scientificEngines/c13Matching';
import {processIRSeries} from '../../src/engines/scientificEngines/irSignalProcessing';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';

// v1.5.1. Curves are synthetic; 13C values are the ones usually quoted in handbooks (rounded).
const flags = V12_CONFIG as {useV1510: boolean; useV1500: boolean};
beforeAll(async () => { await initializeRDKit(); }, 60_000);
afterEach(() => { flags.useV1510 = true; flags.useV1500 = true; });
const graph = (s: string) => StructureParserAdapter.parseSmilesGraph(s).graph!;

describe('IR: a wide band with a rounded top is marked', () => {
  // transmission-like curve: a wide band at 3330 whose bottom is flat over ±60 cm-1, sharp bands at 1600 and 1500 and a steep fingerprint region that sets the noise estimate
  const curve = (wide: number, ripple = 0) => Array.from({length: 1801}, (_, i) => {
    const x = 400 + 2 * i, g = (c: number, w: number, h: number) => h * Math.exp(-(((x - c) / w) ** 2)), flat = wide * Math.exp(-(((x - 3330) / 230) ** 6));
    return {x, y: 95 - flat - g(1600, 14, 70) - g(1500, 12, 60) - (x < 1480 ? 28 + 26 * Math.sin(x / 9) : x < 2500 ? 9 + 9 * Math.sin(x / 12) : 0) - ripple * Math.sin(x / 7)};
  });
  const tops = (wide: number, ripple = 0) => processIRSeries(curve(wide, ripple), 'UNKNOWN').peaks.filter(p => p.x > 2600);
  it('found with the rule, lost without it', () => {
    const now = tops(70); expect(now.some(p => Math.abs(p.x - 3330) < 200 && p.shape === 'broad')).toBe(true);
    flags.useV1510 = false; expect(tops(70).some(p => Math.abs(p.x - 3330) < 200)).toBe(false);
  });
  it('a flat stretch and a small ripple still give no mark', () => { expect(tops(0)).toEqual([]); expect(tops(0, 1)).toEqual([]); });
});

describe('13C: aromatic increments', () => {
  it('the code does not depend on how the molecule is written', () => {
    const codes = (s: string) => { const g = graph(s), c = aromaticCodes(g); return g.atoms.filter(a => c(a.index)).map(a => { const x = c(a.index)!; return `${x.base}/${[...x.coarse].sort()}/${[...x.fine].sort()}`; }).sort(); };
    expect(codes('O=Cc1cccc2ccccc12')).toEqual(codes('c1ccc2c(C=O)cccc2c1')); expect(codes('Cc1ccc(O)cc1')).toEqual(codes('Oc1ccc(C)cc1'));
  });
  it('tells ortho, meta and para apart and leaves other carbons alone', () => {
    const at = aromaticC13(graph('COc1ccccc1')); expect(at(0)).toBeNull();
    for (const [atom, ppm] of [[2, 159.6], [3, 114.0], [4, 129.5], [5, 120.7]]) expect(Math.abs(at(atom)!.ppm - ppm), `atom ${atom}: ${at(atom)!.ppm}`).toBeLessThan(2);
    expect(aromaticC13(graph('CCO'))(0)).toBeNull();
  });
  it('a group on a fused ring: both predicted signals of a CH ortho and para to C=O come out low-field', () => {
    const g = graph('CCCC(=O)c1cccc2ccccc12'), at = lookupC13(g), ch = g.atoms.filter(a => a.isAromatic && a.totalHydrogens === 1).map(a => at(a.index)!.ppm); expect(Math.max(...ch)).toBeGreaterThan(131);
  });
  it('the joint estimate lies between the two and keeps an error of at least 0.9 ppm', () => {
    const g = graph('Nc1ccc(C(=O)CC2CC2)cc1'), now = lookupC13(g), ring = aromaticC13(g); flags.useV1510 = false; const table = lookupC13(g);
    flags.useV1510 = true; for (const a of g.atoms.filter(x => x.isAromatic && x.element === 'C')) { const n = now(a.index)!, t = table(a.index)!, r = ring(a.index)!; if (t.rung === 7) { expect(n).toEqual(t); continue; } expect(n.ppm).toBeGreaterThanOrEqual(Math.min(t.ppm, r.ppm) - .01); expect(n.ppm).toBeLessThanOrEqual(Math.max(t.ppm, r.ppm) + .01); expect(n.sigma).toBeGreaterThanOrEqual(.9); }
  });
});

describe('13C: comparison', () => {
  const total = (observed: number[], smiles: string) => {
    const C = c13MatchSettings(), m = matchC13(observed.map(ppm => ({ppm})), NMRGraphPredictor.predict13CFromStructureGraph(ChemistryEngine.parseStructureInput({smiles}) as never).environments);
    return 100 * (m.values.reduce((a, b) => a + b * C.weight, 0) + m.missing.reduce((a, x) => a + x.value * x.weight, 0)) / (m.values.length * C.weight + m.missing.reduce((a, x) => a + x.weight, 0));
  };
  it('the right positional isomer wins', () => {
    const cases: [number[], string, string, number][] = [
      [[193.5, 136.7, 135.3, 133.7, 131.4, 130.5, 129.1, 128.5, 127.0, 126.6, 124.9], 'O=Cc1cccc2ccccc12', 'O=Cc1ccc2ccccc2c1', 1],
      [[152.9, 130.1, 115.3, 20.5], 'Cc1ccc(O)cc1', 'Cc1cccc(O)c1', 5],
      [[155.0, 139.8, 129.5, 121.7, 116.1, 112.4, 21.3], 'Cc1cccc(O)c1', 'Cc1ccccc1O', 5],
    ];
    for (const [lines, right, wrong, by] of cases) expect(total(lines, right), right).toBeGreaterThan(total(lines, wrong) + by);
  });
  it('switched off it is the comparison of 1.5.0', () => { flags.useV1510 = false; expect(c13MatchSettings()).toEqual({...V12_CONFIG.c13Match, tail: 0}); });
});

describe('13C: small differences do not change the order', () => {
  const ledger = (ir: number, h: number, c: number | null) => ({modalityScores: {IR: ir, '1H_NMR': h, '13C_NMR': c, MS: null, 'MS/MS': null, 'ToF-SIMS': null}, modalityWeights: {IR: .6, '1H_NMR': .8, '13C_NMR': c === null ? 0 : .8, MS: 0, 'MS/MS': 0, 'ToF-SIMS': 0}}) as any;
  const totals = (l: any[], leader: number) => { const add = c13Allowance(l, leader); return l.map((x, i) => (x.modalityScores.IR * .6 + x.modalityScores['1H_NMR'] * .8 + x.modalityScores['13C_NMR'] * .8) / 2.2 + add[i]); };
  it('within the deadband the leader keeps its place, a clear difference still wins', () => {
    const [a, b] = totals([ledger(80, 80, 70), ledger(80, 79, 74)], 0); expect(a).toBeGreaterThan(b);
    const [c, d] = totals([ledger(80, 80, 40), ledger(80, 75, 80)], 0); expect(d).toBeGreaterThan(c);
    const [e, f] = totals([ledger(80, 80, 70), ledger(80, 80, 50)], 0); expect(e - f).toBeCloseTo((20 - V12_CONFIG.c13Deadband) * .8 / 2.2, 6);
  });
  it('nothing happens without a 13C score, and the total without 13C leaves it out', () => { expect(c13Allowance([ledger(80, 80, null), ledger(70, 70, null)], 0)).toEqual([0, 0]); expect(totalWithoutC13(ledger(50, 50, 99))).toBeCloseTo(50, 6); });
});

describe('13C never takes a formula away that is searched without it', () => {
  // [compound, 13C lines, its formula]: a five-ring aromatic has fewer carbons than benzene; a long list must not push the right formula out
  it.each([
    ['O=Cc1ccco1', [178, 153, 148, 121, 113], 'C5H4O2'],
    ['O=Cc1cc(O)c(O)c(O)c1', [191, 146, 140, 128, 109], 'C7H6O4'],
  ] as [string, number[], string][])('%s', async (smiles, lines, formula) => {
    const {spectra} = tables(smiles), run = async (more: object) => executeSixStepAnalysis({spectra: {...spectra, ...more}, extraInput: {}} as any, {...SHAPE_BUDGET, maxStates: 1_500_000});
    const c13 = {'13C_NMR': {...spectrum('13C_NMR', lines.map((x, i) => ({id: `13C-${i}`, manualPeak: true, x, y: 50})) as any), nmrSolvent: 'CDCl3', spectrometerFrequencyMHz: 100}};
    for (const r of [await run({}), await run(c13)]) { const h = r.compositionInference!.hypotheses.find(x => x.formula === formula); expect(h?.searchPlan?.status, formula).toMatch(/^ROUND_/); expect(canonNoStereo(r.rankedCandidates[0].smiles)).toBe(canonNoStereo(smiles)); }
  }, 120_000);
});
