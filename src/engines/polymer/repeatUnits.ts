/**
 * v1.4.9: the repeat units that are compared when the user ticks 「這是聚合物」.
 * They are BUILT from the ways polymers are made (vinyl addition, ring opening, polycondensation of two parts), not copied from a list of trade names: every backbone is combined with ordinary side groups or partners.
 *
 * Notation: SMILES of one unit with two marks, « behind the first and » behind the last backbone atom. Units can be written one after another; `cyclicOligomer` closes the chain on itself, so every unit is an inner unit
 * (no end groups) and the ordinary shift and band rules can be applied to it.
 */
export interface RepeatUnit {unit: string; family: string; name: string}

const vinylSides: [string, string][] = [
  // [side group, name part]
  ['c1ccccc1', '苯基'], ['c1ccc(C)cc1', '4-甲苯基'], ['c1ccc(O)cc1', '4-羥苯基'], ['c1ccc(OC)cc1', '4-甲氧苯基'], ['c1ccc(OC(C)=O)cc1', '4-乙醯氧苯基'], ['c1ccc(OC(C)(C)C)cc1', '4-第三丁氧苯基'], ['c1ccc(C(C)(C)C)cc1', '4-第三丁苯基'],
  ['c1ccc(Cl)cc1', '4-氯苯基'], ['c1cccc2ccccc12', '1-萘基'], ['c1ccc2ccccc2c1', '2-萘基'], ['c1ccncc1', '4-吡啶基'], ['c1ccccn1', '2-吡啶基'],
  ['C(=O)O', '羧基'], ['C(=O)OC', '甲酯'], ['C(=O)OCC', '乙酯'], ['C(=O)OCCC', '正丙酯'], ['C(=O)OC(C)C', '異丙酯'], ['C(=O)OCCCC', '正丁酯'], ['C(=O)OCC(C)C', '異丁酯'], ['C(=O)OC(C)(C)C', '第三丁酯'], ['C(=O)OCCCCCC', '正己酯'], ['C(=O)OCC(CC)CCCC', '2-乙基己酯'],
  ['C(=O)OC1CCCCC1', '環己酯'], ['C(=O)OCc1ccccc1', '苄酯'], ['C(=O)Oc1ccccc1', '苯酯'], ['C(=O)OCCO', '2-羥乙酯'], ['C(=O)OCCOC', '2-甲氧乙酯'], ['C(=O)OCC1CO1', '縮水甘油酯'], ['C(=O)OCCN(C)C', '2-二甲胺乙酯'], ['C(=O)OC1CCOC1=O', 'γ-丁內酯-α-酯'], ['C(=O)OC1(C)C2CC3CC(C2)CC1C3', '2-甲基-2-金剛烷酯'], ['C(=O)OC1CC2CCC1(C)C2(C)C', '異莰酯'],
  ['OC(C)=O', '乙醯氧基'], ['OC(=O)CC', '丙醯氧基'], ['OC(=O)c1ccccc1', '苯甲醯氧基'], ['O', '羥基'], ['OC', '甲氧基'], ['OCC', '乙氧基'], ['OCCCC', '正丁氧基'], ['OCC(C)C', '異丁氧基'],
  ['C#N', '氰基'], ['C(N)=O', '醯胺基'], ['C(=O)N(C)C', 'N,N-二甲基醯胺'], ['C(=O)NC(C)C', 'N-異丙基醯胺'], ['N1CCCC1=O', 'N-吡咯烷酮基'], ['n1ccnc1', '1-咪唑基'], ['n1c2ccccc2c2ccccc12', '9-咔唑基'], ['C(C)=O', '乙醯基'], ['Cl', '氯'],
];
const chain = (n: number) => 'C'.repeat(n);
/** –R– of a diol, with the marks left out; the two O are added by the caller */
const diols: [string, string][] = [
  [chain(2), '乙二醇'], [chain(3), '1,3-丙二醇'], [chain(4), '1,4-丁二醇'], [chain(5), '1,5-戊二醇'], [chain(6), '1,6-己二醇'], ['CC(C)', '1,2-丙二醇'], ['CC(C)(C)C', '新戊二醇'], ['CC1CCC(CC1)C', '1,4-環己烷二甲醇'], ['CCOCC', '二乙二醇'],
  ['c1ccc(cc1)', '對苯二酚'], ['c1cccc(c1)', '間苯二酚'], ['c1ccc(cc1)C(C)(C)c1ccc(cc1)', '雙酚 A'], ['c1ccc(cc1)Cc1ccc(cc1)', '雙酚 F'], ['c1ccc(cc1)c1ccc(cc1)', '4,4\'-聯苯二酚'],
];
const diacids: [string, string][] = [
  ['c1ccc(cc1)', '對苯二甲酸'], ['c1cccc(c1)', '間苯二甲酸'], ['c1ccc2cc(ccc2c1)', '2,6-萘二甲酸'], ['c1oc(cc1)', '2,5-呋喃二甲酸'], [chain(2), '丁二酸'], [chain(3), '戊二酸'], [chain(4), '己二酸'], [chain(7), '壬二酸'], [chain(8), '癸二酸'],
];
const diamines: [string, string][] = [
  [chain(4), '1,4-丁二胺'], [chain(6), '1,6-己二胺'], ['Cc1cccc(c1)C', '間苯二甲胺'], ['c1ccc(cc1)', '對苯二胺'], ['c1cccc(c1)', '間苯二胺'], ['c1ccc(cc1)Oc1ccc(cc1)', '4,4\'-二胺基二苯醚'], ['c1ccc(cc1)Cc1ccc(cc1)', '4,4\'-二胺基二苯甲烷'],
];
/** the first atom of a part gets the first mark (behind its ring digit) */
const first = (part: string): string => part.replace(/^([A-Za-z]\d?)/, '$1«');

