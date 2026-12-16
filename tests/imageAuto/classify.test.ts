import {describe, expect, it} from 'vitest';
import {classifyModality, fileNameTokens, modalityFromAxis, modalityFromFileName, parseFileNameHints} from '../../src/engines/imageAuto';

const tick = (value: number, pixelX: number) => ({value, pixelX});
const IR_TICKS = [4000, 3500, 3000, 2500, 2000, 1500, 1000, 500].map((v, i) => tick(v, 100 + i * 100));
const H1_TICKS = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((v, i) => tick(v, 100 + i * 60));
const C13_TICKS = [220, 200, 180, 160, 140, 120, 100, 80, 60, 40, 20, 0].map((v, i) => tick(v, 100 + i * 60));
const MS_TICKS = [50, 100, 150, 200, 250, 300].map((v, i) => tick(v, 100 + i * 100));

describe('file name tokens', () => {
  it('splits at every non-alphanumeric character and drops the extension', () => {
    expect(fileNameTokens('xxx_1HNMR_DMSO.png')).toEqual(['xxx', '1HNMR', 'DMSO']);
    expect(fileNameTokens('C:\\data\\PMMA-IR (2).JPG')).toEqual(['PMMA', 'IR', '2']);
    expect(fileNameTokens('13C.NMR.v2.webp')).toEqual(['13C', 'NMR', 'v2']);
  });
});

describe('classifyModality: file name first', () => {
  const cases: [string, string][] = [
    ['PMMA_IR.png', 'IR'],
    ['PMMA_ir.png', 'IR'],
    ['sample FTIR 2024.jpg', 'IR'],
    ['ATR-spectrum.png', 'IR'],
    ['xxx_1HNMR_DMSO.png', '1H_NMR'],
    ['xxx_13CNMR_CDCl3.png', '13C_NMR'],
    ['compound3_1H.png', '1H_NMR'],
    ['compound3-13C.png', '13C_NMR'],
    ['compound3_HNMR.png', '1H_NMR'],
    ['compound3_CNMR.png', '13C_NMR'],
    ['proton_400MHz.png', '1H_NMR'],
    ['Carbon_100.png', '13C_NMR'],
    ['unknown_EIMS.png', 'MS'],
    ['sample-ESIMS.png', 'MS'],
    ['run7_MS.png', 'MS'],
    ['1HNMR.png', '1H_NMR'],
    ['13CNMR.png', '13C_NMR'],
    ['IR.png', 'IR'],
  ];
  it.each(cases)('%s → %s', (name, expected) => expect(modalityFromFileName(name)).toBe(expected));

  const none = ['spectrum.png', 'PMMA.png', 'PMMA_film.png', 'IMS_scan.png', 'chirp.png', 'miser.png', 'HMS.png', 'NMR.png', 'H-NMR.png', 'scan_0001.png', 'IRON.png', 'carbonyl.png', 'MSDS.png'];
  it.each(none)('%s has no recognisable token (only whole tokens count)', name => expect(modalityFromFileName(name)).toBeNull());

  it('names two modalities at once → conflict, not a guess', () => {
    expect(modalityFromFileName('IR_vs_MS.png')).toBe('CONFLICT');
    expect(modalityFromFileName('1H_13C_overlay.png')).toBe('CONFLICT');
  });
  it('the same modality twice is not a conflict', () => expect(modalityFromFileName('IR_FTIR.png')).toBe('IR'));
});

describe('classifyModality: axis text', () => {
  it('cm-1, cm⁻¹ and "wavenumber" → IR', () => {
    expect(modalityFromAxis({text: 'Wavenumber (cm-1)', ticks: []})).toBe('IR');
    expect(modalityFromAxis({text: 'cm⁻¹', ticks: []})).toBe('IR');
    expect(modalityFromAxis({text: 'WAVENUMBER', ticks: []})).toBe('IR');
    expect(modalityFromAxis({text: '(cm -1)', ticks: []})).toBe('IR');
  });
  it('m/z → MS', () => expect(modalityFromAxis({text: 'm/z', ticks: MS_TICKS})).toBe('MS'));
  it('ppm: the largest tick decides ¹H (≤ 16) or ¹³C (≥ 150)', () => {
    expect(modalityFromAxis({text: 'Chemical Shift (ppm)', ticks: H1_TICKS})).toBe('1H_NMR');
    expect(modalityFromAxis({text: 'δ (ppm)', ticks: C13_TICKS})).toBe('13C_NMR');
    expect(modalityFromAxis({text: 'ppm', ticks: [100, 80, 60, 40].map((v, i) => tick(v, i * 50))})).toBeNull();   // 16 < max < 150: not decidable
    expect(modalityFromAxis({text: 'ppm', ticks: []})).toBeNull();
  });
  it('without a unit word: 400–4000 in multiples of 100, falling from left to right → IR', () => {
    expect(modalityFromAxis({text: '', ticks: IR_TICKS})).toBe('IR');
  });
  it('without a unit word nothing else is guessed (rising 400–4000 ticks, ¹H-like ticks, too few ticks)', () => {
    expect(modalityFromAxis({text: '', ticks: [...IR_TICKS].reverse().map((t, i) => tick(t.value, 100 + i * 100))})).toBeNull();
    expect(modalityFromAxis({text: '', ticks: H1_TICKS})).toBeNull();
    expect(modalityFromAxis({text: '', ticks: IR_TICKS.slice(0, 2)})).toBeNull();
    expect(modalityFromAxis(null)).toBeNull();
  });
  it('a unit word beats the tick rule; two different unit words → conflict', () => {
    expect(modalityFromAxis({text: 'ppm', ticks: IR_TICKS})).toBeNull();
    expect(modalityFromAxis({text: 'cm-1 ppm', ticks: IR_TICKS})).toBe('CONFLICT');
  });
});

