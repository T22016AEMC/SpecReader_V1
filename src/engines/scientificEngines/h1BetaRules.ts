import type {ParsedSmilesGraph, SmilesAtomNode} from '../chemistryEngine';
import type {ProtonEnvironment, SpectralPeak} from '../../types/spectrum';
import {V12_CONFIG} from '../constraints/v12Config';
import {smallestRingAtoms} from './h1Calibration2';

/**
 * v1.4.10: substituent effects the graph predictor did not have for sp3 C-H two bonds away from N, S or C=O and inside five- to seven-membered rings (the middle CH2 of NMP was predicted at 1.47, it is at 2.05).
 * The numbers (V12_CONFIG.h1Beta) are rounded differences between the predictor and the CDCl3 shifts usually quoted for about 35 simple ketones, esters, lactones, lactams, ethers and amides;
 * ENGINEERING VALUES. Checked, not fitted, against tests/fixtures/v140/h1Truth2.json (tests/v14/v1410Rules.test.ts).
 */
const A = (g: ParsedSmilesGraph, i: number): SmilesAtomNode => g.atoms[i];
const others = (g: ParsedSmilesGraph, i: number, not: number) => A(g, i).neighbors.map(n => n.toAtom).filter(j => j !== not);
const isCarbonyl = (g: ParsedSmilesGraph, i: number) => A(g, i).element === 'C' && A(g, i).neighbors.some(n => n.order === 2 && A(g, n.toAtom).element === 'O');
const isSp3C = (g: ParsedSmilesGraph, i: number) => A(g, i).element === 'C' && !A(g, i).isAromatic && A(g, i).neighbors.every(n => n.order === 1);

export function betaTerms(g: ParsedSmilesGraph, idx: number): {id: string; deltaPpm: number}[] {
  const c = A(g, idx), B = V12_CONFIG.h1Beta, H = c.totalHydrogens, out: {id: string; deltaPpm: number}[] = [];
  const add = (id: string, deltaPpm: number) => { if (deltaPpm) out.push({id, deltaPpm}); };
  if (c.element !== 'C' || H < 1 || !isSp3C(g, idx)) return out;
  const nb = c.neighbors.map(n => n.toAtom), ring = smallestRingAtoms(g, idx);
  const ringSize = ring && ring.length >= 5 && ring.length <= 7 ? ring.length : 0;
  const ringCO = Boolean(ringSize && ring!.some(i => isCarbonyl(g, i))), ringHetero = ringSize ? ring!.filter(i => ['O', 'N', 'S'].includes(A(g, i).element)).length : 0;
  const plainC = nb.every(j => A(g, j).element === 'C');
  const alphaCO = nb.filter(j => isCarbonyl(g, j));
  // next to O or N of an acyl group
  for (const j of nb) {
    const el = A(g, j).element;
    if (el === 'N' && !A(g, j).isAromatic && others(g, j, idx).some(k => isCarbonyl(g, k))) add('N–C–H（醯胺氮）', H === 3 ? B.amideNCH3 : B.amideNCH2);
    if (el === 'O' && ringCO && ring!.includes(j) && others(g, j, idx).some(k => isCarbonyl(g, k)) && H === 2) add('內酯 O–CH₂', B.lactoneOCH2);
  }
  if (!plainC) return out;
  if (alphaCO.length >= 2) add('兩個羰基之間的 CH₂', B.betweenCarbonyls);
  else if (alphaCO.length === 1 && nb.filter(j => j !== alphaCO[0]).every(j => isSp3C(g, j) || A(g, j).element === 'H')) {
    const co = alphaCO[0], acyl = A(g, co).neighbors.some(n => n.order === 1 && ['O', 'N', 'S', 'Cl'].includes(A(g, n.toAtom).element)), inRing = Boolean(ringSize && ring!.includes(co));
    if (H === 2) add('羰基 α 位 CH₂', inRing ? (acyl ? 0 : ringSize === 5 ? B.alphaKetoneRing5 : ringSize === 6 ? B.alphaKetoneRing6 : B.alphaKetoneRing7) : others(g, co, idx).some(k => A(g, k).isAromatic) || nb.some(j => j !== co && others(g, j, idx).some(k => isCarbonyl(g, k))) ? 0 : acyl ? B.alphaAcyl : B.alphaKetone);
    else if (H === 1) add('羰基 α 位 CH', B.alphaCH);
  } else if (!alphaCO.length && nb.every(j => isSp3C(g, j))) {
    // two bonds away
    const beta = nb.flatMap(j => others(g, j, idx));
    const nN = beta.filter(k => A(g, k).element === 'N').length, nS = beta.filter(k => A(g, k).element === 'S').length, nCO = beta.filter(k => isCarbonyl(g, k)).length;
    if (nN) add('β 位 N', B.betaN * Math.min(2, nN));
    if (nS) add('β 位 S', B.betaS * Math.min(2, nS));
    if (H === 2 && ringSize && (ringCO || ringHetero)) add('五至七員環 CH₂', ringCO || ringSize === 5 ? B.ringCH2 : B.ringCH2Ether6);
    else if (H === 2 && nCO) add('羰基 β 位 CH₂', B.betaCarbonyl);
    if (H === 3 && beta.some(k => A(g, k).element === 'O' && others(g, k, nb[0]).some(m => isCarbonyl(g, m))) && A(g, nb[0]).totalHydrogens === 0) add('酯的第三丁基 CH₃', B.tertButylEster);
  }
  if (H === 3 && nb.length === 1 && A(g, nb[0]).neighbors.some(n => n.order === 2 && A(g, n.toAtom).element === 'C')) {
    const own = nb[0], other = A(g, own).neighbors.find(n => n.order === 2)!.toAtom;
    if (others(g, own, idx).some(k => k !== other && isCarbonyl(g, k)) || others(g, other, own).some(k => isCarbonyl(g, k))) add('共軛羰基 C=C 上的 CH₃', B.conjugatedMethyl);
  }
  return out;
}