/** Usual names. Everything else keeps the name put together from its parts. */
const USUAL: Record<string, string> = {
  '聚(乙烯基–苯基)': '聚苯乙烯（PS）',
  '聚(α-甲基乙烯基–苯基)': '聚(α-甲基苯乙烯)',
  '聚(乙烯基–羧基)': '聚丙烯酸（PAA）',
  '聚(α-甲基乙烯基–羧基)': '聚甲基丙烯酸',
  '聚(乙烯基–乙醯氧基)': '聚乙酸乙烯酯（PVAc）',
  '聚(乙烯基–羥基)': '聚乙烯醇（PVA）',
  '聚(乙烯基–氰基)': '聚丙烯腈（PAN）',
  '聚(乙烯基–氯)': '聚氯乙烯（PVC）',
  '聚(乙烯基–N-吡咯烷酮基)': '聚乙烯吡咯烷酮（PVP）',
  '聚(乙烯基–醯胺基)': '聚丙烯醯胺',
  '聚(乙烯基–N-異丙基醯胺)': '聚(N-異丙基丙烯醯胺)',
  '聚(乙烯基–N,N-二甲基醯胺)': '聚(N,N-二甲基丙烯醯胺)',
  '聚(乙烯基–4-羥苯基)': '聚(4-羥基苯乙烯)（PHS）',
  '聚(乙烯基–4-甲苯基)': '聚(4-甲基苯乙烯)',
  '聚(乙烯基–4-甲氧苯基)': '聚(4-甲氧基苯乙烯)',
  '聚(乙烯基–4-乙醯氧苯基)': '聚(4-乙醯氧基苯乙烯)',
  '聚(乙烯基–4-第三丁氧苯基)': '聚(4-第三丁氧基苯乙烯)',
  '聚(乙烯基–4-第三丁苯基)': '聚(4-第三丁基苯乙烯)',
  '聚(乙烯基–4-氯苯基)': '聚(4-氯苯乙烯)',
  '聚(乙烯基–2-吡啶基)': '聚(2-乙烯基吡啶)',
  '聚(乙烯基–4-吡啶基)': '聚(4-乙烯基吡啶)',
  '聚(乙烯基–9-咔唑基)': '聚(N-乙烯基咔唑)',
  '聚(乙烯基–甲氧基)': '聚(甲基乙烯基醚)',
  '聚(乙烯基–乙氧基)': '聚(乙基乙烯基醚)',
  '聚(α-甲基乙烯基–甲酯)': '聚甲基丙烯酸甲酯（PMMA）',
  '聚乙烯': '聚乙烯（PE）',
  '聚丙烯': '聚丙烯（PP）',
  '聚乙二醇': '聚乙二醇（PEG）',
  '聚二甲基矽氧烷': '聚二甲基矽氧烷（PDMS）',
  '聚(2,6-二甲基苯醚)': '聚(2,6-二甲基苯醚)（PPO）',
  '聚乳酸': '聚乳酸（PLA）',
  '聚己內酯': '聚己內酯（PCL）',
  '聚(3-羥基丁酸)': '聚(3-羥基丁酸)（PHB）',
  '聚酯（乙二醇＋對苯二甲酸）': '聚對苯二甲酸乙二酯（PET）',
  '聚酯（1,4-丁二醇＋對苯二甲酸）': '聚對苯二甲酸丁二酯（PBT）',
  '聚酯（1,4-丁二醇＋丁二酸）': '聚丁二酸丁二酯（PBS）',
  '聚碳酸酯（雙酚 A）': '雙酚 A 聚碳酸酯（PC）',
  '聚醯胺（1,6-己二胺＋己二酸）': '尼龍 66',
  '聚醯亞胺（均苯四甲酸二酐＋4,4\'-二胺基二苯醚）': '聚醯亞胺（PMDA–ODA）',
};
const usualName = (n: string): string => USUAL[n] ?? n.replace(/^聚\(乙烯基–(.+酯)\)$/, '聚丙烯酸$1').replace(/^聚\(α-甲基乙烯基–(.+酯)\)$/, '聚甲基丙烯酸$1');

