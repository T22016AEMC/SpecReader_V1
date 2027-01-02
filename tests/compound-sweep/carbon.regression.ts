import {beforeAll, describe, expect, it} from 'vitest';
import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {spectrum} from '../fixtures';
import {canonNoStereo, SHAPE_BUDGET} from '../helpers/v121Golden';
import {CARBON_LINES} from './carbonLines';
import {COMPOUNDS} from './compounds';
import {tables} from './tables';

// v1.5.1 (pnpm test:compound-sweep): the same compound without and with its MEASURED 13C lines, no formula, no weight. Adding the 13C spectrum must never make the rank of the compound worse.
// 1H and IR are the ideal tables of the sweep, so this is a guard against steps backwards, not a measure of the accuracy on real spectra. Step budget only, so a run is deterministic.
beforeAll(async () => { await initializeRDKit(); }, 120_000);
describe('a 13C spectrum never makes the rank worse', () => {
  for (const [id, name, smiles] of COMPOUNDS) if (CARBON_LINES[id]) it(`${id} ${name}`, async () => {
    const {spectra} = tables(smiles), target = canonNoStereo(smiles);
    const rank = async (more: object) => {
      const r = await executeSixStepAnalysis({spectra: {...spectra, ...more}, extraInput: {}} as any, {...SHAPE_BUDGET, maxStates: 2_500_000});
      const i = r.rankedCandidates.findIndex(c => canonNoStereo(c.smiles) === target);
      return i < 0 ? Infinity : i + 1;
    };
    const without = await rank({});
    const withC = await rank({'13C_NMR': {...spectrum('13C_NMR', CARBON_LINES[id].map((x, i) => ({id: `13C-${i}`, manualPeak: true, x, y: 50})) as any), nmrSolvent: 'CDCl3', spectrometerFrequencyMHz: 100}});
    console.log(`${id} ${name}: without 13C ${without}, with 13C ${withC}`);
    expect(withC, `${name}: rank ${without} without 13C, ${withC} with it`).toBeLessThanOrEqual(without);
  }, 600_000);
});
