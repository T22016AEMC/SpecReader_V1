import {V12_CONFIG} from '../constraints/v12Config';
import type {CandidateScoreLedger} from './evidenceLedger';
// v1.5.1: a 13C score is only as good as the predicted shifts. A difference of a few points between two candidates is prediction error, not evidence, yet it used to be able to push a candidate off the first place it had without the 13C spectrum.
// So differences are measured from the candidate that leads WITHOUT 13C, and the first `deadband` points of each difference (either way) do not count. A clear difference counts as before, less the deadband.
// The modality scores that are shown stay as they are; only the total changes.
type Totals=Pick<CandidateScoreLedger,'modalityScores'|'modalityWeights'>;
/** The total without the 13C term; null when 13C is the only evidence. */
export function totalWithoutC13(l:Totals):number|null{let s=0,w=0;for(const m of Object.keys(l.modalityScores) as (keyof Totals['modalityScores'])[]){const v=l.modalityScores[m],k=l.modalityWeights[m]??0;if(m==='13C_NMR'||v==null||k<=0)continue;s+=v*k;w+=k;}return w?s/w:null;}
/** Points to add to the total of each candidate. `leader`: index of the best candidate without 13C. */
export function c13Allowance(ledgers:Totals[],leader:number):number[]{
 const at=ledgers[leader]?.modalityScores['13C_NMR'];if(at==null)return ledgers.map(()=>0);
 return ledgers.map(l=>{const c=l.modalityScores['13C_NMR'],k=l.modalityWeights['13C_NMR']??0;if(c==null||k<=0)return 0;const all=Object.entries(l.modalityScores).reduce((t,[m,v])=>t+(v==null?0:l.modalityWeights[m as keyof Totals['modalityWeights']]??0),0),d=c-at;return -Math.sign(d)*Math.min(Math.abs(d),V12_CONFIG.c13Deadband)*k/all;});
}
