import {ChemistryEngine} from '../../src/engines/chemistryEngine';
import {IREngine} from '../../src/engines/irEngine';
import {NMRGraphPredictor} from '../../src/engines/scientificEngines/nmrAtomicEnvironmentModel';
import {fixtureSpectra} from '../helpers/v121Golden';

/** v1.4.7: main IR bands (cm⁻¹, %T) of N compounds. The program's own IR prediction has no N–H pair, no amide position and no nitro pair, so the sweep could not see N at all; it also puts the C=C of styrene (1630) at 1655, among the C=O bands. Typical handbook positions. */
const TYPICAL_IR: Record<string, [number, number, 'broad'?][]> = {
  'Nc1ccccc1': [[3430, 45], [3354, 40], [3036, 60], [1621, 15], [1601, 25], [1499, 10], [1276, 25], [882, 50], [753, 10], [692, 15]],
  'N#Cc1ccccc1': [[3066, 60], [2229, 35], [1599, 60], [1491, 35], [1447, 35], [758, 5], [688, 8]],
  'O=[N+]([O-])c1ccccc1': [[3080, 65], [1607, 55], [1522, 8], [1347, 5], [852, 30], [704, 10]],
  'CC(N)=O': [[3350, 25], [3180, 20], [1680, 10], [1395, 30]],
  'CN(C)C=O': [[2930, 50], [1675, 5], [1388, 25], [1092, 30], [659, 40]],
  'C=Cc1ccccc1': [[3083, 60], [3027, 55], [1630, 50], [1601, 65], [1576, 70], [1495, 35], [1449, 40], [1413, 60], [991, 25], [908, 15], [776, 10], [698, 8]],
  'C=Cc1ccc(O)cc1': [[3350, 35, 'broad'], [1630, 50], [1607, 35], [1511, 10], [1240, 15], [990, 35], [903, 30], [840, 15]],
  'CN1CCCC1=O': [[2940, 50], [2880, 55], [1685, 5], [1403, 35], [1299, 35]],
};

/** The ideal 1H + IR tables of a structure: what the program itself predicts for it. */
export function tables(smiles: string): {spectra: any; formula: string} {
  const st: any = ChemistryEngine.parseStructureInput({smiles} as any);
  const byShift = new Map<string, any>();
  for (const e of NMRGraphPredictor.predict1HFromStructureGraph(st, {solvent: 'CDCl3'} as any).environments as any[]) {
    const key = e.shiftPpm.toFixed(2) + (e.isExchangeable ? 'x' : ''), q = byShift.get(key);
    if (q) { q.integration += e.integration; q.multiplicity = 'm'; }
    else byShift.set(key, {x: Number(e.shiftPpm.toFixed(2)), integration: e.integration, multiplicity: e.isExchangeable ? 'br s' : e.multiplicity, j: [], isBroad: Boolean(e.isExchangeable)});
  }
  // The predicted y is a band strength (85 strong, 45 medium); the fixture reads y as %T, so it is turned over (until v1.4.6 the strong bands were read as the weak ones).
  const ir = TYPICAL_IR[smiles]?.map(([x, y, broad]) => ({x, y, ...(broad ? {isBroad: true} : {})})) ?? IREngine.predictIRFromStructure(st).spectrum.peaks.map((p: any) => ({x: p.x, y: 100 - p.y, ...(p.x > 3150 && /O-?H|O–H/.test(p.assignment ?? p.label ?? '') ? {isBroad: true} : {})}));
  return {formula: st.molecularFormula, spectra: fixtureSpectra({h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks: [...byShift.values()]}, ir: {coverageCm1: [4000, 400], peaks: ir}} as any, {denseBaseline: true})};
}
