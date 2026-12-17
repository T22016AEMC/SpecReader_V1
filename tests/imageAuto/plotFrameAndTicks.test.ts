import {describe, expect, it} from 'vitest';
import {detectAxisTicks, detectPlotFrame} from '../../src/engines/imageAuto';
import {blank, drawPlot, evenTicks, hline, vline, type PlotLayout} from './helpers';
import {SpectrumParser} from '../../src/engines/spectrumParser';

const layout = (o: Partial<PlotLayout> = {}): PlotLayout => ({width: 1000, height: 500, left: 80.5, right: 950.5, top: 30.5, bottom: 420.5, frame: 'box', tickLen: 6, ticks: evenTicks(80.5, 950.5, 11), ...o});

describe('detectPlotFrame', () => {
  it('finds all four sides of a box frame', () => {
    const f = detectPlotFrame(drawPlot(layout()));
    expect(f.status).toBe('DETECTED');
    expect(f.found).toEqual({bottom: true, left: true, right: true, top: true});
    expect(f.left).toBeCloseTo(80.5, 0); expect(f.right).toBeCloseTo(950.5, 0); expect(f.top).toBeCloseTo(30.5, 0); expect(f.bottom).toBeCloseTo(420.5, 0);
  });
  it('an axis line only (typical NMR): bottom, left and right come from the axis line, top is the fixed fraction', () => {
    const f = detectPlotFrame(drawPlot(layout({frame: 'axisOnly'})));
    expect(f.found.bottom).toBe(true);
    expect(f.found.top).toBe(false);
    // the ends of a line are whole pixels (a line that starts at 80.5 gives pixel 80)
    expect(Math.abs(f.left - 80.5)).toBeLessThanOrEqual(0.6); expect(Math.abs(f.right - 950.5)).toBeLessThanOrEqual(0.6); expect(f.bottom).toBeCloseTo(420.5, 0);
  });
  it('is shifted together with the picture (offset)', () => {
    const a = detectPlotFrame(drawPlot(layout()));
    const b = detectPlotFrame(drawPlot(layout({left: 100.5, right: 970.5, top: 50.5, bottom: 440.5, width: 1040, height: 520, ticks: evenTicks(100.5, 970.5, 11)})));
    expect(b.left - a.left).toBeCloseTo(20, 0); expect(b.right - a.right).toBeCloseTo(20, 0); expect(b.bottom - a.bottom).toBeCloseTo(20, 0); expect(b.top - a.top).toBeCloseTo(20, 0);
  });
  it('works at other resolutions (800×400 and 360×220)', () => {
    for (const [w, h] of [[800, 400], [360, 220]]) {
      const l = Math.round(w * 0.08) + 0.5, r = Math.round(w * 0.96) + 0.5, t = Math.round(h * 0.06) + 0.5, b = Math.round(h * 0.78) + 0.5;
      const f = detectPlotFrame(drawPlot({width: w, height: h, left: l, right: r, top: t, bottom: b, frame: 'box', tickLen: 4, ticks: evenTicks(l, r, 9)}));
      expect(f.status).toBe('DETECTED');
      expect(f.left).toBeCloseTo(l, 0); expect(f.right).toBeCloseTo(r, 0); expect(f.bottom).toBeCloseTo(b, 0);
    }
  });
  it('a curve baseline one row above the axis line is not taken for the axis', () => {
    const img = drawPlot(layout({frame: 'axisOnly'}));
    hline(img, 418.5, 82, 948, 1);   // as long as the axis line, two pixels above it
    expect(detectPlotFrame(img).bottom).toBeCloseTo(420.5, 0);
  });
  it('a thick (3 px) axis line gives its middle', () => {
    const img = blank(1000, 500);
    hline(img, 420.5, 80, 950, 3);
    expect(detectPlotFrame(img).bottom).toBeCloseTo(420.5, 0);
  });
  it('a picture without an axis line gets the fallback fractions and UNCERTAIN', () => {
    const f = detectPlotFrame(blank(800, 400));
    expect(f.status).toBe('UNCERTAIN');
    expect(f.found).toEqual({bottom: false, left: false, right: false, top: false});
    expect(f.left).toBe(Math.round(800 * 0.06)); expect(f.bottom).toBe(Math.round(400 * 0.86));
  });
  it('white on black is handled like black on white', () => {
    const img = drawPlot(layout());
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 - img.data[i]; }
    const f = detectPlotFrame(img);
    expect(f.status).toBe('DETECTED'); expect(f.bottom).toBeCloseTo(420.5, 0);
  });
  it('agrees with the existing bottom-edge detector on the bottom row and the axis ends', () => {
    const img = drawPlot(layout({frame: 'axisOnly'}), false);
    const old = SpectrumParser.detectPlotBoundariesFromPixels(img.data, img.width, img.height);
    const f = detectPlotFrame(img);
    expect(old.plotBoundaryStatus).toBe('DETECTED');
    expect(Math.abs(f.bottom - (old.plotBottomPx + 0.5))).toBeLessThan(1);
    expect(Math.abs(f.left - old.plotLeftPx)).toBeLessThan(1.5);
    expect(Math.abs(f.right - old.plotRightPx)).toBeLessThan(1.5);
  });
});

