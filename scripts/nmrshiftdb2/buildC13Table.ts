// v1.5.0: builds src/engines/scientificEngines/c13Table.ts from the records extract_c13.py writes.
//   npx tsx scripts/nmrshiftdb2/buildC13Table.ts <c13_records.jsonl> <c13Table.ts>            (add --holdout to print the errors on the held-out tenth instead of writing)
// Contains information from nmrshiftdb2 (www.nmrshiftdb.org), which is made available here under the nmrshiftdb2 Database License.
//
// One entry per environment code: the median shift of the molecules that hold it, pulled towards the next coarser rung (weight PULL observations), and an expected error.
// The tenth held out for the error estimate was fixed before any error was looked at: whole Murcko scaffolds, except for molecules with at most one ring, which are drawn one by one (they would otherwise be one single group).
import fs from 'node:fs';
import {StructureParserAdapter} from '../../src/engines/chemistryEngine';
import {C13_RUNGS,c13SphereCodes} from '../../src/engines/scientificEngines/c13SphereCode';

export interface C13Record {s:string;g:string;c:[number,number][]}
export const PULL=.5,KEEP_SMALL=12,DROP_BELOW=.8;
export const hashText=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
export const heldOut=(r:C13Record)=>hashText(r.g==='-'||(r.g.match(/\d/g)??[]).length<=2?r.s:r.g)%10===0;
export const median=(v:number[])=>{const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
/** Expected error of a rung before its own spread is known (ppm). */
const RUNG_SIGMA=[7,4.5,3.4,2.6,1.9,1.6,1.1,.9];
export const SIGMA_STEPS=Array.from({length:16},(_,i)=>.5*Math.pow(24,i/15));
export interface Entry {ppm:number;sigma:number;n:number;small:boolean;rung:number;parent:number|null}

export function buildEntries(records:C13Record[],keep:(r:C13Record)=>boolean){
 const seen=C13_RUNGS.map(()=>new Map<number,{v:number[];small:boolean;parent:number|null}>());let molecules=0,atoms=0;
 for(const r of records){if(!keep(r))continue;const g=StructureParserAdapter.parseSmilesGraph(r.s).graph;if(!g||r.c.some(([a])=>g.atoms[a]?.element!=='C'))continue;molecules++;atoms+=r.c.length;
  const code=c13SphereCodes(g),small=g.atoms.length<=KEEP_SMALL,mine=C13_RUNGS.map(()=>new Map<number,{v:number[];parent:number|null}>());
  for(const [a,v] of r.c)code(a).forEach((k,i,all)=>{const m=mine[i].get(k)??{v:[],parent:i?all[i-1]:null};m.v.push(v);mine[i].set(k,m);});
  mine.forEach((m,i)=>m.forEach((e,k)=>{const x=seen[i].get(k)??{v:[],small:false,parent:e.parent};x.v.push(e.v.reduce((p,q)=>p+q)/e.v.length);x.small||=small;seen[i].set(k,x);}));}
 const all:Map<number,Entry>[]=[];
 seen.forEach((m,i)=>{const out=new Map<number,Entry>();m.forEach((x,k)=>{const p=i&&x.parent!==null?all[i-1].get(x.parent)!:null,n=x.v.length,mid=median(x.v),ppm=p?(n*mid+PULL*p.ppm)/(n+PULL):mid;
  const spread=n>1?1.48*median(x.v.map(v=>Math.abs(v-mid))):0,prior=RUNG_SIGMA[i];out.set(k,{ppm,sigma:Math.sqrt(((n-1)*spread*spread+2*prior*prior)/(n+1)),n,small:x.small,rung:i,parent:x.parent});});all.push(out);});
 // What ships: every coarse entry; a fine one only when at least two molecules (or one small molecule) hold it and it says something its nearest kept ancestor does not.
 const kept=new Map<number,Entry>();
 all.forEach((m,i)=>m.forEach((e,k)=>{if(i>=3&&e.n<2&&!e.small)return;
  let j=i-1,pk=e.parent;while(j>=0&&pk!==null&&!kept.has(pk)){pk=all[j].get(pk)!.parent;j--;}
  const p=pk!==null?kept.get(pk):undefined;if(p&&Math.abs(p.ppm-e.ppm)<DROP_BELOW&&p.sigma<e.sigma*1.35)return;kept.set(k,e);}));
 return {kept,all,molecules,atoms};
}
const varint=(out:number[],v:number)=>{while(v>127){out.push((v&127)|128);v=Math.floor(v/128);}out.push(v);};
export function encode(kept:Map<number,Entry>){
 const keys=[...kept.keys()].sort((a,b)=>a-b),out:number[]=[];let last=0;
 for(const k of keys){const e=kept.get(k)!;varint(out,k-last);last=k;const v=Math.max(0,Math.min(4095,Math.round((e.ppm+40)/.08))),s=SIGMA_STEPS.reduce((b,x,i)=>Math.abs(Math.log(x/e.sigma))<Math.abs(Math.log(SIGMA_STEPS[b]/e.sigma))?i:b,0),w=v*16+s;out.push(w&255,w>>8);}
 return {bytes:Buffer.from(out),count:keys.length};
}
export function holdoutReport(records:C13Record[]){
 const {kept,molecules}=buildEntries(records,r=>!heldOut(r)),{bytes,count}=encode(kept);console.log(`trained on ${molecules} molecules, ${count} entries, ${(bytes.length/1024).toFixed(0)} KB (${(bytes.length*4/3/1024).toFixed(0)} KB as text)`);
 const groups=new Map<string,{e:number;s:number}[]>(),add=(k:string,x:{e:number;s:number})=>{const l=groups.get(k);if(l)l.push(x);else groups.set(k,[x]);};
 for(const r of records){if(!heldOut(r))continue;const g=StructureParserAdapter.parseSmilesGraph(r.s).graph;if(!g)continue;const code=c13SphereCodes(g),size=g.atoms.length<=16?'small':'large';
  for(const [a,v] of r.c){const at=g.atoms[a];if(at?.element!=='C')continue;const codes=code(a);let hit:Entry|undefined;for(let i=codes.length-1;i>=0&&!hit;i--)hit=kept.get(codes[i]);if(!hit){add('none',{e:0,s:1});continue;}
   const nb=at.neighbors.map(n=>({n,b:g.atoms[n.toAtom]})),kind=at.isAromatic?'aromatic':nb.some(x=>x.n.order===2&&x.b.element==='O')?'C=O':nb.some(x=>x.n.order===2)?'C=X':nb.some(x=>x.n.order===3)?'sp':nb.some(x=>x.b.element!=='C')?'sp3-X':'sp3',x={e:Math.abs(hit.ppm-v),s:hit.sigma};
   add('all',x);add(size,x);add(`${size} ${kind}`,x);add(`${size} rung${hit.rung}`,x);add(`sigma ${SIGMA_STEPS.reduce((b,y)=>Math.abs(y-hit!.sigma)<Math.abs(b-hit!.sigma)?y:b,SIGMA_STEPS[0]).toFixed(1).padStart(4)}`,x);}}
 for(const k of [...groups.keys()].sort()){const l=groups.get(k)!,e=l.map(x=>x.e).sort((a,b)=>a-b);console.log(`${k.padEnd(18)} n ${String(l.length).padStart(6)}  mean ${(e.reduce((a,b)=>a+b,0)/e.length).toFixed(2)}  median ${median(e).toFixed(2)}  68% ${e[Math.floor(.68*e.length)].toFixed(2)}  95% ${e[Math.floor(.95*e.length)].toFixed(1)}  expected ${(l.reduce((a,b)=>a+b.s,0)/l.length).toFixed(2)}`);}
}
const [,script,input,target]=process.argv;
if(script?.endsWith('buildC13Table.ts')&&input){
 const records=fs.readFileSync(input,'utf8').trim().split('\n').map(l=>JSON.parse(l) as C13Record);
 if(process.argv.includes('--holdout'))holdoutReport(records);
 else{const {kept,molecules,atoms}=buildEntries(records,()=>true),{bytes,count}=encode(kept);
  fs.writeFileSync(target,`// GENERATED by scripts/nmrshiftdb2/buildC13Table.ts — do not edit.\n// Contains information from nmrshiftdb2 (www.nmrshiftdb.org), which is made available here under the nmrshiftdb2 Database License\n// (https://nmrshiftdb.nmr.uni-koeln.de/nmrshiftdbhtml/nmrshiftdb2datalicense.txt; full text: tests/fixtures/v140/nmrshiftdb2/nmrshiftdb2datalicense.txt).\n// This table is a derivative database of nmrshiftdb2 and is made available only under that license, not under the Apache License of the program.\n// Derived values: median 13C shift and expected error per carbon environment (${count} environments from ${atoms} measured carbons of ${molecules} molecules; computed spectra excluded).\nexport const C13_TABLE_ENTRIES=${count};\nexport const C13_TABLE='${bytes.toString('base64')}';\n`);console.log(count,bytes.length);}
}
