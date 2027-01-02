import {c13MatchSettings} from '../constraints/v1510Gate';
import {globalPeakAssignment} from './globalPeakAssignment';
// v1.5.0: the two-way 13C comparison. Every observed line looks for a carbon of the candidate and every kind of carbon of the candidate looks for a line.
export interface C13Env {shiftPpm:number;uncertaintyPpm?:number;equivalentCarbonCount?:number;deptType?:string}
export interface C13Match {values:number[];missing:{env:number;value:number;weight:number}[]}
export function matchC13(observed:{ppm:number;share?:number|null}[],predicted:C13Env[]):C13Match{
 const C=c13MatchSettings(),total=predicted.reduce((t,p)=>t+(p.equivalentCarbonCount??1),0);
 // A vague prediction fits everything a little; the factor (sharp/width)^vague keeps that from being worth as much as a sharp one that fits.
 const worth=(x:number,p:C13Env)=>{const width=C.widthBase+C.widthFactor*(p.uncertaintyPpm??8);const q=((x-p.shiftPpm)/width)**2/2;return ((1-C.tail)*Math.exp(-q)+C.tail/(1+q))*Math.pow((C.widthBase+C.widthFactor*.5)/width,C.vague);};
 const matrix=observed.map(o=>predicted.map(p=>worth(o.ppm,p)*(o.share!=null&&total?Math.exp(-((o.share-(p.equivalentCarbonCount??1)/total)**2)/(2*.15**2)):1)));
 const pairs=globalPeakAssignment(matrix),used=new Set(pairs.values());
 return {values:observed.map((_,i)=>{const j=pairs.get(i);return j===undefined?0:matrix[i][j];}),
  // a carbon without a line of its own may share one (lines closer than the resolution fall together); a carbon without H gives a weak line that is often not marked
  missing:predicted.flatMap((p,j)=>used.has(j)||!observed.length?[]:[{env:j,value:C.shared*Math.max(...observed.map(o=>worth(o.ppm,p))),weight:p.deptType==='C'?C.missingQuaternary:C.missing}])};
}