describe('detectAxisTicks', () => {
  const xs = evenTicks(80.5, 950.5, 11);
  it('finds every tick of a box frame with a sub-pixel position', () => {
    const l = layout({ticks: xs.map((x, i) => x + (i % 3) * 0.27)});   // fractional positions
    const img = drawPlot(l);
    const t = detectAxisTicks(img, detectPlotFrame(img));
    expect(t).toHaveLength(11);
    t.forEach((tick, i) => expect(Math.abs(tick.x - l.ticks[i])).toBeLessThan(0.15));
    expect(t.every(x => x.side === 'outside')).toBe(true);
  });
  it('is not confused by the peaks drawn above the axis line (axis line only)', () => {
    const img = drawPlot(layout({frame: 'axisOnly', ticks: xs}));
    const t = detectAxisTicks(img, detectPlotFrame(img));
    expect(t).toHaveLength(11);
  });
  it('finds ticks that point into the plot when there are none outside (with a box frame the two end ticks sit on the frame lines and are not separable)', () => {
    const img = drawPlot(layout({inside: true, ticks: xs, frame: 'axisOnly'}), false);
    const t = detectAxisTicks(img, detectPlotFrame(img));
    expect(t).toHaveLength(11);
    expect(t.every(x => x.side === 'inside')).toBe(true);
    const boxed = drawPlot(layout({inside: true, ticks: xs}), false);
    expect(detectAxisTicks(boxed, detectPlotFrame(boxed))).toHaveLength(9);
  });
  it('keeps only the long ticks when short minor ticks are mixed in', () => {
    const l = layout({ticks: xs});
    const img = drawPlot(l, false);
    for (let i = 0; i < xs.length - 1; i++) vline(img, (xs[i] + xs[i + 1]) / 2, 420.5, 420.5 + 3);
    const t = detectAxisTicks(img, detectPlotFrame(img));
    expect(t).toHaveLength(11);
  });
  it('shifted and at other resolutions', () => {
    for (const [w, h] of [[1450, 640], [800, 400], [360, 220]]) {
      const l = Math.round(w * 0.08) + 0.5, r = Math.round(w * 0.96) + 0.5, b = Math.round(h * 0.78) + 0.5;
      const ticks = evenTicks(l, r, 8).map(x => x + 0.31);
      const img = drawPlot({width: w, height: h, left: l, right: r, top: Math.round(h * 0.06) + 0.5, bottom: b, frame: 'box', tickLen: Math.max(4, Math.round(h * 0.012)), ticks});
      const found = detectAxisTicks(img, detectPlotFrame(img));
      expect(found, `${w}x${h}`).toHaveLength(8);
      found.forEach((tk, i) => expect(Math.abs(tk.x - ticks[i]), `${w}x${h} tick ${i}`).toBeLessThan(0.2));
    }
  });
  it('a picture with no ticks gives an empty list', () => {
    const img = drawPlot(layout({ticks: []}), false);
    expect(detectAxisTicks(img, detectPlotFrame(img))).toEqual([]);
  });
});