export function applyBetaH1<T extends {peaks: SpectralPeak[]; environments: ProtonEnvironment[]}>(result: T, graph: ParsedSmilesGraph): T {
  let changed = false;
  const envs = result.environments.map(env => {
    const idx = env.atomIndices?.[0];
    // a class that was already fitted to measured values keeps its value
    if (idx === undefined || env.isExchangeable || (env.appliedCorrections ?? []).some(c => /^class correction|class shift/i.test(c.termName))) return env;
    const terms = betaTerms(graph, idx);
    if (!terms.length) return env;
    changed = true;
    const d = terms.reduce((t, x) => t + x.deltaPpm, 0), s = Number((env.shiftPpm + d).toFixed(3)), unc = env.uncertaintyPpm ?? 0.3;
    return {...env, shiftPpm: s, chemicalShift: s, predictedDeltaPpm: s, expectedShiftRange: [Number((s - 2 * unc).toFixed(2)), Number((s + 2 * unc).toFixed(2))] as [number, number],
      appliedCorrections: [...(env.appliedCorrections ?? []), ...terms.map(t => ({termName: `v1.4.10 ${t.id}`, deltaPpm: t.deltaPpm, reasonZh: `v1.4.10 取代基效應：${t.id}`, applicableCondition: 'rounded difference to commonly quoted CDCl3 shifts', dataNature: 'EMPIRICAL_INCREMENT_MODEL' as const, citationId: 'V1410_COMMON_SHIFTS'}))]} as ProtonEnvironment;
  });
  if (!changed) return result;
  const peaks = result.peaks.map((p, i) => { const e = envs[i]; return !p || !e || e === result.environments[i] ? p : ({...p, x: e.shiftPpm, predictedRange: e.expectedShiftRange} as SpectralPeak); });
  return {...result, environments: envs, peaks};
}

/** The amide N–C(=O) bond turns slowly, so the two equal groups of a CONR2 (DMF, DMAc, diethylamides) give two signals. Splits such an environment into its two halves; `split` = how many. */
export function splitAmideEnvs<T extends ProtonEnvironment>(envs: T[], g: ParsedSmilesGraph): {envs: T[]; split: number} {
  const out: T[] = []; let split = 0;
  for (const e of envs) {
    const ai = e.atomIndices, shared = ai?.length === 2 && !e.isExchangeable ? A(g, ai[0]).neighbors.map(n => n.toAtom).find(j => A(g, j).element === 'N' && !A(g, j).isAromatic && A(g, ai[1]).neighbors.some(n => n.toAtom === j) && others(g, j, ai[0]).some(k => isCarbonyl(g, k))) : undefined;
    if (!ai || shared === undefined) { out.push(e); continue; }
    split++;
    const half = (e.integration ?? 0) / 2;
    ai.forEach((atom, k) => out.push({...e, id: `${e.id}-r${k + 1}`, atomIndices: [atom], integration: half, expectedProtonCount: half, inferredProtonCount: half} as T));
  }
  return {envs: out, split};
}
/** The observed side: two signals of equal integral, close together, where N–CH3 / N–CH2 of an amide lie. */
export function amidePairObserved(obs: {position?: number; relativeIntegral?: number | null}[]): boolean {
  const M = V12_CONFIG.amideRotamers, ok = obs.filter(o => o.position !== undefined && o.position >= M.windowPpm[0] && o.position <= M.windowPpm[1] && o.relativeIntegral != null && o.relativeIntegral > 0);
  return ok.some((a, i) => ok.slice(i + 1).some(b => Math.abs(a.position! - b.position!) <= M.maxDeltaPpm && Math.abs(a.relativeIntegral! - b.relativeIntegral!) <= 0.15 * Math.max(a.relativeIntegral!, b.relativeIntegral!)));
}
