import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {analysePolymer, backbonePerUnit, matchH1, modelOf, signalsOf} from '../../src/engines/polymer/polymerAnalysis';
import {COMMON, cyclicOligomer, openUnit, repeatUnits} from '../../src/engines/polymer/repeatUnits';
import {canonicalizeMolecule, initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {fixtureSpectra} from '../helpers/v121Golden';
import {SEEN, UNSEEN, type PolymerCase} from './cases';

beforeAll(async () => { await initializeRDKit(); }, 60_000);
// Each analysis is one long synchronous stretch: let vitest's worker answer its messages between the tests.
afterEach(() => new Promise<void>(done => { setImmediate(done); }));
const spectraOf = ([, , solvent, h, ir]: PolymerCase, integrals = true): any => {
  const s: any = fixtureSpectra({h1: {solvent, frequencyMHz: 400, peaks: h.map(([x, integration, multiplicity]) => ({x, integration: integrals ? integration : undefined, multiplicity, j: [], isBroad: multiplicity === 'br'}))},
    ir: {coverageCm1: [4000, 400], peaks: ir.map(([x, y, b]) => ({x, y, ...(b ? {isBroad: true} : {})}))}} as any, {denseBaseline: true});
  if (!h.length) delete s['1H_NMR'];
  return s;
};
const rankOf = async (c: PolymerCase) => { const r = await analysePolymer(spectraOf(c)); const i = r.candidates.findIndex(x => x.name === c[1]); return i < 0 ? 99 : i + 1; };

describe('polymer mode: the repeat units', () => {
  it('every unit is a valid molecule, open and closed, and no two are the same', () => {
    const seen = new Map<string, string>();
    for (const u of repeatUnits()) {
      expect(canonicalizeMolecule(cyclicOligomer(u.unit, 2)).valid, u.name).toBe(true);
      const o = canonicalizeMolecule(openUnit(u.unit));
      expect(o.valid, u.name).toBe(true);
      expect(seen.get(o.canonical), `${u.name} = ${seen.get(o.canonical)}`).toBeUndefined();
      seen.set(o.canonical, u.name);
    }
    for (const n of COMMON) expect(repeatUnits().some(u => u.name === n), n).toBe(true);
  });
  it('counts one unit only', () => {
    const of = (name: string) => modelOf(repeatUnits().find(u => u.name === name)!, 'CDCl3')!;
    expect(of('聚甲基丙烯酸甲酯（PMMA）')).toMatchObject({formula: 'C5H8O2'});
    expect(of('聚對苯二甲酸乙二酯（PET）')).toMatchObject({formula: 'C10H8O4'});
    expect(of('雙酚 A 聚碳酸酯（PC）').hs.reduce((t, h) => t + h.h, 0)).toBeCloseTo(14);
    expect(backbonePerUnit('C«C»(c1ccccc1)')).toBe(2);
  });
});

describe('polymer mode: 1H matching', () => {
  const hs = [{ppm: 3.6, h: 3}, {ppm: 1.85, h: 2}, {ppm: 0.95, h: 3}].map(x => ({...x, exchangeable: false, aromatic: false}));
  const sig = (l: [number, number][]) => l.map(([ppm, integral]) => ({ppm, integral, broad: true}));
  it('a kind of H may show up as several signals (tacticity); only the ratio counts', () => {
    const one = matchH1(sig([[3.6, 3], [1.85, 2], [0.95, 3]]), hs).score, split = matchH1(sig([[3.6, 30], [1.92, 7], [1.81, 13], [1.02, 11], [0.85, 19]]), hs).score;
    expect(one).toBeGreaterThan(95); expect(split).toBeGreaterThan(90);
    expect(matchH1(sig([[3.6, 3], [1.85, 9], [0.95, 3]]), hs).score).toBeLessThan(65);
  });
  it('small residual solvent lines are dropped, large ones are kept', () => {
    const at = (h: number) => signalsOf({nmrSolvent: 'CDCl3', peaks: [{x: 7.26, integration: h}, {x: 3.6, integration: 3}, {x: 1.8, integration: 2}]} as any).dropped;
    expect(at(0.2)).toEqual([7.26]); expect(at(3)).toEqual([]);
  });
});

describe('polymer mode: from the tables to the repeat unit', () => {
  for (const c of [...SEEN, ...UNSEEN].filter(x => x[3].length)) it(`${c[0]}: in the top 5`, async () => { expect(await rankOf(c)).toBeLessThanOrEqual(5); }, 60_000);
  it('the measured PMMA is first', async () => { expect(await rankOf(SEEN[0])).toBe(1); }, 60_000);
  it('without 1H the page is told that the IR gives the class only', async () => {
    const r = await analysePolymer(spectraOf(SEEN[1]));
    expect(r.notes.join()).toContain('只用 IR');
    expect(r.candidates[0].h1Score).toBeNull();
  }, 60_000);
  it('without integrals only the shifts are compared, and it says so', async () => {
    expect((await analysePolymer(spectraOf(SEEN[0], false))).notes.join()).toContain('沒有完整的積分');
  }, 60_000);
  it('nothing given: a refusal, no list', async () => { expect(await analysePolymer({})).toMatchObject({candidates: []}); expect((await analysePolymer({})).refusal).toContain('資料不足'); });
  it('a table no unit fits: a refusal, no list', async () => {
    const r = await analysePolymer(spectraOf(['x', '', 'CDCl3', [[10.4, 1, 's'], [9.6, 1, 's'], [5.9, 1, 's']], [[2090, 5], [1950, 10], [2550, 20]]] as unknown as PolymerCase));
    expect(r.candidates).toEqual([]); expect(r.refusal).toContain('不在程式能組出的骨架之內');
  }, 60_000);
});

describe('polymer mode: the whole analysis', () => {
  it('ticked: repeat units and no whole molecules; a typed formula is not used', async () => {
    const r = await executeSixStepAnalysis({spectra: spectraOf(SEEN[0]), extraInput: {isPolymer: true, molecularFormula: 'C6H6'}} as any);
    expect(r.polymer?.candidates[0].smiles).toContain('*');
    expect(r.rankedCandidates).toEqual([]);
    expect(r.bundle.userSuppliedFormula ?? null).toBeNull();
    expect(r.bundle.irFindings.length).toBeGreaterThan(0);
  }, 60_000);
  it('cancel', async () => { expect((await executeSixStepAnalysis({spectra: spectraOf(SEEN[0]), extraInput: {isPolymer: true}} as any, {shouldCancel: () => true})).polymer?.refusal).toContain('取消'); }, 60_000);
});
