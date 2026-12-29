import {v1410Active} from '../constraints/v1410Gate';
import {canonicalizeMolecule, compileLeafQueries, rdkitStatus, type LeafQueries} from '../scientificEngines/rdkitAdapter';
import {plausibilityViolations} from '../scientificEngines/structurePlausibility';
import {ENUMERATION_CONFIG as CFG, type StrainProfile, type StrainProfileId} from './enumerationConfig';
import {forbiddenFragmentsActive, v140CoverageActive} from '../composition/planningGate';
import {FORBIDDEN_FRAGMENTS} from '../constraints/forbiddenFragments';
import {analyseLeaf, emptyLeafCost} from './leafChecks';
import {buildMolBlock} from './molBlock';
import {buildProblem, parseFormula, type Problem} from './problem';
import {Searcher, type NewBond} from './search';
import {strainViolations} from './strain';
import type {EnumerationError, EnumerationRequest, EnumerationResult, FragmentAlternativeSet, IncompleteReason, RejectionStats, SetOutcome} from './types';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const yieldToEventLoop = () => new Promise<void>(resolve => setTimeout(resolve, 0));

function resolveStrain(strain: StrainProfileId | StrainProfile | null | undefined): StrainProfile | null {
  if (!strain) return null;
  return typeof strain === 'string' ? CFG.strainProfiles[strain] : strain;
}

/**
 * Enumerates the molecules that satisfy a molecular formula and, per alternative set, a list of required fragments.
 * Complete relative to the request: COMPLETE means every branch was explored and no budget was reached; it never means
 * "all possible structures". Cooperative: yields to the event loop, supports cancel and progress.
 */
