import type {ParsedSmilesGraph} from '../chemistryEngine';
import {aromaticCodes} from './c13AromaticCode';
import {C13_AROMATIC,C13_AROMATIC_ENTRIES} from './c13AromaticTable';
// v1.5.1: second estimate for an aromatic carbon (ring system + increments of its groups), fitted to measured spectra. It knows many more combinations of groups than the table of whole environments (c13Lookup.ts) holds.
let table:Map<number,{value:number;n:number}>|null=null;
function load(){const raw=atob(C13_AROMATIC),m=new Map<number,{value:number;n:number}>();let at=0,last=0;
 for(let i=0;i<C13_AROMATIC_ENTRIES;i++){let v=0,f=1,b=0;do{b=raw.charCodeAt(at++);v+=(b&127)*f;f*=128;}while(b&128);last+=v;const w=raw.charCodeAt(at)|raw.charCodeAt(at+1)<<8;m.set(last,{value:(w>32767?w-65536:w)*.02,n:Math.pow(2,raw.charCodeAt(at+2)/8)});at+=3;}table=m;return m;}
/** Shift and expected error of an aromatic carbon from increments; null when the ring system is not known. */
export function aromaticC13(graph:ParsedSmilesGraph):(atom:number)=>{ppm:number;sigma:number}|null{
 const T=table??load(),code=aromaticCodes(graph);
 return atom=>{const c=code(atom),base=c&&T.get(c.base);if(!c||!base)return null;let ppm=128+base.value,unknown=0;
  c.coarse.forEach((k,i)=>{const a=T.get(k),b=T.get(c.fine[i]);if(a)ppm+=a.value;else unknown++;if(b)ppm+=b.value;else unknown+=.5;});
  return {ppm,sigma:Math.sqrt(9+9*unknown+4/Math.sqrt(base.n))};};
}
