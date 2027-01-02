import type {ParsedSmilesGraph} from '../chemistryEngine';
// v1.5.1: what an aromatic carbon's shift is put together from: the ring system itself seen from that carbon, plus one increment per group on the ring system (which group, how far away, in which ring).
// The fit (scripts/nmrshiftdb2/buildC13Aromatic.ts) and the predictor both use THIS function. Keys are 32-bit hashes of the texts built here.
type G=Pick<ParsedSmilesGraph,'atoms'>;
export const AROMATIC_MAX_ATOMS=14,AROMATIC_REACH=4;
const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
export interface AromaticCode {base:number;coarse:number[];fine:number[]}
export function aromaticCodes(g:G):(atom:number)=>AromaticCode|null{
 const ringMemo=new Map<number,number[][]>();
 // the aromatic five- and six-rings through an atom
 const rings=(a:number)=>{const hit=ringMemo.get(a);if(hit)return hit;const out:number[][]=[],walk=(p:number[])=>{for(const n of g.atoms[p[p.length-1]].neighbors){if(!n.isAromatic)continue;const y=n.toAtom;if(p.length>=5&&y===a&&p[1]<p[p.length-1])out.push(p);if(p.length<6&&!p.includes(y))walk([...p,y]);}};walk([a]);ringMemo.set(a,out);return out;};
 const fused=(a:number)=>rings(a).length>1,nextToFused=(a:number)=>g.atoms[a].neighbors.filter(n=>n.isAromatic&&fused(n.toAtom)).length;
 const group=(a:number,from:number,d:number):string=>{const x=g.atoms[a],kids=d>0?x.neighbors.filter(n=>n.toAtom!==from).map(n=>(n.isAromatic?'~':n.order)+group(n.toAtom,a,d-1)).sort():[];return `${x.element}${x.isAromatic?'a':''}${x.formalCharge||''}h${x.totalHydrogens}${d>0?`(${kids})`:''}`;};
 const skeleton=(x:number,from:number,d:number):string=>{const a=g.atoms[x],kids=d?a.neighbors.filter(n=>n.isAromatic&&n.toAtom!==from).map(n=>skeleton(n.toAtom,x,d-1)).sort():[];return `${a.element}${a.element==='N'&&a.neighbors.length+a.totalHydrogens===3?'3':''}${kids.length?`(${kids})`:''}`;};
 return atom=>{const at=g.atoms[atom];if(!at?.isAromatic||at.element!=='C')return null;
  const dist=new Map<number,number>([[atom,0]]);let front=[atom];while(front.length){const next:number[]=[];for(const x of front)for(const n of g.atoms[x].neighbors)if(n.isAromatic&&!dist.has(n.toAtom)){dist.set(n.toAtom,dist.get(x)!+1);next.push(n.toAtom);}front=next;if(dist.size>AROMATIC_MAX_ATOMS)return null;}
  const coarse:number[]=[],fine:number[]=[];
  for(const [x,d] of dist){if(d>AROMATIC_REACH)continue;for(const n of g.atoms[x].neighbors){if(n.isAromatic)continue;
   const same=rings(atom).filter(r=>r.includes(x)).map(r=>r.length).sort().join(''),where=d===0?'i':`${d}${same?`r${same}`:'x'}${fused(atom)?'F':''}${fused(x)?'F':''}`,a=g.atoms[n.toAtom];
   coarse.push(hash(`C${where}|${n.order}${a.element}${a.isAromatic?'a':''}${a.formalCharge||''}h${a.totalHydrogens}`));
   fine.push(hash(`T${where}|f${nextToFused(atom)}${nextToFused(x)}|${n.order}${group(n.toAtom,x,1)}`));}}
  return {base:hash(`K${skeleton(atom,-1,Math.min(8,dist.size))}`),coarse,fine};};
}
