import type {V121Fixture} from './v121Golden';

// v1.4.5: synthetic samples of docs/V145_DIASTEREOTOPIC_DESIGN.md §7 (positives D+1..D+6, negatives D-1..D-8). ALL VALUES ARE HAND-WRITTEN, NOT MEASURED: the shifts only follow the pattern of the design table
// (rows that the table leaves open were filled by the author so that the hydrogens add up to the formula). CDCl3, 400 MHz, a short IR peak table per functional group.
type P = {x: number; integration: number; multiplicity: string; isBroad?: boolean};
const p = (x: number, integration: number, multiplicity: string, isBroad = false): P => ({x, integration, multiplicity, ...(isBroad ? {isBroad: true} : {})});
const IR = {
  alcohol: [{x: 3350, y: 45, isBroad: true}, {x: 2930, y: 40}, {x: 2860, y: 55}, {x: 1450, y: 65}, {x: 1060, y: 30}],
  ester: [{x: 2970, y: 45}, {x: 2880, y: 60}, {x: 1735, y: 12}, {x: 1460, y: 70}, {x: 1180, y: 25}, {x: 1030, y: 60}],
  ketone: [{x: 2940, y: 40}, {x: 2865, y: 55}, {x: 1715, y: 10}, {x: 1450, y: 65}, {x: 1225, y: 70}],
  alkane: [{x: 2950, y: 35}, {x: 2870, y: 50}, {x: 1460, y: 60}, {x: 1380, y: 75}],
  arene: [{x: 3060, y: 70}, {x: 2930, y: 65}, {x: 1590, y: 60}, {x: 1480, y: 55}, {x: 750, y: 25}],
};
const fx = (id: string, description: string, targetSmiles: string, formula: string, peaks: P[], ir: {x: number; y: number; isBroad?: boolean}[]): V121Fixture => ({
  id, description, targetSmiles, formula, h1: {solvent: 'CDCl3', frequencyMHz: 400, peaks}, ir: {yAxis: 'transmittance percent', coverageCm1: [4000, 450], calibrated: true, peaks: ir},
});