export function repeatUnits(): RepeatUnit[] {
  const out: RepeatUnit[] = [], add = (family: string, name: string, unit: string) => out.push({family, name: usualName(name), unit});
  // ---- addition polymers -------------------------------------------------------------------------------------------------------
  add('聚烯烴', '聚乙烯', 'C«C»'); add('聚烯烴', '聚丙烯', 'C«C»(C)'); add('聚烯烴', '聚異丁烯', 'C«C»(C)(C)'); add('聚烯烴', '聚(1-丁烯)', 'C«C»(CC)'); add('聚烯烴', '聚(4-甲基-1-戊烯)', 'C«C»(CC(C)C)');
  for (const [s, n] of vinylSides) { add('乙烯基聚合物', `聚(乙烯基–${n})`, `C«C»(${s})`); add('乙烯基聚合物', `聚(α-甲基乙烯基–${n})`, `C«C»(C)(${s})`); }
  add('聚二烯', '1,4-聚丁二烯', 'C«C=CC»'); add('聚二烯', '1,4-聚異戊二烯', 'C«C(C)=CC»'); add('聚二烯', '1,2-聚丁二烯', 'C«C»(C=C)'); add('聚二烯', '聚氯丁二烯', 'C«C(Cl)=CC»');
  // ---- polyethers, siloxane ------------------------------------------------------------------------------------------------------
  for (const [n, name] of [[1, '聚甲醛'], [2, '聚乙二醇'], [3, '聚(1,3-丙二醇)'], [4, '聚四氫呋喃']] as [number, string][]) add('聚醚', name, n === 1 ? 'O«C»' : `O«${chain(n)}»`);
  add('聚醚', '聚(1,2-丙二醇)', 'O«CC»(C)'); add('聚矽氧烷', '聚二甲基矽氧烷', '[Si]«(C)(C)O»');
  add('聚芳醚', '聚苯醚', 'O«c1ccc»(cc1)'); add('聚芳醚', '聚(2,6-二甲基苯醚)', 'O«c1c(C)cc»(cc1C)');
  add('聚芳醚', '聚醚醚酮（PEEK）', 'O«c1ccc(cc1)Oc1ccc(cc1)C(=O)c1ccc»(cc1)'); add('聚芳硫醚', '聚苯硫醚', 'S«c1ccc»(cc1)');
  add('酚醛樹脂', '苯酚–甲醛（鄰,對位相連）', 'C«c1ccc(O)c»(c1)'); add('酚醛樹脂', '苯酚–甲醛（鄰,鄰位相連）', 'C«c1c(O)c»(ccc1)');
  add('酚醛樹脂', '對甲酚–甲醛', 'C«c1c(O)c»(cc(C)c1)'); add('酚醛樹脂', '間甲酚–甲醛', 'C«c1c(C)cc(O)c»(c1)');
  add('聚乙烯縮醛', '聚乙烯縮丁醛', 'C«C1CC»(OC(CCC)O1)');
  // ---- one-part polycondensates / ring opening -----------------------------------------------------------------------------------
  for (const [r, n] of [['C', '聚乙醇酸'], ['C(C)', '聚乳酸'], ['CC', '聚(3-羥基丙酸)'], ['C(C)C', '聚(3-羥基丁酸)'], ['CCC', '聚(4-羥基丁酸)'], ['CCCCC', '聚己內酯'], ['c1ccc(cc1)', '聚(4-羥基苯甲酸)']]) add('聚酯', n, `O«${r}C»(=O)`);
  for (const [k, n] of [[3, '尼龍 4'], [5, '尼龍 6'], [10, '尼龍 11'], [11, '尼龍 12']] as [number, string][]) add('聚醯胺', n, `N«${chain(k)}C»(=O)`);
  // ---- two-part polycondensates ---------------------------------------------------------------------------------------------------
  for (const [d, dn] of diols) {
    for (const [a, an] of diacids) add('聚酯', `聚酯（${dn}＋${an}）`, `O«${d}OC(=O)${a}C»(=O)`);
    add('聚碳酸酯', `聚碳酸酯（${dn}）`, `O«${d}OC»(=O)`);
  }
  for (const [d, dn] of diamines) for (const [a, an] of diacids) add('聚醯胺', `聚醯胺（${dn}＋${an}）`, `N«${d}NC(=O)${a}C»(=O)`);
  for (const [i, iname] of [['c1ccc(cc1)Cc1ccc(cc1)', 'MDI'], ['c1cc(ccc1C)', 'TDI'], [chain(6), 'HDI']]) for (const [d, dn] of diols.slice(0, 9)) add('聚胺酯', `聚胺酯（${iname}＋${dn}）`, `N«${i}NC(=O)O${d}OC»(=O)`);
  for (const [d, dn] of diamines.slice(1)) add('聚醯亞胺', `聚醯亞胺（均苯四甲酸二酐＋${dn}）`, `${first(d)}N6C(=O)c5cc(C7=O)c(cc5C6=O)C(=O)N7»`);
  return out;
}

