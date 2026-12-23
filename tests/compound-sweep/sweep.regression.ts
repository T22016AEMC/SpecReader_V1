import fs from 'node:fs';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {canonNoStereo, SHAPE_BUDGET} from '../helpers/v121Golden';
import {COMPOUNDS} from './compounds';
import {tables} from './tables';

// v1.4.6 (weight: v1.4.7) pre-release sweep (pnpm test:compound-sweep): the 1H + IR tables the program itself predicts for 53 common compounds go back in, with the molecular formula, with the weight only, and with neither, and the rank of the compound is compared
// with the record in baseline.json. A rank may improve, never get worse. This is an upper-limit test (ideal tables), not a measure of the accuracy on real spectra. Step budget only, so a run is deterministic.
const BASELINE = path.resolve(__dirname, 'baseline.json');
const baseline: Record<string, {typed: number | null; weight?: number | null; untyped: number | null}> = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : {};
const measured: Record<string, {typed: number | null; weight?: number | null; untyped: number | null}> = {};

const worse = (now: number | null, before: number | null) => (now ?? Infinity) > (before ?? Infinity);

beforeAll(async () => { await initializeRDKit(); }, 120_000);
afterAll(() => {
  const out = process.env.COMPOUND_SWEEP_OUT;
  if (out) fs.writeFileSync(out, JSON.stringify(measured, null, 1) + '\n');
  const v = Object.values(measured), n = (k: 'typed' | 'weight' | 'untyped', t: number) => v.filter(r => r[k] != null && r[k]! <= t).length;
  console.log(`compound sweep (${v.length}): formula typed top1 ${n('typed', 1)} top5 ${n('typed', 5)}; weight only top1 ${n('weight', 1)} top5 ${n('weight', 5)}; no formula top1 ${n('untyped', 1)} top5 ${n('untyped', 5)}`);
});
describe('compound sweep', () => {
  for (const [id, name, smiles] of COMPOUNDS) it(`${id} ${name}`, async () => {
    const {spectra, formula} = tables(smiles), target = canonNoStereo(smiles);
    const rank = async (extraInput: Record<string, unknown>) => {
      const r = await executeSixStepAnalysis({spectra, extraInput} as any, {...SHAPE_BUDGET, maxStates: 2_500_000});
      const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === target);
      return i < 0 ? null : i + 1;
    };
    const MASS: Record<string, number> = {C: 12, H: 1, N: 14, O: 16, S: 32};
    const weight = [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((t, x) => t + MASS[x[1]] * Number(x[2] || 1), 0);
    const m = measured[id] = {typed: await rank({molecularFormula: formula}), weight: await rank({molecularWeight: weight}), untyped: await rank({})};
    const b = baseline[id];
    if (process.env.COMPOUND_SWEEP_OUT && !b) return;
    expect(b, `baseline record of ${id}`).toBeDefined();
    expect(worse(m.typed, b.typed), `${name}, formula typed: rank ${b.typed} -> ${m.typed}`).toBe(false);
    expect(worse(m.weight ?? null, b.weight ?? null), `${name}, weight only: rank ${b.weight} -> ${m.weight}`).toBe(false);
    expect(worse(m.untyped, b.untyped), `${name}, no formula: rank ${b.untyped} -> ${m.untyped}`).toBe(false);
  }, 600_000);
});
