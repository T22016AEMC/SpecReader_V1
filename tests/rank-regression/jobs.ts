import {executeSixStepAnalysis} from '../../src/engines/reasoning/sixStepAnalysis';
import {canonNoStereo, SHAPE_BUDGET} from '../helpers/v121Golden';
import {measureSample, V123_ALL_SAMPLES} from '../helpers/v123Samples';
import {measureV130, V130_CASES} from '../helpers/v130Samples';
import {measureV131, V131_CASES} from '../helpers/v131Samples';
import {measureV132, V132_CASES} from '../helpers/v132Samples';
import {measureScenario, V132_SCENARIOS} from '../helpers/v132Scenarios';
import {BPA_FORMULA, BPA_SAMPLES, bpaSpectra, BPA_SMILES} from '../helpers/v143Bpa';

// Pre-release rank regression (not part of the default vitest run; see docs/RANK_REGRESSION.md).
// The 115 samples whose default-behaviour records live in BASELINE_DIR. Step budget only (SHAPE_BUDGET), so a run is deterministic.

/** The folder of the recorded default behaviour. Change this ONLY together with a regenerated baseline (docs/RANK_REGRESSION.md, "When the result changes on purpose"). */
export const BASELINE_DIR = 'default-8bf9874';

export type GoldenFile = 'v123' | 'v130' | 'v131' | 'v132' | 'v132.scenarios' | 'v143Bpa';
export interface Job {key: string; file: GoldenFile; match: (rec: any) => boolean; run: () => Promise<unknown>}

const bpaJob = async (id: string) => {
  const s = BPA_SAMPLES.find(x => x.id === id)!;
  const r: any = await executeSixStepAnalysis({spectra: bpaSpectra(s), extraInput: {}}, SHAPE_BUDGET);
  const tc = canonNoStereo(BPA_SMILES), ranked: any[] = r.rankedCandidates, i = ranked.findIndex(x => canonNoStereo(x.smiles) === tc);
  return {sample: s.id, formula: BPA_FORMULA, targetRank: i < 0 ? null : i + 1, ranked: ranked.length, top: ranked.slice(0, 6).map(x => ({smiles: x.smiles, score: x.finalScore ?? null}))};
};

export function buildJobs(): Job[] {
  const jobs: Job[] = [];
  for (const s of V123_ALL_SAMPLES) for (const mode of ['sparse', 'dense'] as const)
    jobs.push({key: `v123|${s}|${mode}`, file: 'v123', match: r => r.id === s.replace('v121/', '') && r.mode === mode, run: () => measureSample(s, mode)});
  for (const c of V130_CASES) jobs.push({key: `v130|${c.sample}|${c.typed}`, file: 'v130', match: r => r.sample === c.sample && r.typed === c.typed, run: () => measureV130(c)});
  for (const c of V131_CASES) jobs.push({key: `v131|${c.sample}|${c.typed}`, file: 'v131', match: r => r.sample === c.sample && r.typed === c.typed, run: () => measureV131(c)});
  for (const c of V132_CASES) jobs.push({key: `v132|${c.sample}|${c.typed}`, file: 'v132', match: r => r.sample === c.sample && r.typed === c.typed, run: () => measureV132(c)});
  for (const s of V132_SCENARIOS) jobs.push({key: `scen|${s.sample}`, file: 'v132.scenarios', match: r => r.sample === s.sample, run: () => measureScenario(s)});
  for (const s of BPA_SAMPLES) jobs.push({key: `bpa|${s.id}`, file: 'v143Bpa', match: r => r.sample === s.id, run: () => bpaJob(s.id)});
  return jobs;
}

/** What the regression compares: target rank, first place, candidate count. (Scenarios record the formula hypotheses: first place = first formula, count = number of hypotheses.) */
export interface Digest {targetRank: number | null; first: string | null; count: number | null}
export function digest(rec: any): Digest {
  const first = rec.top5?.[0]?.smiles ?? rec.top?.[0]?.smiles ?? rec.top3?.[0] ?? null;
  const count = rec.ranked ?? rec.hypotheses ?? null;
  return {targetRank: rec.targetRank ?? null, first, count};
}
