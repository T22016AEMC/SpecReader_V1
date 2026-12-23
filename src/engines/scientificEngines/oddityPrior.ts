import {V12_CONFIG} from '../constraints/v12Config';
import {matchingSMARTSCached} from './rdkitAdapter';

/**
 * v1.4.7: rare linkages. The 1H and IR scores only ask "does this structure explain the peaks", so a ynol ether or a cyclobutadiene that happens to explain them stood level with (or above) an ordinary molecule.
 * Every rare linkage takes points off, unless the IR shows the band that linkage must have. Like the parsimony prior it is a SEPARATE item: the ledger is untouched, nothing is removed from the list.
 * Points and list: V12_CONFIG.oddity (ENGINEERING JUDGEMENT, NOT CALIBRATED).
 */
export interface OddityOutcome {penalty: number; labels: string[]}
export function oddityOf(smiles: string, irPositions: readonly number[]): OddityOutcome {
  const {rules, maxPoints} = V12_CONFIG.oddity;
  const hits = matchingSMARTSCached(smiles, rules.map(r => r.smarts)) ?? [];
  const counted = hits.map(i => rules[i]).filter(r => !r.irRange || !irPositions.some(v => v >= r.irRange![0] && v <= r.irRange![1]));
  return {penalty: Math.min(maxPoints, counted.reduce((t, r) => t + r.points, 0)), labels: counted.map(r => r.label)};
}