describe('classifyModality: combining the two', () => {
  it('file name and content agree', () => {
    const r = classifyModality('PMMA_IR.png', {text: 'Wavenumber (cm-1)', ticks: IR_TICKS});
    expect(r.modality).toBe('IR'); expect(r.byFileName).toBe('IR'); expect(r.byContent).toBe('IR');
  });
  it('only the file name (the OCR read nothing usable)', () => expect(classifyModality('xxx_1HNMR_DMSO.png', {text: '', ticks: []}).modality).toBe('1H_NMR'));
  it('only the content (file name says nothing)', () => {
    expect(classifyModality('scan_0001.png', {text: 'ppm', ticks: C13_TICKS}).modality).toBe('13C_NMR');
    expect(classifyModality('scan_0001.png', {text: 'm/z', ticks: MS_TICKS}).modality).toBe('MS');
  });
  it('file name and content contradict (PMMA_IR.png that shows ppm) → UNCERTAIN', () => {
    const r = classifyModality('PMMA_IR.png', {text: 'Chemical Shift (ppm)', ticks: H1_TICKS});
    expect(r.modality).toBe('UNCERTAIN');
    expect(r.reason).toContain('矛盾');
  });
  it('¹H file name on a ¹³C picture → UNCERTAIN', () => expect(classifyModality('x_1HNMR.png', {text: 'ppm', ticks: C13_TICKS}).modality).toBe('UNCERTAIN'));
  it('neither says anything → UNCERTAIN', () => {
    expect(classifyModality('scan.png', {text: 'abc', ticks: []}).modality).toBe('UNCERTAIN');
    expect(classifyModality('scan.png', null).modality).toBe('UNCERTAIN');
  });
  it('a file name naming two modalities → UNCERTAIN even if the content is clear', () => expect(classifyModality('IR_MS.png', {text: 'cm-1', ticks: []}).modality).toBe('UNCERTAIN'));
  it('PMMA is not MS, IMS is not MS, a "1H" inside a longer token is not ¹H', () => {
    expect(classifyModality('PMMA.png', null).modality).toBe('UNCERTAIN');
    expect(classifyModality('IMS_run.png', null).modality).toBe('UNCERTAIN');
    expect(classifyModality('PMMA_21H5.png', null).modality).toBe('UNCERTAIN');
  });
});

describe('file name hints: solvent and frequency', () => {
  it.each([
    ['sample_CDCl3_1H.png', 'CDCl3'], ['sample_cdcl3.png', 'CDCl3'],
    ['x_1HNMR_DMSO.png', 'DMSO-d6'], ['x_DMSO-d6_400.png', 'DMSO-d6'],
    ['x_D2O.png', 'D2O'], ['x_CD3OD.png', 'CD3OD'], ['x_C6D6.png', 'C6D6'], ['x_acetone-d6.png', 'Acetone-d6'],
  ])('%s → solvent %s', (name, solvent) => expect(parseFileNameHints(name).solvent).toBe(solvent));
  it('no solvent word, or two different solvents → nothing is filled', () => {
    expect(parseFileNameHints('sample_1H.png').solvent).toBeUndefined();
    expect(parseFileNameHints('CDCl3_vs_DMSO.png').solvent).toBeUndefined();
  });
  it.each([['x_90hz.png', 90], ['x_400MHz.png', 400], ['x_1H_400.png', 400], ['x_600mhz_CDCl3.png', 600], ['x_60.png', 60], ['x_1200MHz.png', 1200]])('%s → %s MHz', (name, f) => expect(parseFileNameHints(name).frequencyMHz).toBe(f));
  it.each(['x_59.png', 'x_1201MHz.png', 'x_13C.png', 'x_2024.png', 'x_1H.png', 'x.png'])('%s → no frequency (outside 60–1200 or not a number token)', name => expect(parseFileNameHints(name).frequencyMHz).toBeUndefined());
  it('a number with a unit beats a bare number; two different bare numbers are ambiguous', () => {
    expect(parseFileNameHints('run_100_400MHz.png').frequencyMHz).toBe(400);
    expect(parseFileNameHints('run_100_400.png').frequencyMHz).toBeUndefined();
  });
  it('both together', () => expect(parseFileNameHints('xxx_1HNMR_DMSO_500MHz.png')).toEqual({solvent: 'DMSO-d6', frequencyMHz: 500}));
});