export async function enumerateStructures(req: EnumerationRequest): Promise<EnumerationResult> {
  const started = now();
  const budget = req.budget ?? {};
  const timeMs = budget.timeMs ?? CFG.budget.timeMs, maxStates = budget.maxStates ?? CFG.budget.maxStates, maxCandidates = budget.maxCandidates ?? CFG.budget.maxCandidates;
  const rejected: RejectionStats = {sanitizeFailed: 0, duplicatesMerged: 0, notConnected: 0, forbiddenByRule: {}, strainByRule: {}, approximate: false};
  const result: EnumerationResult = {status: 'COMPLETE', incompleteReasons: [], candidates: [], errors: [], sets: [], stats: {visited: 0, leaves: 0, elapsedMs: 0, rejected}};
  const finish = (): EnumerationResult => { result.stats.elapsedMs = now() - started; return result; };
  const invalid = (e: EnumerationError): EnumerationResult => { result.status = 'INVALID_REQUEST'; result.errors.push(e); return finish(); };

  const parsed = parseFormula(req.formula);
  if (!parsed.ok) return invalid(parsed.error);
  const formula = parsed.counts;
  if (!rdkitStatus().available) return invalid({code: 'RDKIT_UNAVAILABLE', message: 'RDKit/WASM 尚未載入，無法以規範化 SMILES 去重；窮舉器不能執行'});
  const alternatives: FragmentAlternativeSet[] = req.alternatives?.length ? req.alternatives : [{id: 'FREE', fragments: []}];
  const plaus = req.forbid?.plausibility;
  const strain = resolveStrain(req.forbid?.strain);
  // v1.4.0 stop 10 (v140.coverage): both nitro IR bands also allow the N–O bonds of a (fixed, charged) nitro fragment
  const nOxygenAllowed = plaus ? (plaus.nitrogenEvidence && (plaus.irNO || plaus.irNOxide)) || (v140CoverageActive() && Boolean(plaus.irNitro)) : true;
  const rules = {noPeroxide: plaus ? !plaus.userFormula : false, noNitrogenOxygen: plaus ? !nOxygenAllowed : false};

  const found = new Map<string, string[]>(req.known ? [...req.known].map(([s, ids]): [string, string[]] => [s, [...ids]]) : []);
  const rejectedSeen = new Set<string>();
  const reasons = new Set<IncompleteReason>();
  let visited = 0, leaves = 0, lastYield = now(), lastProgress = 0;
  let stopAll = false;

  // Fair share: every runnable set gets an equal part of what is left (time and steps); unused budget carries over.
  // v1.2.1 (B1, B2): forbidden fragments are checked at the leaf. With a list present every set takes the leaf pipeline (also the sets with no other leaf check).
  const forbiddenList = req.forbid?.fragments ?? (forbiddenFragmentsActive() ? FORBIDDEN_FRAGMENTS : []);
  const prebuilt = alternatives.map(set => buildProblem(formula, set, {symmetryPruning: req.symmetryPruning}));
  // v1.2: the required-substructure queries and the aromaticity queries are parsed once per alternative set.
  const queriesOf = new Map<number, LeafQueries>();
  const leafCost = emptyLeafCost();
  // The timings of a set that takes the leaf pipeline only for the forbidden fragments are not reported (leafCost stays what it was for the other sets).
  const scratchCost = emptyLeafCost();
  let reportLeafCost = false;
  prebuilt.forEach((b, si) => {
    if (!b.ok || !(b.problem.leafChecks || forbiddenList.length)) return;
    const q = compileLeafQueries(b.problem.required.map(r => r.smarts), forbiddenList.map(f => f.smarts));
    if (!q) return;
    if (q.failed.length) { q.delete(); prebuilt[si] = {ok: false, error: {code: 'INVALID_FRAGMENT', message: `必含子結構的 SMARTS 無法解析：${q.failed.join('、')}`, alternativeSetId: alternatives[si].id}}; return; }
    queriesOf.set(si, q);
    if (b.problem.leafChecks) reportLeafCost = true;
  });
  const runnable = prebuilt.map(b => b.ok);
  // v1.4.10: a set that used up its share can go on with what the others left (the searcher keeps its place).
  const resumable: ((share: number) => Promise<void>)[] = [];
  for (let si = 0; si < alternatives.length; si++) {
    const set = alternatives[si];
    const outcome: SetOutcome = {id: set.id, complete: null, error: null, visited: 0, leaves: 0, newCandidates: 0, incompleteReasons: []};
    result.sets.push(outcome);
    if (stopAll) { outcome.incompleteReasons.push('ALTERNATIVE_SET_NOT_RUN'); reasons.add('ALTERNATIVE_SET_NOT_RUN'); continue; }
    const built = prebuilt[si];
    if (!built.ok) {
      outcome.error = built.error; result.errors.push(built.error);
      reasons.add('INVALID_ALTERNATIVE_SET');
      continue;
    }
    const problem: Problem = built.problem;
    // v1.4.11: the reading of a whole CH2 envelope is the likely one when it exists, so it gets the share of four sets
    const weightOf = (i: number) => (runnable[i] ? (alternatives[i].id.startsWith('env:') ? 4 : 1) : 0);
    const leftSets = alternatives.reduce((t, _, i) => t + (i < si ? 0 : weightOf(i)), 0) / weightOf(si);
    let setDeadline = now() + Math.max(0, timeMs - (now() - started)) / leftSets;
    let setStateEnd = visited + Math.max(0, Math.floor((maxStates - visited) / leftSets));
    let setCandidateEnd = found.size + Math.max(1, Math.floor((maxCandidates - found.size) / leftSets));
    let stopReason: IncompleteReason | null = null;
    const queries = queriesOf.get(si) ?? null;
    const lookup = (smiles: string): 'known' | 'seenRejected' | 'new' => (found.has(smiles) ? 'known' : rejectedSeen.has(smiles) ? 'seenRejected' : 'new');
    const searcher: Searcher = new Searcher(problem, rules, (newBonds: NewBond[]) => {
      let smiles: string;
      const remember = () => { if (rejectedSeen.size < CFG.maxTrackedRejected) rejectedSeen.add(smiles); else rejected.approximate = true; };
      if (queries) {
        // v1.2 leaf: one parse, then known? → required → forbidden → aromatic → equivalence (see leafChecks.ts)
        const verdict = analyseLeaf(problem, newBonds, queries, lookup, problem.leafChecks ? leafCost : scratchCost);
        if (verdict.kind === 'invalid') { rejected.sanitizeFailed++; return; }
        if (verdict.kind === 'known') { rejected.duplicatesMerged++; const sources = found.get(verdict.smiles)!; if (!sources.includes(set.id)) sources.push(set.id); return; }
        if (verdict.kind === 'seenRejected') return;
        smiles = verdict.smiles;
        if (verdict.kind === 'rejected') {
          const v12 = (rejected.v12 ??= {aromaticFailed: 0, requiredFailed: 0, equivalenceFailed: 0, alkeneFailed: 0});
          if (verdict.stage === 'forbidden') { const id = forbiddenList[verdict.forbiddenIndex!].id; const by = (v12.forbiddenById ??= {}); by[id] = (by[id] ?? 0) + 1; }
          else if (verdict.stage === 'aromatic') v12.aromaticFailed++; else if (verdict.stage === 'required') v12.requiredFailed++; else if (verdict.stage === 'alkene') v12.alkeneFailed++; else if (verdict.stage === 'diastereotopic') v12.diastereotopicFailed = (v12.diastereotopicFailed ?? 0) + 1; else v12.equivalenceFailed++;
          if (verdict.stage === 'required' && verdict.requiredId) { const by = (v12.requiredById ??= {}); by[verdict.requiredId] = (by[verdict.requiredId] ?? 0) + 1; }
          if (verdict.remember) remember();
          return;
        }
      } else {
        const c = canonicalizeMolecule(buildMolBlock(problem, newBonds));
        if (!c.valid) { rejected.sanitizeFailed++; return; }
        // Safety net: constitution only. Zero coordinates already prevent stereo perception; strip any marker that still appears.
        smiles = /[\\/@]/.test(c.canonical) ? canonicalizeMolecule(c.canonical.replace(/[\\/]/g, '').replace(/@+/g, '')).canonical : c.canonical;
        const sources = found.get(smiles);
        if (sources) { rejected.duplicatesMerged++; if (!sources.includes(set.id)) sources.push(set.id); return; }
        if (rejectedSeen.has(smiles)) return;
      }
      if (strain) {
        const v = strainViolations(problem.n, [...problem.fixedBonds, ...newBonds], strain);
        if (v.length) { for (const rule of v) rejected.strainByRule[rule] = (rejected.strainByRule[rule] ?? 0) + 1; remember(); return; }
      }
      if (plaus && req.forbid?.plausibilityLeaf !== false) {
        const v = plausibilityViolations(smiles, plaus);
        if (v.length) { for (const x of v) rejected.forbiddenByRule[x.rule] = (rejected.forbiddenByRule[x.rule] ?? 0) + 1; remember(); return; }
      }
      if (found.size >= setCandidateEnd) { stopReason = 'CANDIDATE_LIMIT'; searcher.requestStop(); return; }
      found.set(smiles, [set.id]);
      outcome.newCandidates++;
    });
    let status: 'DONE' | 'PAUSED' | 'STOPPED' = 'PAUSED';
    if (searcher.rootRejection) status = 'DONE';
    const advance = async () => { while (status === 'PAUSED') {
      if (budget.shouldCancel?.()) { stopReason = 'CANCELLED'; break; }
      const t = now();
      if (t - started >= timeMs || t >= setDeadline) { stopReason = 'TIME_BUDGET'; break; }
      const left = setStateEnd - visited;
      const before = searcher.visited;
      status = searcher.run(Math.max(0, Math.min(CFG.stepsPerCheck, left)));
      visited += searcher.visited - before;
      if (status === 'PAUSED' && setStateEnd - visited <= 0) { stopReason = 'STATE_BUDGET'; break; }
      const t2 = now();
      if (budget.onProgress && t2 - lastProgress >= CFG.progressEveryMs) { lastProgress = t2; budget.onProgress({visited, candidates: found.size, elapsedMs: t2 - started, alternativeSetId: set.id}); }
      if (t2 - lastYield >= CFG.yieldEveryMs) { await yieldToEventLoop(); lastYield = now(); }
    } };
    await advance();
    // both are changed inside advance(), which the type checker does not see
    const statusNow = () => status as 'DONE' | 'PAUSED' | 'STOPPED', stopNow = () => stopReason as IncompleteReason | null;
    if (statusNow() === 'STOPPED' && !stopNow()) stopReason = 'CANDIDATE_LIMIT';
    leaves += searcher.leaves;
    outcome.visited = searcher.visited; outcome.leaves = searcher.leaves;
    const ended = stopNow();
    if (ended) {
      outcome.complete = false; outcome.incompleteReasons.push(ended); reasons.add(ended);
      // Only a global limit (or cancel / candidate cap) ends the whole request; a set that used up its own share lets the others run.
      const globalSpent = now() - started >= timeMs || maxStates - visited <= 0;
      if (ended === 'CANCELLED' || globalSpent || (ended === 'CANDIDATE_LIMIT' && found.size >= maxCandidates)) stopAll = true;
      else if (v1410Active() && (ended === 'STATE_BUDGET' || ended === 'TIME_BUDGET')) resumable.push(async leftOver => {
        const leavesBefore = searcher.leaves;
        stopReason = null;
        setDeadline = now() + Math.max(0, timeMs - (now() - started)) / leftOver;
        setStateEnd = visited + Math.max(0, Math.floor((maxStates - visited) / leftOver));
        setCandidateEnd = found.size + Math.max(1, Math.floor((maxCandidates - found.size) / leftOver));
        await advance();
        if (statusNow() === 'STOPPED' && !stopNow()) stopReason = 'CANDIDATE_LIMIT';
        leaves += searcher.leaves - leavesBefore;
        outcome.visited = searcher.visited; outcome.leaves = searcher.leaves;
        const again = stopNow();
        outcome.incompleteReasons = again ? [again] : [];
        outcome.complete = !again;
        if (again === 'CANCELLED') stopAll = true;
      });
    }
    else outcome.complete = true;
  }
  for (let i = 0; i < resumable.length && !stopAll && now() - started < timeMs && visited < maxStates; i++) await resumable[i](resumable.length - i);
  if (resumable.length) { for (const x of ['STATE_BUDGET', 'TIME_BUDGET', 'CANDIDATE_LIMIT', 'CANCELLED'] as const) if (!result.sets.some(o => o.incompleteReasons.includes(x))) reasons.delete(x); for (const o of result.sets) for (const x of o.incompleteReasons) reasons.add(x); }
  for (const q of queriesOf.values()) q.delete();
  if (reportLeafCost) result.stats.leafCost = leafCost;
  result.stats.visited = visited; result.stats.leaves = leaves;
  result.candidates = [...found.entries()].map(([smiles, alternativeSetIds]) => ({smiles, alternativeSetIds})).sort((a, b) => (a.smiles < b.smiles ? -1 : a.smiles > b.smiles ? 1 : 0));
  result.incompleteReasons = [...reasons];
  if (!result.sets.some(s => s.error === null && s.complete !== null)) {
    result.status = 'INVALID_REQUEST';
  } else result.status = reasons.size ? 'INCOMPLETE' : 'COMPLETE';
  return finish();
}
