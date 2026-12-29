import {V12_CONFIG} from '../constraints/v12Config';
import {v148Active} from '../constraints/v148Gate';
import {v1410Active} from '../constraints/v1410Gate';
import {v1411Active} from '../constraints/v1411Gate';
import {matchingSMARTSCached} from './rdkitAdapter';

/**
 * v1.4.7: rare linkages. The 1H and IR scores only ask "does this structure explain the peaks", so a ynol ether or a cyclobutadiene that happens to explain them stood level with (or above) an ordinary molecule.
 * Every rare linkage takes points off, unless the IR shows the band that linkage must have. Like the parsimony prior it is a SEPARATE item: the ledger is untouched, nothing is removed from the list.
 * Points and list: V12_CONFIG.oddity (ENGINEERING JUDGEMENT, NOT CALIBRATED).
 */
export interface OddityOutcome {penalty: number; labels: string[]}
export function oddityOf(smiles: string, irPositions: readonly number[], azine = false): OddityOutcome {
  const {maxPoints} = V12_CONFIG.oddity, rules = v148Active() ? [...V12_CONFIG.oddity.rules, ...V12_CONFIG.oddity.rulesV148, ...(v1410Active() ? V12_CONFIG.oddity.rulesV1410 : []), ...(v1411Active() ? V12_CONFIG.oddity.rulesV1411 : [])] : V12_CONFIG.oddity.rules;
  const hits = matchingSMARTSCached(smiles, rules.map(r => r.smarts)) ?? [];
  const counted = hits.map(i => rules[i]).filter(r => !r.irRange || !irPositions.some(v => v >= r.irRange![0] && v <= r.irRange![1]));
  // v1.4.8: the strongest IR band (1530–1590, see V12_CONFIG.azine) has no group in this candidate that gives it
  const A = V12_CONFIG.azine, unexplained = azine && !(matchingSMARTSCached(smiles, A.explains) ?? []).length;
  return {penalty: Math.min(maxPoints, counted.reduce((t, r) => t + r.points, 0) + (unexplained ? A.unexplainedPoints : 0)), labels: [...counted.map(r => r.label), ...(unexplained ? ['沒有能產生 1530–1590 最強 IR 帶的基團'] : [])]};
}
