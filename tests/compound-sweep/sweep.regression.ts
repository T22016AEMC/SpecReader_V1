import fs from 'node:fs';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {ChemistryEngine} from '../../src/engines/chemistryEngine';
import {IREngine} from '../../src/engines/irEngine';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {canonNoStereo, fixtureSpectra, SHAPE_BUDGET} from '../helpers/v121Golden';
import {COMPOUNDS} from './compounds';

// v1.4.6 pre-release sweep (pnpm test:compound-sweep): the 1H + IR tables the program itself predicts for 52 common compounds go back in, with and without the molecular formula, and the rank of the compound is compared
// with the record in baseline.json. A rank may improve, never get worse. This is an upper-limit test (ideal tables), not a measure of the accuracy on real spectra. Step budget only, so a run is deterministic.
const BASELINE = path.resolve(__dirname, 'baseline.json');
const baseline: Record<string, {typed: number | null; untyped: number | null}> = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : {};
const measured: Record<string, {typed: number | null; untyped: number | null}> = {};

function tables(smiles: string): {spectra: any; formula: string} {
  const st: any = ChemistryEngine.parseStructureInput({smiles} as any);
  const byShift = new Map<string, any>();
  for (const e of NMRGraphPredictor.predict1HFromStructureGraph(st, {solvent: 'CDCl3'} as any).environments as any[]) {
    const key = e.shiftPpm.toFixed(2) + (e.isExchangeable ? 'x' : ''), q = byShift.get(key);
    if (q) { q.integration += e.integration; q.multiplicity = 'm'; }
    else byShift.set(key, {x: Number(e.shiftPpm.toFixed(2)), integration: e.integration, multiplicity: e.isExchangeable ? 'br s' : e.multiplicity, j: [], isBroad: Boolean(e.isExchangeable)});
  }
  const ir = IREngine.predictIRFromStructure(st).spectrum.peaks.map((p: any) => ({x: p.x, y: p.y, ...(p.x > 3150 && /O-?H|O–H/.test(p.assignment ?? p.label ?? '') ? {isBroad: true} : {})}));
  return {formula: st.molecularFormula, spectra: fixtureSpectra({h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: [...byShift.values()]}, ir: {coverageCm1: [4000, 400], peaks: ir}} as any, {denseBaseline: true})};
}
const worse = (now: number | null, before: number | null) => (now ?? Infinity) > (before ?? Infinity);

beforeAll(async () => { await initializeRDKit(); }, 120_000);
afterAll(() => {
  const out = process.env.COMPOUND_SWEEP_OUT;
  if (out) fs.writeFileSync(out, JSON.stringify(measured, null, 1) + '\n');
  const v = Object.values(measured), n = (k: 'typed' | 'untyped', t: number) => v.filter(r => r[k] !== null && r[k]! <= t).length;
  console.log(`compound sweep (${v.length}): formula typed top1 ${n('typed', 1)} top5 ${n('typed', 5)}; no formula top1 ${n('untyped', 1)} top5 ${n('untyped', 5)}`);
});
describe('compound sweep', () => {
  for (const [id, name, smiles] of COMPOUNDS) it(`${id} ${name}`, async () => {
    const {spectra, formula} = tables(smiles), target = canonNoStereo(smiles);
    const rank = async (extraInput: Record<string, unknown>) => {
      const r = await executeSixStepAnalysis({spectra, extraInput} as any, {...SHAPE_BUDGET, maxStates: 1_500_000});
      const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === target);
      return i < 0 ? null : i + 1;
    };
    const m = measured[id] = {typed: await rank({molecularFormula: formula}), untyped: await rank({})};
    const b = baseline[id];
    if (process.env.COMPOUND_SWEEP_OUT && !b) return;
    expect(b, `baseline record of ${id}`).toBeDefined();
    expect(worse(m.typed, b.typed), `${name}, formula typed: rank ${b.typed} -> ${m.typed}`).toBe(false);
    expect(worse(m.untyped, b.untyped), `${name}, no formula: rank ${b.untyped} -> ${m.untyped}`).toBe(false);
  }, 600_000);
});
