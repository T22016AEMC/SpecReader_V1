import {describe, expect, it} from 'vitest';
import {axisLabelRegion, buildAutoCalibration, detectAxisTicks, detectPlotFrame, parseAxisNumber, readAxisLabels, toTickReadings, type OcrWord} from '../../src/engines/imageAuto';
import {drawPlot, fixedOcr, idealWords, type PlotLayout} from './helpers';

// IR axis 4000–400 with the scale change at 2000: pixel of a value (ratio 2 below 2000)
const IR_VALUES = [4000, 3500, 3000, 2500, 2000, 1500, 1000, 500];
const irPixel = (v: number, left = 80.5, right = 950.5) => { const s = (right - left) / ((4000 - 2000) + 2 * (2000 - 400)); return v >= 2000 ? left + (4000 - v) * s : left + 2000 * s + (2000 - v) * 2 * s; };
const irLayout = (): PlotLayout => ({width: 1000, height: 500, left: 80.5, right: 950.5, top: 30.5, bottom: 420.5, frame: 'box', tickLen: 6, ticks: IR_VALUES.map(v => irPixel(v))});

const prepare = (l = irLayout()) => { const img = drawPlot(l); const frame = detectPlotFrame(img); const ticks = detectAxisTicks(img, frame); return {img, frame, ticks, l}; };
const word = (text: string, cx: number, conf = 95, y = 436): OcrWord => ({text, confidence: conf, bbox: {x0: cx - 11, y0: y, x1: cx + 11, y1: y + 9}});

describe('parseAxisNumber', () => {
  it.each([['4000', 4000], ['−1', -1], ['-1', -1], ['7.5', 7.5], ['12', 12], ['0', 0], ['220', 220], [' 3500 ', 3500], ['500.', 500]])('%s → %s', (t, v) => expect(parseAxisNumber(t as string)).toBe(v));
  it.each(['cm-1', 'ppm', '(cm-1)', '1.2.3', '0400', 'abc', '', '123456', '-'])('%s is not a number', t => expect(parseAxisNumber(t)).toBeNull());
});

describe('readAxisLabels', () => {
  it('reads every number and aligns it to the tick under it', async () => {
    const {img, frame, ticks, l} = prepare();
    const r = await readAxisLabels(img, frame, ticks, fixedOcr(idealWords(IR_VALUES, l.ticks, 420.5)));
    expect(r.labels.map(x => x.value)).toEqual(IR_VALUES);
    expect(r.labels.every(x => x.aligned)).toBe(true);
    r.labels.forEach((lab, i) => expect(Math.abs(lab.pixelX - l.ticks[i])).toBeLessThan(0.2));
  });
  it('a number whose text centre is more than 8 px from every tick keeps the centre of its text and is not aligned', async () => {
    const {img, frame, ticks, l} = prepare();
    const words = idealWords(IR_VALUES, l.ticks, 420.5);
    words[2].bbox.x0 += 20; words[2].bbox.x1 += 20;          // 20 px to the right
    words[5].bbox.x0 += 8; words[5].bbox.x1 += 8;             // exactly at the limit: still aligned
    words[6].bbox.x0 += 9.5; words[6].bbox.x1 += 9.5;         // beyond the limit
    const r = await readAxisLabels(img, frame, ticks, fixedOcr(words));
    const by = (v: number) => r.labels.find(x => x.value === v)!;
    expect(by(3000).aligned).toBe(false);
    expect(by(3000).pixelX).toBeCloseTo(l.ticks[2] + 20, 1);
    expect(by(1500).aligned).toBe(true);
    expect(by(1000).aligned).toBe(false);
    expect(by(1000).pixelX).toBeCloseTo(l.ticks[6] + 9.5, 1);
  });
  it('words that are not numbers go to the unit text; numbers on a second row (a title) are not tick labels', async () => {
    const {img, frame, ticks, l} = prepare();
    const words = [...idealWords(IR_VALUES, l.ticks, 420.5), word('Wavenumber', 400, 90, 462), word('(cm-1)', 470, 90, 462), word('1', 520, 60, 462)];
    const r = await readAxisLabels(img, frame, ticks, fixedOcr(words));
    expect(r.labels).toHaveLength(8);
    expect(r.unitText).toContain('Wavenumber');
    expect(r.unitText).toContain('(cm-1)');
  });
  it('an OCR that returns nothing gives an empty reading, not an error', async () => {
    const {img, frame, ticks} = prepare();
    const r = await readAxisLabels(img, frame, ticks, fixedOcr([]));
    expect(r.labels).toEqual([]);
    expect(r.unitText).toBe('');
  });
  it('the region handed to the OCR is below the longest outside tick and spans the plot width', () => {
    const {img, frame, ticks} = prepare();
    const reg = axisLabelRegion(img, frame, ticks);
    expect(reg.top).toBeGreaterThanOrEqual(421 + 6);
    expect(reg.bottom).toBe(500);
    expect(reg.left).toBeLessThan(80); expect(reg.right).toBeGreaterThan(950);
  });
  it('two numbers that fall on the same tick: the closer one is aligned, the other keeps its text centre', async () => {
    const {img, frame, ticks, l} = prepare();
    const words = [word('2000', l.ticks[4] + 1), word('3000', l.ticks[4] + 5)];
    const r = await readAxisLabels(img, frame, ticks, fixedOcr(words));
    expect(r.labels.filter(x => x.aligned)).toHaveLength(1);
    expect(r.labels.find(x => x.aligned)!.value).toBe(2000);
  });
});

