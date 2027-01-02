import {StructureParserAdapter} from '../chemistryEngine';
import {c13MatchSettings} from '../constraints/v1510Gate';
import {lookupC13} from '../scientificEngines/c13Lookup';
// v1.5.0: how far the 13C lines of a candidate are from the observed ones, for choosing which candidates are scored (NOT a score). Same width as the comparison in c13Matching.ts, but each side simply takes its nearest partner.
/** 0 = every line and every carbon has a partner at the expected place; 1 = none has. */
export function quickC13Distance(smiles:string,observed:readonly number[]):number{
 const graph=StructureParserAdapter.parseSmilesGraph(smiles).graph;if(!graph||!observed.length)return 1;
 const C=c13MatchSettings(),at=lookupC13(graph),lines=new Map<number,{ppm:number;width:number;h:number}>();
 for(const a of graph.atoms){if(a.element!=='C')continue;const p=at(a.index);const ppm=p?.ppm??NaN;if(p)lines.set(Math.round(ppm*50),{ppm,width:C.widthBase+C.widthFactor*p.sigma,h:a.totalHydrogens});}
 const L=[...lines.values()];if(!L.length)return 1;
 const worth=(x:number,l:{ppm:number;width:number})=>Math.exp(-((x-l.ppm)**2)/(2*l.width*l.width))*Math.pow((C.widthBase+C.widthFactor*.5)/l.width,C.vague);
 let sum=0,weight=0;
 for(const x of observed){sum+=C.weight*Math.max(...L.map(l=>worth(x,l)));weight+=C.weight;}
 // more observed lines than kinds of carbon can never be explained
 if(L.length<observed.length)weight+=C.weight*(observed.length-L.length);
 for(const l of L){const w=l.h?C.missing:C.missingQuaternary;sum+=w*Math.max(...observed.map(x=>worth(x,l)));weight+=w;}
 return 1-sum/weight;
}
