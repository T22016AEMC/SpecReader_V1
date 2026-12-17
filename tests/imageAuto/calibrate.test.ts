import {describe, expect, it} from 'vitest';
import {AUTO_CALIBRATION_CONFIG, buildAutoCalibration, longestFalling, pickIrKnots, type TickReading} from '../../src/engines/imageAuto';
import {physicalFromPixel} from '../../src/engines/scientificEngines/axisCalibration';

const FRAME = {left: 80, right: 950};
const tk = (value: number, pixelX: number, confidence = 95): TickReading => ({value, pixelX, confidence});
/** IR axis 4000–400, `ratio` times as many pixels per cm⁻¹ below 2000 as above */
const irAxis = (ratio: number, left = 80, right = 950) => {
  const s = (right - left) / ((4000 - 2000) + ratio * (2000 - 400));
  return (v: number) => (v >= 2000 ? left + (4000 - v) * s : left + 2000 * s + (2000 - v) * ratio * s);
};
const IR_VALUES = [4000, 3500, 3000, 2500, 2000, 1500, 1000, 500];
const irTicks = (ratio = 2, jitter: number[] = []) => IR_VALUES.map((v, i) => tk(v, irAxis(ratio)(v) + (jitter[i] ?? 0)));
const h1Axis = (hi: number, lo: number, left = 80, right = 950) => (v: number) => left + ((hi - v) / (hi - lo)) * (right - left);

describe('longestFalling', () => {
  it('keeps the longest run that falls from left to right', () => {
    const r = longestFalling([tk(10, 100), tk(7, 200), tk(9, 250), tk(8, 300), tk(5, 400)]);
    expect(r.map(t => t.value)).toEqual([10, 9, 8, 5]);
  });
  it('is empty for no ticks and one tick for one', () => {
    expect(longestFalling([])).toEqual([]);
    expect(longestFalling([tk(5, 1)])).toHaveLength(1);
  });
});

describe('pickIrKnots', () => {
  it('takes the ticks nearest to 4000, 3000, 2000, 1000, 500', () => {
    expect(pickIrKnots(irTicks()).map(t => t.value)).toEqual([4000, 3000, 2000, 1000, 500]);
  });
  it('with 3500, 2500, 1500 and 500 only: nearest ones, no duplicates, 2–5 knots', () => {
    const k = pickIrKnots([3500, 2500, 1500, 500].map(v => tk(v, irAxis(2)(v))));
    expect(k.length).toBeGreaterThanOrEqual(2); expect(k.length).toBeLessThanOrEqual(5);
    expect(new Set(k).size).toBe(k.length);
  });
});

describe('buildAutoCalibration — IR', () => {
  it('2:1 axis, all ticks right: success, 5 knots through buildPiecewiseAxis, error well below 5 cm⁻¹', () => {
    const r = buildAutoCalibration('IR', irTicks(2), FRAME);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.mode).toBe('PIECEWISE');
    expect(r.knots.map(k => k.physicalX)).toEqual([4000, 3000, 2000, 1000, 500]);
    expect(r.tickCount).toBe(8);
    expect(r.maxError).toBeLessThan(0.01);
    expect(r.scaleBreakAt2000).toBe(true);
    const f = irAxis(2);
    for (const v of IR_VALUES) expect(Math.abs(physicalFromPixel(r.knots, f(v)) - v)).toBeLessThan(0.01);
  });
  it('even axis (no scale change): success, no break flagged', () => {
    const r = buildAutoCalibration('IR', irTicks(1), FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.scaleBreakAt2000).toBe(false);
  });
  it('small pixel jitter (±0.3 px) stays within 5 cm⁻¹', () => {
    const r = buildAutoCalibration('IR', irTicks(2, [0.3, -0.2, 0.25, -0.3, 0.1, -0.15, 0.2, -0.25]), FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.maxError).toBeLessThanOrEqual(5);
  });
  it('2500 read as 2600: dropped by leave-one-out, the calibration is still right at every real tick', () => {
    const ticks = irTicks(2); ticks[3].value = 2600;
    const r = buildAutoCalibration('IR', ticks, FRAME);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rejected.some(x => x.value === 2600)).toBe(true);
    const f = irAxis(2);
    for (const v of IR_VALUES) expect(Math.abs(physicalFromPixel(r.knots, f(v)) - v)).toBeLessThan(0.05);
  });
  it('a wrong KNOT value (3000 read as 3100) is found and dropped too', () => {
    const ticks = irTicks(2); ticks[2].value = 3100;
    const r = buildAutoCalibration('IR', ticks, FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.knots.every(k => k.physicalX !== 3100)).toBe(true);
  });
  it('two wrong reads (3500→3600, 1500→1400) are both dropped', () => {
    const ticks = irTicks(2); ticks[1].value = 3600; ticks[5].value = 1400;
    const r = buildAutoCalibration('IR', ticks, FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.tickCount).toBe(6);
  });
  it('values that are not multiples of 100, or outside 400–4000, are ignored (not counted as wrong reads)', () => {
    const ticks = [...irTicks(2), tk(4050, 60), tk(250, 960), tk(1234, 500)];
    const r = buildAutoCalibration('IR', ticks, FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.tickCount).toBe(8);
  });
  it('ticks that rise from left to right (not an IR wavenumber axis) are refused', () => {
    const ticks = IR_VALUES.map((v, i) => tk(v, 100 + (IR_VALUES.length - 1 - i) * 100));
    const r = buildAutoCalibration('IR', ticks, FRAME);
    expect(r.ok).toBe(false);
  });
  it('fewer than three trusted ticks → refuses and says how many were usable', () => {
    const r = buildAutoCalibration('IR', irTicks(2).slice(0, 2), FRAME);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('TOO_FEW_TICKS'); expect(r.reason).toContain('2'); }
  });
  it('ticks all on one side of 2000 → refuses', () => {
    const r = buildAutoCalibration('IR', irTicks(2).filter(t => t.value > 2000), FRAME);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('NOT_SPANNING_2000');
  });
  it('ticks that cover less than half of the plot width → refuses', () => {
    const t = irTicks(1).filter(x => [3000, 2500, 2000, 1500].includes(x.value));
    const r = buildAutoCalibration('IR', t, FRAME);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('SPAN_TOO_SMALL');
  });
  it('a refusal never carries a calibration, but lists the readable ticks for pre-filling', () => {
    const r = buildAutoCalibration('IR', irTicks(2).filter(t => t.value > 2000), FRAME);
    expect(r.ok).toBe(false);
    expect((r as any).knots).toBeUndefined();
    if (!r.ok) expect(r.trusted.length).toBe(4);
  });
  it('the whole string wrong (every value shifted by 100 except the first): refuses', () => {
    const wrong = [4000, 3400, 2900, 2300, 1900, 1300, 800, 100].map((v, i) => tk(v, irAxis(2)(IR_VALUES[i])));
    const r = buildAutoCalibration('IR', wrong, FRAME);
    expect(r.ok).toBe(false);
  });
  it('a tick error above 5 cm⁻¹ in the pixel position is not accepted silently (a 40 px error at 3500)', () => {
    const ticks = irTicks(2); ticks[1].pixelX += 40;
    const r = buildAutoCalibration('IR', ticks, FRAME);
    if (r.ok) expect(r.trusted.some(t => t.value === 3500)).toBe(false);
  });
  it('MS is never calibrated by this stop', () => {
    const r = buildAutoCalibration('MS', irTicks(2), FRAME);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('UNSUPPORTED_MODALITY');
  });
  it('configuration matches the written rule', () => {
    expect(AUTO_CALIBRATION_CONFIG.ir.toleranceCm).toBe(5);
    expect(AUTO_CALIBRATION_CONFIG.h1.tolerancePpm).toBe(0.02);
    expect(AUTO_CALIBRATION_CONFIG.c13.tolerancePpm).toBe(0.3);
    expect(AUTO_CALIBRATION_CONFIG.minTrusted).toBe(3);
    expect(AUTO_CALIBRATION_CONFIG.minSpanFraction).toBe(0.5);
  });
});

