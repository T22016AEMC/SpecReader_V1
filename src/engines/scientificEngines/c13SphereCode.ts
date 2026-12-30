import type {ParsedSmilesGraph} from '../chemistryEngine';
// v1.5.0: the code of a carbon's surroundings, one number per sphere (1 = the atom and its neighbours, 2 = one bond further …), the way HOSE codes work. The table builder and the predictor both use THIS function,
// so the two can never disagree. A code is a 32-bit hash of the rooted neighbour tree: element, aromaticity, attached H and charge of each atom, order and smallest ring of each bond; the order of the neighbours plays no part.
type SphereGraph=Pick<ParsedSmilesGraph,'atoms'>;
const mix=(h:number,k:number)=>{k=Math.imul(k,0xcc9e2d51);k=(k<<15)|(k>>>17);k=Math.imul(k,0x1b873593);h^=k;h=(h<<13)|(h>>>19);return (Math.imul(h,5)+0xe6546b64)|0;};
const fin=(h:number)=>{h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);return h^(h>>>16);};
const text=(s:string)=>{let h=7;for(let i=0;i<s.length;i++)h=mix(h,s.charCodeAt(i));return fin(h);};
/** Size of the smallest ring through the bond a–b (3–7; 8 = larger or none within reach is 0). */
const bondRing=(g:SphereGraph,a:number,b:number)=>{let front=[a];const seen=new Set([a]);for(let d=1;d<=6;d++){const next:number[]=[];for(const x of front)for(const n of g.atoms[x].neighbors){const y=n.toAtom;if(x===a&&y===b)continue;if(y===b)return d+1;if(!seen.has(y)){seen.add(y);next.push(y);}}front=next;}return 0;};
/** The rungs a shift is looked up on, coarse to fine. `soft` rungs leave out attached H and ring sizes, so an environment that the measured data do not hold exactly still finds its nearest relatives.
 * `ring`: for a carbon of an aromatic six-ring, which substituents sit on the ring atoms ortho, meta and para to it (depth 3 does not reach the para substituent, depth 4 asks for far more than that). */
export const C13_RUNGS=[{depth:1,soft:false},{depth:2,soft:true},{depth:2,soft:false},{depth:3,soft:true},{depth:3,soft:false},{depth:3,soft:false,ring:true},{depth:4,soft:false},{depth:5,soft:false}] as readonly {depth:number;soft:boolean;ring?:boolean}[];
export function c13SphereCodes(g:SphereGraph):(atom:number)=>number[]{
 const exact=g.atoms.map(a=>text(`${a.element}|${a.isAromatic?1:0}|${a.totalHydrogens}|${a.formalCharge}`)),loose=g.atoms.map(a=>text(`${a.element}|${a.isAromatic?1:0}|${a.formalCharge}`));
 const ring=new Map<string,number>();
 const bond=(a:number,b:number,order:number,arom:boolean,soft:boolean)=>{if(soft)return (arom?4:Math.round(order))*16+9;const k=a<b?`${a},${b}`:`${b},${a}`;let r=ring.get(k);if(r===undefined){r=bondRing(g,a,b);ring.set(k,r);}return (arom?4:Math.round(order))*16+r;};
 // branch(a, from, depth): hash of the tree that hangs on a when it is reached from `from`
 const memo=new Map<string,number>();
 const branch=(a:number,from:number,depth:number,soft:boolean):number=>{const key=`${a},${from},${depth},${soft?1:0}`,hit=memo.get(key);if(hit!==undefined)return hit;let h=mix(11,soft&&from>=0?loose[a]:exact[a]);
  if(depth>0){const kids=g.atoms[a].neighbors.filter(n=>n.toAtom!==from).map(n=>fin(mix(mix(3,bond(a,n.toAtom,n.order,n.isAromatic,soft&&from>=0)),branch(n.toAtom,a,depth-1,soft)))).sort((x,y)=>x-y);for(const k of kids)h=mix(h,k);}
  h=fin(h);memo.set(key,h);return h;};
 // the aromatic six-rings through an atom, each as the atom order starting there
 const sixRings=(a:number)=>{const out:number[][]=[],walk=(path:number[])=>{const x=path[path.length-1];for(const n of g.atoms[x].neighbors){const y=n.toAtom;if(!g.atoms[y].isAromatic)continue;if(path.length===6){if(y===a&&path[1]<path[5])out.push(path);}else if(!path.includes(y))walk([...path,y]);}};if(g.atoms[a].isAromatic)walk([a]);return out;};
 const kind=(a:number)=>{const x=g.atoms[a];return text(`${x.element}|${x.isAromatic?1:0}|${x.formalCharge}|${x.neighbors.map(n=>n.order>1&&!n.isAromatic?`${n.order}${g.atoms[n.toAtom].element}`:'').sort().join('')}`);};
 const pattern=(a:number)=>{const rs=sixRings(a);if(!rs.length)return null;
  return rs.map(r=>{const at=(i:number)=>{let h=text(g.atoms[r[i]].element);for(const k of g.atoms[r[i]].neighbors.filter(n=>!r.includes(n.toAtom)).map(n=>mix(kind(n.toAtom),n.isAromatic?4:Math.round(n.order))).sort((x,y)=>x-y))h=mix(h,k);return fin(h);};
   const own=g.atoms[a].neighbors.filter(n=>!r.includes(n.toAtom)).map(n=>branch(n.toAtom,a,1,true)).sort((x,y)=>x-y),pair=(i:number,j:number)=>[at(i),at(j)].sort((x,y)=>x-y);let h=17;for(const k of [...own,...pair(1,5),...pair(2,4),at(3)])h=mix(h,k);return fin(h);}).sort((x,y)=>x-y).reduce((h,k)=>mix(h,k),23);};
 return atom=>{let p:number|null|undefined;return C13_RUNGS.map((r,i)=>fin(mix(r.ring&&(p=p===undefined?pattern(atom):p)!==null?p:branch(atom,-1,r.depth,r.soft),i+1))>>>0);};
}
