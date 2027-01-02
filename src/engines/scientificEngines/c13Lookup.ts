import type {ParsedSmilesGraph} from '../chemistryEngine';
import {C13_RUNGS,c13SphereCodes} from './c13SphereCode';
import {v1510Active} from '../constraints/v1510Gate';
import {aromaticC13} from './c13Aromatic';
import {C13_TABLE,C13_TABLE_ENTRIES} from './c13Table';
// v1.5.0: 13C shifts from measured spectra (see scripts/nmrshiftdb2/buildC13Table.ts for how the table is made and for the source and licence of the data).
const SIGMA=Array.from({length:16},(_,i)=>.5*Math.pow(24,i/15));
let keys:Uint32Array|null=null,words:Uint16Array|null=null;
function load(){
 const raw=atob(C13_TABLE),k=new Uint32Array(C13_TABLE_ENTRIES),w=new Uint16Array(C13_TABLE_ENTRIES);let at=0,last=0;
 for(let i=0;i<C13_TABLE_ENTRIES;i++){let v=0,f=1,b=0;do{b=raw.charCodeAt(at++);v+=(b&127)*f;f*=128;}while(b&128);last+=v;k[i]=last;w[i]=raw.charCodeAt(at)|raw.charCodeAt(at+1)<<8;at+=2;}
 keys=k;words=w;
}
const find=(code:number)=>{let a=0,b=keys!.length-1;while(a<=b){const m=(a+b)>>1,k=keys![m];if(k===code)return words![m];if(k<code)a=m+1;else b=m-1;}return -1;};
/** Shift and expected error (about 68 % of held-out measurements lie within it) of every carbon of the graph; null where not even its direct neighbours are known. */
export function lookupC13(graph:ParsedSmilesGraph):(atom:number)=>{ppm:number;sigma:number;rung:number}|null{
 const at=tableC13(graph);if(!v1510Active())return at;
 // v1.5.1: an aromatic carbon has two estimates; each counts by its expected error. A carbon whose surroundings are known to the last rung keeps the table value. Both come from the same measurements, so the joint error is taken 1.6 times as large as for independent ones, and never below 0.9 ppm.
 const ring=aromaticC13(graph);return atom=>{const t=at(atom),r=t&&t.rung<C13_RUNGS.length-1?ring(atom):null;if(!t||!r)return t;const a=1/(t.sigma*t.sigma),b=1/(r.sigma*r.sigma);return {ppm:(t.ppm*a+r.ppm*b)/(a+b),sigma:Math.max(.9,1.6/Math.sqrt(a+b)),rung:t.rung};};
}
function tableC13(graph:ParsedSmilesGraph):(atom:number)=>{ppm:number;sigma:number;rung:number}|null{
 if(!keys)load();const codes=c13SphereCodes(graph);
 return atom=>{const c=codes(atom);for(let i=c.length-1;i>=0;i--){const w=find(c[i]);if(w>=0)return {ppm:(w>>4)*.08-40,sigma:SIGMA[w&15],rung:i};}return null;};
}