describe('buildAutoCalibration — ¹H and ¹³C', () => {
  const h1 = (hi: number, lo: number, step = 1) => { const f = h1Axis(hi, lo); const out: TickReading[] = []; for (let v = hi; v >= lo; v -= step) out.push(tk(v, f(v))); return out; };
  it.each([[12, 0], [10, 0], [14, -1]])('¹H %s to %s ppm: straight line, error far below 0.02', (hi, lo) => {
    const r = buildAutoCalibration('1H_NMR', h1(hi, lo), FRAME);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.mode).toBe('LINEAR');
    expect(r.maxError).toBeLessThan(0.001);
    expect(r.slope).toBeLessThan(0);
    expect(r.knots).toHaveLength(2);
    const f = h1Axis(hi, lo);
    for (let v = lo; v <= hi; v++) expect(Math.abs(r.intercept! + r.slope! * f(v) - v)).toBeLessThan(0.001);
  });
  it('¹³C 0–220 ppm in steps of 20', () => {
    const f = h1Axis(220, 0);
    const t = Array.from({length: 12}, (_, i) => tk(220 - i * 20, f(220 - i * 20)));
    const r = buildAutoCalibration('13C_NMR', t, FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.maxError).toBeLessThan(0.01); expect(r.unit).toBe('ppm'); }
  });
  it('one number read wrongly (7 → 1) is removed', () => {
    const t = h1(12, 0); t[5].value = 1;
    const r = buildAutoCalibration('1H_NMR', t, FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.rejected.length).toBeGreaterThanOrEqual(1);
  });
  it('¹H values above 16 are not plausible; a ¹H axis labelled 0–200 is refused', () => {
    const f = h1Axis(200, 0);
    const t = [200, 150, 100, 50, 0].map(v => tk(v, f(v)));
    expect(buildAutoCalibration('1H_NMR', t, FRAME).ok).toBe(false);
  });
  it('a ¹³C axis whose largest tick is 100 is refused (needs 150–240)', () => {
    const f = h1Axis(100, 0);
    const t = [100, 80, 60, 40, 20, 0].map(v => tk(v, f(v)));
    const r = buildAutoCalibration('13C_NMR', t, FRAME);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('RANGE_INVALID');
  });
  it('a pixel error of 3 px on one ¹H tick is dropped (the tolerance is 0.02 ppm ≈ 1.7 px here)', () => {
    const t = h1(12, 0); t[4].pixelX += 3;
    const r = buildAutoCalibration('1H_NMR', t, FRAME);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.trusted.some(x => x.value === t[4].value)).toBe(false); expect(r.maxError).toBeLessThanOrEqual(0.02); }
  });
  it('ticks that cover less than half the width → refuses', () => {
    const t = h1(12, 0).filter(x => x.value <= 4 && x.value >= 1);
    expect(buildAutoCalibration('1H_NMR', t, FRAME).ok).toBe(false);
  });
  it('ticks that rise from left to right → refuses', () => {
    const f = h1Axis(12, 0);
    const t = [0, 2, 4, 6, 8, 10, 12].map(v => tk(v, f(12 - v)));
    expect(buildAutoCalibration('1H_NMR', t, FRAME).ok).toBe(false);
  });
});