/** Materials in everyday use. Used only to order units the data cannot tell apart. */
export const COMMON: ReadonlySet<string> = new Set([
  '聚乙烯（PE）', '聚丙烯（PP）', '聚異丁烯', '聚苯乙烯（PS）', '聚氯乙烯（PVC）',
  '聚乙酸乙烯酯（PVAc）', '聚乙烯醇（PVA）', '聚丙烯腈（PAN）', '聚乙烯吡咯烷酮（PVP）', '聚丙烯酸（PAA）',
  '聚甲基丙烯酸甲酯（PMMA）', '聚丙烯酸正丁酯', '聚(4-羥基苯乙烯)（PHS）', '1,4-聚丁二烯', '1,4-聚異戊二烯',
  '聚乙二醇（PEG）', '聚(1,2-丙二醇)', '聚四氫呋喃', '聚甲醛', '聚二甲基矽氧烷（PDMS）',
  '聚(2,6-二甲基苯醚)（PPO）', '聚醚醚酮（PEEK）', '聚苯硫醚', '聚乳酸（PLA）', '聚己內酯（PCL）',
  '聚(3-羥基丁酸)（PHB）', '尼龍 6', '尼龍 66', '聚對苯二甲酸乙二酯（PET）', '聚對苯二甲酸丁二酯（PBT）',
  '聚丁二酸丁二酯（PBS）', '雙酚 A 聚碳酸酯（PC）', '聚醯亞胺（PMDA–ODA）', '苯酚–甲醛（鄰,對位相連）', '間甲酚–甲醛',
]);

const strip = (u: string) => u.replace(/[«»]/g, '');
/** `*…*`: the repeat unit with its two open bonds (for the picture and for copying). */
export function openUnit(u: string): string {
  return u.replace('«', '(*)').replace('»', '(*)');
}
/** A ring of n units: as few as give a large ring (at least 9 backbone atoms, so that no strain or small-ring rule applies). */
export function cyclicOligomer(u: string, n: number): string {
  if (n === 1) return u.replace('«', '%90').replace('»', '%90');
  return Array.from({length: n}, (_, i) => (i === 0 ? u.replace('«', '%90').replace('»', '') : i === n - 1 ? u.replace('»', '%90').replace('«', '') : strip(u))).join('');
}