export const DT_POS: V121Fixture[] = [
  fx('DT_P1_CHOL', 'D+1 cyclohexanol', 'OC1CCCCC1', 'C6H12O', [p(3.58, 1, 'm'), p(1.90, 2, 'm'), p(1.72, 2, 'm'), p(1.58, 1, 'm'), p(1.50, 1, 'br s', true), p(1.30, 2, 'm'), p(1.25, 2, 'm'), p(1.18, 1, 'm')], IR.alcohol),
  fx('DT_P2_MBOH', 'D+2 2-methyl-1-butanol (two pairs)', 'OCC(C)CC', 'C5H12O', [p(3.50, 1, 'dd'), p(3.42, 1, 'dd'), p(1.75, 1, 'm'), p(1.40, 1, 'm'), p(1.30, 1, 'br s', true), p(1.18, 1, 'm'), p(0.92, 3, 'd'), p(0.90, 3, 't')], IR.alcohol),
  fx('DT_P3_MCH', 'D+3 methylcyclohexane', 'CC1CCCCC1', 'C7H14', [p(1.70, 5, 'm'), p(1.30, 1, 'm'), p(1.20, 3, 'm'), p(0.90, 2, 'm'), p(0.85, 3, 'd')], IR.alkane),
  fx('DT_P3b_MCH', 'D+3 variant: methylcyclohexane with equal-integral axial / equatorial partners (the design table of D+3 has unequal integrals 5H / 3H / 2H and cannot be paired by O1)', 'CC1CCCCC1', 'C7H14', [p(1.72, 2, 'm'), p(1.66, 2, 'm'), p(1.60, 1, 'm'), p(1.30, 1, 'm'), p(1.20, 2, 'm'), p(1.18, 1, 'm'), p(0.90, 2, 'm'), p(0.85, 3, 'd')], IR.alkane),
  fx('DT_P3c_MCH', 'D+3 rebuilt (planner decision 2026-12-21): methylcyclohexane, 14 H, every diastereotopic CH2 pair split 1H+1H per CH2 (C2/C6 and C3/C5 are two equivalent CH2 each, so 2H+2H), shifts / multiplicities consistent', 'CC1CCCCC1', 'C7H14', [p(1.76, 2, 'm'), p(1.68, 2, 'm'), p(1.64, 1, 'm'), p(1.54, 1, 'm'), p(1.30, 2, 'm'), p(1.20, 2, 'm'), p(1.00, 1, 'm'), p(0.86, 3, 'd')], IR.alkane),
  fx('DT_P4_NBN', 'D+4 norbornane', 'C1CC2CCC1C2', 'C7H12', [p(1.50, 6, 'm'), p(1.20, 4, 'm'), p(1.10, 2, 'm')], IR.alkane),
  fx('DT_P5_EMB', 'D+5 ethyl 2-methylbutanoate', 'CCC(C)C(=O)OCC', 'C7H14O2', [p(4.12, 2, 'q'), p(2.38, 1, 'm'), p(1.65, 1, 'm'), p(1.45, 1, 'm'), p(1.25, 3, 't'), p(1.15, 3, 'd'), p(0.90, 3, 't')], IR.ester),
  fx('DT_P6_MCHONE', 'D+6 3-methylcyclohexanone', 'CC1CCCC(=O)C1', 'C7H12O', [p(2.35, 1, 'm'), p(2.30, 1, 'm'), p(2.25, 1, 'm'), p(2.05, 1, 'm'), p(2.00, 1, 'm'), p(1.95, 1, 'm'), p(1.90, 1, 'm'), p(1.70, 1, 'm'), p(1.35, 1, 'm'), p(1.02, 3, 'd')], IR.ketone),
];
export const DT_NEG: V121Fixture[] = [
  fx('DT_N1_DMP', 'D-1 2,3-dimethylpentane (two CH read as CH2?)', 'CCC(C)C(C)C', 'C7H16', [p(1.55, 1, 'm'), p(1.35, 1, 'm'), p(1.30, 1, 'm'), p(1.05, 1, 'm'), p(0.88, 3, 'd'), p(0.86, 3, 't'), p(0.84, 3, 'd'), p(0.82, 3, 'd')], IR.alkane),
  fx('DT_N2_EOH', 'D-2 ethanol, OCH2 split by hand', 'CCO', 'C2H6O', [p(3.70, 1, 'm'), p(3.60, 1, 'm'), p(2.00, 1, 'br s', true), p(1.22, 3, 't')], IR.alcohol),
  fx('DT_N3_CLT', 'D-3 2-chlorotoluene (aromatic 1H pairs)', 'Cc1ccccc1Cl', 'C7H7Cl', [p(7.35, 1, 'd'), p(7.25, 1, 'd'), p(7.15, 1, 't'), p(7.10, 1, 't'), p(2.35, 3, 's')], IR.arene),
  fx('DT_N4_IPA', 'D-4 2-propanol (a CH and an OH)', 'CC(C)O', 'C3H8O', [p(4.00, 1, 'm'), p(2.10, 1, 'br s', true), p(1.22, 6, 'd')], IR.alcohol),
  fx('DT_N5_BUOH', 'D-5 1-butanol (unequal integrals / acyclic CH2)', 'CCCCO', 'C4H10O', [p(3.64, 2, 't'), p(1.55, 2, 'm'), p(1.40, 2, 'm'), p(1.30, 1, 'br s', true), p(0.93, 3, 't')], IR.alcohol),
  fx('DT_N6_2BUOH', 'D-6 2-butanol (large shift difference)', 'CCC(C)O', 'C4H10O', [p(3.75, 1, 'm'), p(1.50, 2, 'm'), p(1.40, 1, 'br s', true), p(1.18, 3, 'd'), p(0.93, 3, 't')], IR.alcohol),
  fx('DT_N7_CHX', 'D-7 cyclohexane (bare ring, one singlet)', 'C1CCCCC1', 'C6H12', [p(1.43, 12, 's')], IR.alkane),
  fx('DT_N8_CHONE', 'D-8 cyclohexanone', 'O=C1CCCCC1', 'C6H10O', [p(2.35, 4, 'm'), p(1.85, 4, 'm'), p(1.70, 2, 'm')], IR.ketone),
];