describe('simulated OCR output → calibration', () => {
  const run = async (words: OcrWord[], modality: 'IR' = 'IR') => {
    const {img, frame, ticks} = prepare();
    const reading = await readAxisLabels(img, frame, ticks, fixedOcr(words));
    return buildAutoCalibration(modality, toTickReadings(reading), frame);
  };
  const ideal = () => idealWords(IR_VALUES, irLayout().ticks, 420.5);

  it('all correct → calibrated, with every tick trusted', async () => {
    const r = await run(ideal());
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.tickCount).toBe(8); expect(r.maxError).toBeLessThan(1); expect(r.scaleBreakAt2000).toBe(true); }
  });
  it('one number read wrongly (2500 read as 2600): that tick is dropped, the rest calibrate', async () => {
    const w = ideal(); w[3].text = '2600';
    const r = await run(w);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.tickCount).toBe(7);
      expect(r.rejected.map(x => x.value)).toContain(2600);
      expect(r.trusted.some(t => t.value === 2600)).toBe(false);
    }
  });
  it('one number missing → still calibrated with the others', async () => {
    const w = ideal(); w.splice(5, 1);
    const r = await run(w);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.tickCount).toBe(7);
  });
  it('extra noise words (letters, symbols, a stray number off the row) are ignored', async () => {
    const w = [...ideal(), word('|', 300, 30), word('lll', 360, 20), word('7', 610, 40, 470), word('ppm', 700, 50, 470)];
    const r = await run(w);
    expect(r.ok).toBe(true);
  });
  it('a stray number on the label row that fits no tick is read wrong and removed', async () => {
    const w = [...ideal(), word('1200', 700, 40)];   // 1200 at the pixel of the 1500…1000 gap
    const r = await run(w);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.trusted.some(t => t.value === 1200)).toBe(false);
  });
  it('the whole string read wrong (every digit off) → refuses, never a calibration', async () => {
    const w = ideal().map((x, i) => ({...x, text: ['3900', '3700', '3300', '2900', '2700', '2300', '1700', '700'][i]}));
    const r = await run(w);
    expect(r.ok).toBe(false);
  });
  it('the whole string read as rubbish → refuses with a reason', async () => {
    const r = await run(ideal().map(x => ({...x, text: 'xx'})));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason.length).toBeGreaterThan(5);
  });
  it('only two numbers read → refuses (needs three)', async () => {
    const r = await run(ideal().slice(0, 2));
    expect(r.ok).toBe(false);
  });
});
