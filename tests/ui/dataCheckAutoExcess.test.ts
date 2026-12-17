// v1.4.4 stop 4 (decision 5 of document 89): more than 20 automatic marks on one ¹H picture → an amber hint in the data check. Only a hint: nothing is deleted, blocked or re-thresholded.
import {describe, expect, it} from 'vitest';
import type {SpectralPeak} from '../../src/types/spectrum';
import {AUTO_PEAK_EXCESS_LIMIT, buildDataCheck, type DataCheckSpectrum} from '../../src/ui/dataCheck';

const autoPeak = (i: number, extra: Partial<SpectralPeak> = {}): SpectralPeak => ({id: `a${i}`, x: 0.5 + i * 0.3, y: 50, detectionSource: 'AUTO_IMAGE_DETECTION', ...extra} as SpectralPeak);
const h1 = (n: number, extra: Partial<SpectralPeak> = {}): DataCheckSpectrum => ({
  sourceType: 'NUMERIC_EXPERIMENTAL', sourceFormat: 'CSV', nmrSolvent: 'CDCl3', spectrometerFrequencyMHz: 400,
  peaks: Array.from({length: n}, (_, i) => autoPeak(i, extra)),
});
const excess = (s: DataCheckSpectrum) => buildDataCheck({'1H_NMR': s}).items.find(i => i.id === 'auto-peaks-excess');

describe('data check: too many automatic marks on one ¹H picture', () => {
  it('the limit is 20', () => expect(AUTO_PEAK_EXCESS_LIMIT).toBe(20));
  it('20 automatic marks: no hint', () => expect(excess(h1(20))).toBeUndefined());
  it('21 automatic marks: an amber hint with the agreed wording', () => {
    const i = excess(h1(21))!;
    expect(i).toBeDefined();
    expect(i.level).toBe('warn');
    expect(i.text).toBe('自動標峰數量異常，可能是雜訊，請檢查或關閉自動標峰');
  });
  it('is only a line of the detail list: it does not enter the one-line summary or change the worst level', () => {
    const with21 = buildDataCheck({'1H_NMR': h1(21)});
    const with20 = buildDataCheck({'1H_NMR': h1(20)});
    expect(with21.summary.some(x => x.id === 'auto-peaks-excess')).toBe(false);
    expect(with21.worst).toBe(with20.worst);
  });
  it('marks the user edited (manual) or classified as solvent / noise are not counted', () => {
    const s = h1(21);
    const edited = {...s, peaks: s.peaks!.map((p, i) => (i < 1 ? {...p, manualEdited: true} : p))};
    expect(excess(edited)).toBeUndefined();
    const noise = {...s, peaks: s.peaks!.map((p, i) => (i < 1 ? {...p, userClassification: 'NOISE' as const} : p))};
    expect(excess(noise)).toBeUndefined();
  });
  it('confirmed automatic marks are still automatic marks', () => expect(excess(h1(21, {autoConfirmed: true}))).toBeDefined());
  it('only the ¹H picture counts: 21 automatic marks of an IR picture do not trigger it', () => {
    const r = buildDataCheck({IR: {...h1(21), modality: 'IR'} as DataCheckSpectrum});
    expect(r.items.some(i => i.id === 'auto-peaks-excess')).toBe(false);
  });
  it('nothing is removed: the data check reads the marks and leaves them as they were', () => {
    const s = h1(25);
    buildDataCheck({'1H_NMR': s});
    expect(s.peaks).toHaveLength(25);
  });
});
