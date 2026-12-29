import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {initializeRDKit, heavyGraphFromSmiles} from '../../src/engines/scientificEngines/rdkitAdapter';
import {annotateDiastereotopic, dtObservedPairs} from '../../src/engines/scientificEngines/diastereotopicReading';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {buildAtomInventory} from '../../src/engines/constraints/atomInventory';
import {h1SignalsFromObservations} from '../../src/engines/constraints/v12Evidence';
import type {ObservedEvidence} from '../../src/engines/reasoning/types';

// v1.4.5: the pieces of the diastereotopic CH2 reading (default OFF since 2026-12-21): observation side O1-O4, the prediction flag, the inventory's "dt:" readings.
// v1.4.11 pairs only odd H counts or doublets and has the reading on (tests/v14/v1411Rules.test.ts); this file keeps the rules of v1.4.5.
beforeAll(async () => { V12_CONFIG.useV1411 = false; await initializeRDKit(); }, 60000);
const was = V12_CONFIG.v145.diastereotopic;
afterEach(() => { V12_CONFIG.v145.diastereotopic = was; });

describe('flag default', () => {
  it('v145.diastereotopic is OFF by default', () => { expect(was).toBe(false); });
});

describe('dtObservedPairs (O1-O4)', () => {
  const o = (position: number, relativeIntegral: number | null, multiplicity: string | null) => ({position, relativeIntegral, multiplicity});
  it('pairs equal-integral m signals less than 1 ppm apart, nearest first, at most pMax pairs', () => {
    const pairs = dtObservedPairs([o(1.76, 2, 'm'), o(1.68, 2, 'm'), o(1.30, 2, 'm'), o(1.20, 2, 'm'), o(0.86, 3, 'd')]);
    expect(pairs).toEqual([[0, 1], [2, 3]]);
    expect(pairs.length).toBeLessThanOrEqual(V12_CONFIG.v145.pMax);
  });
  it('O1: unequal integrals do not pair', () => { expect(dtObservedPairs([o(1.70, 5, 'm'), o(1.30, 1, 'm')])).toEqual([]); });
  it('O3: more than deltaMax (1.0 ppm) apart does not pair; O2: outside 0.5-5.0 ppm does not pair', () => {
    expect(dtObservedPairs([o(2.5, 1, 'm'), o(1.4, 1, 'm')])).toEqual([]);
    expect(dtObservedPairs([o(0.4, 1, 'm'), o(0.9, 1, 'm')])).toEqual([]);
  });
  it('O4: singlets do not pair', () => { expect(dtObservedPairs([o(1.7, 1, 's'), o(1.3, 1, 's')])).toEqual([]); });
});

describe('annotateDiastereotopic (prediction side, same function as the replacement test)', () => {
  const parsed = (smiles: string) => {
    const g = heavyGraphFromSmiles(smiles)!;
    return {atoms: g.el.map((element, i) => ({element, isAromatic: g.aromatic[i], formalCharge: g.charge[i], totalHydrogens: g.h[i], neighbors: [] as {toAtom: number; order: number; isAromatic: boolean}[]})), bonds: g.bonds.map(b => ({from: b.a, to: b.b, order: b.order, isAromatic: b.aromatic}))};
  };
  const env = (atomIndices: number[]) => ({atomIndices, isExchangeable: false, spinCouplingAnalysis: {} as {isDiastereotopicCh2?: boolean}});
  it('marks the ring CH2 of cyclohexanol, not the CH2 of ethanol', () => {
    const chxol = [env([2]), env([3])];
    expect(annotateDiastereotopic(chxol, parsed('OC1CCCCC1'))).toBe(2);
    expect(chxol[0].spinCouplingAnalysis.isDiastereotopicCh2).toBe(true);
    const etoh = [env([1])];
    expect(annotateDiastereotopic(etoh, parsed('CCO'))).toBe(0);
    expect(etoh[0].spinCouplingAnalysis.isDiastereotopicCh2).toBeUndefined();
  });
});

describe('inventory: dt readings only with the flag on', () => {
  let k = 0;
  const h1 = (value: number, integral: number, multiplicity: string): ObservedEvidence => ({id: `1H_NMR:t:${value}`, signalId: `s${k++}`, sourceId: 't', modality: '1H_NMR', value, unit: 'ppm', relativeIntensity: null, relativeIntegral: integral, multiplicity, jHz: [], shape: 'NARROW', uncertainty: null, origin: 'MANUAL', userOverride: false, metadata: {solvent: 'CDCl3'}, coverage: 'CONFIRMED_COMPLETE', unknown: []}) as ObservedEvidence;
  const obs = [h1(1.76, 2, 'm'), h1(1.68, 2, 'm'), h1(1.64, 1, 'm'), h1(1.54, 1, 'm'), h1(1.30, 2, 'm'), h1(1.20, 2, 'm'), h1(1.00, 1, 'm'), h1(0.86, 3, 'd')];
  const build = () => buildAtomInventory({signals: h1SignalsFromObservations(obs).signals, formula: {C: 7, H: 14}, solvent: 'CDCl3', coverageComplete: true});
  it('off: no dt alternative; on: dt alternatives exist, the plain reading stays', () => {
    V12_CONFIG.v145.diastereotopic = false;
    const off = build();
    expect(off.alternatives.some(a => a.id.startsWith('dt:'))).toBe(false);
    V12_CONFIG.v145.diastereotopic = true;
    const on = build();
    expect(on.alternatives.some(a => a.id.startsWith('dt:'))).toBe(true);
    expect(on.alternatives.length).toBeLessThanOrEqual(off.alternatives.length + V12_CONFIG.v145.extraAlternativesMax);
    expect(on.alternatives.filter(a => !a.id.startsWith('dt:')).length).toBe(off.alternatives.length);
  }, 60000);
});
