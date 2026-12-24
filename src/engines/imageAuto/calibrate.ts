import {buildPiecewiseAxis, physicalFromPixel} from '../scientificEngines/axisCalibration';
import type {AutoCalibratedModality, AutoModality, TickReading} from './types';

/**
 * Automatic x-axis calibration from the ticks that were read (v1.4.4 stop 2). Pure; MS is not calibrated here.
 *  IR: ticks must be multiples of 100 in 400–4000 and fall from left to right. The knots are the ticks nearest to 4000, 3000, 2000, 1000, 500 (2–5 points) and the axis is made by the existing `buildPiecewiseAxis`.
 *      A tick that was read wrongly is found by "remove one, rebuild from the others, check the removed one" and dropped.
 *  ¹H, ¹³C: straight least-squares line value = a + b·pixel, same monotone rule, ¹H in −1…16 ppm, ¹³C with a largest tick of 150–240 ppm.
 *  Both: after dropping, at least 3 trusted ticks, spanning at least half of the plot width; every trusted tick within the tolerance; IR also needs ticks on both sides of 2000. Otherwise the result is a refusal with the reason; never a calibration.
 */
export const AUTO_CALIBRATION_CONFIG = {
  ir: {min: 400, max: 4000, step: 100, targets: [4000, 3000, 2000, 1000, 500], toleranceCm: 5, breakCm: 2000},
  h1: {min: -1, max: 16, tolerancePpm: 0.02},
  c13: {min: -20, max: 240, maxTickRange: [150, 240] as const, tolerancePpm: 0.3},
  minTrusted: 3,
  minSpanFraction: 0.5,
  minPixelSeparation: 3,
} as const;

export interface TrustedTick {value: number; pixelX: number; error: number; isKnot: boolean}
export interface RejectedTick {value: number; pixelX: number; reason: string}

export type AutoCalibrationSuccess = {
  ok: true;
  modality: AutoCalibratedModality;
  mode: 'PIECEWISE' | 'LINEAR';
  /** The points a calibration is built from: 2–5 knots for IR, the two end points of the fitted line for ¹H / ¹³C. */
  knots: {pixelX: number; physicalX: number}[];
  trusted: TrustedTick[];
  rejected: RejectedTick[];
  tickCount: number;
  maxError: number;
  unit: string;
  tolerance: number;
  slope?: number;
  intercept?: number;
  /** IR only: the tick at 2000 does not lie on the straight line of its neighbours, i.e. the axis changes scale there. */
  scaleBreakAt2000?: boolean;
};
export type AutoCalibrationFailure = {
  ok: false;
  modality: AutoModality;
  code: 'UNSUPPORTED_MODALITY' | 'TOO_FEW_TICKS' | 'NO_MONOTONE_TICKS' | 'TOO_FEW_TRUSTED' | 'NOT_SPANNING_2000' | 'SPAN_TOO_SMALL' | 'RANGE_INVALID' | 'ERROR_TOO_LARGE' | 'AXIS_REJECTED';
  reason: string;
  /** The readable, plausible ticks that survived the checks (may be fewer than needed): the page-2 input boxes are pre-filled from them. */
  trusted: TrustedTick[];
  rejected: RejectedTick[];
};
export type AutoCalibrationResult = AutoCalibrationSuccess | AutoCalibrationFailure;

const fmt = (v: number, d = 1) => String(Number(v.toFixed(d)));

/** Longest strictly falling run of values when the ticks are read from left to right; ties on count are broken by the sum of the confidences. */
export function longestFalling(ticks: TickReading[]): TickReading[] {
  const s = [...ticks].sort((a, b) => a.pixelX - b.pixelX);
  const n = s.length;
  const len = new Array<number>(n).fill(1), score = s.map(t => 1 + t.confidence / 1000), prev = new Array<number>(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    if (s[j].value > s[i].value && len[j] + 1 >= len[i]) {
      const sc = score[j] + 1 + s[i].confidence / 1000;
      if (len[j] + 1 > len[i] || sc > score[i]) { len[i] = len[j] + 1; score[i] = sc; prev[i] = j; }
    }
  }
  let bi = 0;
  for (let i = 1; i < n; i++) if (len[i] > len[bi] || (len[i] === len[bi] && score[i] > score[bi])) bi = i;
  const out: TickReading[] = [];
  for (let i = n > 0 ? bi : -1; i >= 0; i = prev[i]) out.push(s[i]);
  return out.reverse();
}

/** One reading per value and per pixel position: the more confident one stays. */
function dedupe(ticks: TickReading[]): TickReading[] {
  const sorted = [...ticks].sort((a, b) => b.confidence - a.confidence);
  const kept: TickReading[] = [];
  for (const t of sorted) {
    if (kept.some(k => k.value === t.value || Math.abs(k.pixelX - t.pixelX) < AUTO_CALIBRATION_CONFIG.minPixelSeparation)) continue;
    kept.push(t);
  }
  return kept.sort((a, b) => a.pixelX - b.pixelX);
}

/** The ticks nearest to 4000, 3000, 2000, 1000, 500 (one per target; the same tick for two targets counts once). */
export function pickIrKnots(ticks: TickReading[]): TickReading[] {
  if (ticks.length === 0) return [];
  const chosen = new Set<TickReading>();
  for (const target of AUTO_CALIBRATION_CONFIG.ir.targets) {
    let best = ticks[0];
    for (const t of ticks) {
      const d = Math.abs(t.value - target), bd = Math.abs(best.value - target);
      if (d < bd || (d === bd && t.confidence > best.confidence)) best = t;
    }
    chosen.add(best);
  }
  return [...chosen].sort((a, b) => a.pixelX - b.pixelX);
}

function irAxis(ticks: TickReading[]) {
  const knots = pickIrKnots(ticks);
  if (knots.length < 2) return null;
  const built = buildPiecewiseAxis(knots.map(k => ({pixelX: k.pixelX, physicalX: k.value})));
  return built.ok ? {knots, axis: built} : null;
}

/** Error of each tick when it is left out and the axis is rebuilt from the others (Infinity when the others cannot make an axis). */
function irLeaveOneOut(ticks: TickReading[]): number[] {
  return ticks.map((t, i) => {
    const rest = ticks.filter((_, j) => j !== i);
    const a = irAxis(rest);
    return a ? Math.abs(physicalFromPixel(a.axis.knots, t.pixelX) - t.value) : Infinity;
  });
}

function fail(modality: AutoModality, code: AutoCalibrationFailure['code'], reason: string, trusted: TrustedTick[] = [], rejected: RejectedTick[] = []): AutoCalibrationFailure {
  return {ok: false, modality, code, reason, trusted, rejected};
}
const asTrusted = (ticks: TickReading[], knots: TickReading[] = [], errors: number[] = []): TrustedTick[] =>
  ticks.map((t, i) => ({value: t.value, pixelX: t.pixelX, error: Number.isFinite(errors[i]) ? errors[i] : 0, isKnot: knots.includes(t)}));
const asRejected = (t: TickReading, reason: string): RejectedTick => ({value: t.value, pixelX: t.pixelX, reason});

function spanCheck(trusted: TickReading[], frame: {left: number; right: number}): boolean {
  const px = trusted.map(t => t.pixelX);
  return Math.max(...px) - Math.min(...px) >= AUTO_CALIBRATION_CONFIG.minSpanFraction * (frame.right - frame.left);
}

function buildIr(ticksIn: TickReading[], frame: {left: number; right: number}): AutoCalibrationResult {
  const C = AUTO_CALIBRATION_CONFIG, cfg = C.ir;
  const rejected: RejectedTick[] = [];
  const plausible = ticksIn.filter(t => {
    const ok = t.value >= cfg.min && t.value <= cfg.max && t.value % cfg.step === 0;
    if (!ok) rejected.push(asRejected(t, 'IR 刻度必須是 100 的倍數且介於 400–4000'));
    return ok;
  });
  const unique = dedupe(plausible);
  if (unique.length < C.minTrusted) return fail('IR', 'TOO_FEW_TICKS', `只讀到 ${unique.length} 個可用的 IR 刻度（需要至少 ${C.minTrusted} 個，且為 100 的倍數）。`, asTrusted(unique), rejected);
  let set = longestFalling(unique);
  for (const t of unique) if (!set.includes(t)) rejected.push(asRejected(t, '刻度順序不是由左到右遞減'));
  if (set.length < C.minTrusted) return fail('IR', 'NO_MONOTONE_TICKS', `讀到的刻度沒有三個以上由左到右遞減（IR 的波數應該由左到右遞減），可能讀錯。`, asTrusted(set), rejected);

  // Find the ticks that were read wrongly: leave one out, rebuild from the others, check the one left out. A wrong value also spoils the check of its neighbours (and most of all of the ends, which are extrapolated),
  // so the tick to drop is not simply the one with the largest error but the one whose removal leaves the set most consistent. Repeat until every tick is within the tolerance.
  // The tick at 2000 is not checked this way: when the scale changes there, its neighbours cannot predict it (it is the corner of the line), so it is exempt from the test (a wrong value at 2000 makes its neighbours disagree, and it can still be dropped as a candidate).
  const failing = (errs: number[], ticks: TickReading[]) => errs.reduce((acc, e, i) => (ticks[i].value !== cfg.breakCm && !(e <= cfg.toleranceCm) ? {n: acc.n + 1, worst: Math.max(acc.worst, Number.isFinite(e) ? e : 1e9)} : acc), {n: 0, worst: 0});
  let errors = irLeaveOneOut(set);
  while (set.length > C.minTrusted - 1 && failing(errors, set).n > 0) {
    let best = -1, bestScore = {n: Infinity, worst: Infinity};
    for (let i = 0; i < set.length; i++) {
      const rest = set.filter((_, j) => j !== i);
      const sc = failing(irLeaveOneOut(rest), rest);
      if (sc.n < bestScore.n || (sc.n === bestScore.n && sc.worst < bestScore.worst)) { best = i; bestScore = sc; }
    }
    if (best < 0) break;
    const e = errors[best];
    rejected.push(asRejected(set[best], `重建後驗算誤差 ${Number.isFinite(e) ? fmt(e) : '過大'} cm⁻¹，與其他刻度不一致，視為讀錯`));
    set = set.filter((_, i) => i !== best);
    errors = irLeaveOneOut(set);
  }
  const knots = pickIrKnots(set);
  const mark = (): TrustedTick[] => asTrusted(set, knots, errors);
  if (set.length < C.minTrusted) return fail('IR', 'TOO_FEW_TRUSTED', `剔除讀錯的刻度後只剩 ${set.length} 個可信刻度（需要至少 ${C.minTrusted} 個）。`, mark(), rejected);
  const values = set.map(t => t.value);
  if (!(Math.max(...values) > cfg.breakCm && Math.min(...values) < cfg.breakCm)) return fail('IR', 'NOT_SPANNING_2000', '可信刻度沒有橫跨 2000 cm⁻¹ 的兩側。', mark(), rejected);
  if (!spanCheck(set, frame)) return fail('IR', 'SPAN_TOO_SMALL', '可信刻度橫跨的範圍不到繪圖框寬度的一半。', mark(), rejected);
  const bad = set.findIndex((t, i) => t.value !== cfg.breakCm && !(errors[i] <= cfg.toleranceCm));
  if (bad >= 0) return fail('IR', 'ERROR_TOO_LARGE', `刻度 ${set[bad].value} 的驗算誤差超過 ${cfg.toleranceCm} cm⁻¹。`, mark(), rejected);
  const a = irAxis(set);
  if (!a) return fail('IR', 'AXIS_REJECTED', '刻度無法建成合法的座標軸（像素過近或順序不一致）。', mark(), rejected);
  const breakIdx = set.findIndex(t => t.value === cfg.breakCm);
  const breakErr = breakIdx >= 0 ? errors[breakIdx] : NaN;
  const trusted = mark().map((t, i) => (set[i].value === cfg.breakCm && !(errors[i] <= cfg.toleranceCm) ? {...t, error: 0} : t));
  return {
    ok: true, modality: 'IR', mode: 'PIECEWISE',
    knots: a.knots.map(k => ({pixelX: k.pixelX, physicalX: k.value})),
    trusted, rejected, tickCount: set.length,
    maxError: Math.max(0, ...trusted.map(t => t.error)),
    unit: 'cm⁻¹', tolerance: cfg.toleranceCm,
    scaleBreakAt2000: breakIdx >= 0 && !(breakErr <= cfg.toleranceCm),
  };
}

function lsq(ticks: TickReading[]): {slope: number; intercept: number} | null {
  const n = ticks.length;
  if (n < 2) return null;
  const mx = ticks.reduce((s, t) => s + t.pixelX, 0) / n, my = ticks.reduce((s, t) => s + t.value, 0) / n;
  let sxx = 0, sxy = 0;
  for (const t of ticks) { sxx += (t.pixelX - mx) ** 2; sxy += (t.pixelX - mx) * (t.value - my); }
  if (sxx < 1e-9) return null;
  const slope = sxy / sxx;
  return {slope, intercept: my - slope * mx};
}
const lsqResiduals = (ticks: TickReading[]) => { const f = lsq(ticks); return f ? ticks.map(t => Math.abs(f.intercept + f.slope * t.pixelX - t.value)) : ticks.map(() => Infinity); };
const lsqLeaveOneOut = (ticks: TickReading[]) => ticks.map((t, i) => { const f = lsq(ticks.filter((_, j) => j !== i)); return f ? Math.abs(f.intercept + f.slope * t.pixelX - t.value) : Infinity; });

function buildNmr(modality: '1H_NMR' | '13C_NMR', ticksIn: TickReading[], frame: {left: number; right: number}): AutoCalibrationResult {
  const C = AUTO_CALIBRATION_CONFIG;
  const range = modality === '1H_NMR' ? C.h1 : C.c13;
  const tol = modality === '1H_NMR' ? C.h1.tolerancePpm : C.c13.tolerancePpm;
  const name = modality === '1H_NMR' ? '¹H' : '¹³C';
  const rejected: RejectedTick[] = [];
  const plausible = ticksIn.filter(t => {
    const ok = t.value >= range.min && t.value <= range.max;
    if (!ok) rejected.push(asRejected(t, `${name} 刻度必須介於 ${range.min}–${range.max} ppm`));
    return ok;
  });
  const unique = dedupe(plausible);
  if (unique.length < C.minTrusted) return fail(modality, 'TOO_FEW_TICKS', `只讀到 ${unique.length} 個可用的 ${name} 刻度（需要至少 ${C.minTrusted} 個）。`, asTrusted(unique), rejected);
  let set = longestFalling(unique);
  for (const t of unique) if (!set.includes(t)) rejected.push(asRejected(t, '刻度順序不是由左到右遞減'));
  if (set.length < C.minTrusted) return fail(modality, 'NO_MONOTONE_TICKS', `讀到的刻度沒有三個以上由左到右遞減（${name} 的位移應該由左到右遞減），可能讀錯。`, asTrusted(set), rejected);

  let res = lsqResiduals(set);
  while (set.length > C.minTrusted - 1 && Math.max(...res) > tol) {
    // drop the tick whose removal leaves the line with the smallest worst residual
    let best = 0, bestMax = Infinity;
    for (let i = 0; i < set.length; i++) {
      const m = Math.max(...lsqResiduals(set.filter((_, j) => j !== i)));
      if (m < bestMax) { bestMax = m; best = i; }
    }
    const loo = lsqLeaveOneOut(set);
    rejected.push(asRejected(set[best], `擬合誤差過大（重建後驗算 ${fmt(loo[best], 3)} ppm，超過 ${tol}），視為讀錯`));
    set = set.filter((_, i) => i !== best);
    res = lsqResiduals(set);
  }
  const fit = lsq(set);
  const mark = (): TrustedTick[] => asTrusted(set, [], res);
  if (set.length < C.minTrusted || !fit) return fail(modality, 'TOO_FEW_TRUSTED', `剔除讀錯的刻度後只剩 ${set.length} 個可信刻度（需要至少 ${C.minTrusted} 個）。`, mark(), rejected);
  const top = Math.max(...set.map(t => t.value));
  if (modality === '13C_NMR' && (top < C.c13.maxTickRange[0] || top > C.c13.maxTickRange[1])) return fail(modality, 'RANGE_INVALID', `最大刻度 ${top} ppm 不在 ¹³C 合理範圍 ${C.c13.maxTickRange[0]}–${C.c13.maxTickRange[1]}。`, mark(), rejected);
  if (!spanCheck(set, frame)) return fail(modality, 'SPAN_TOO_SMALL', '可信刻度橫跨的範圍不到繪圖框寬度的一半。', mark(), rejected);
  if (Math.max(...res) > tol) return fail(modality, 'ERROR_TOO_LARGE', `刻度的擬合誤差超過 ${tol} ppm。`, mark(), rejected);
  const px = set.map(t => t.pixelX);
  const p0 = Math.min(...px), p1 = Math.max(...px);
  return {
    ok: true, modality, mode: 'LINEAR',
    knots: [p0, p1].map(p => ({pixelX: p, physicalX: fit.intercept + fit.slope * p})),
    trusted: mark(), rejected, tickCount: set.length, maxError: Math.max(...res), unit: 'ppm', tolerance: tol,
    slope: fit.slope, intercept: fit.intercept,
  };
}

/**
 * v1.4.8: second try for an IR axis when the check above refuses. That check rebuilds the axis from the other ticks and drops the one that disagrees, so on an axis that changes scale at 2000 ONE misread digit
 * (500 read as 300) made the correct 4000 and 3000 look wrong. Here the shape of an IR axis is used instead: a straight line, or two straight lines that meet at 2000. Every such axis that two ticks per side can define is
 * tried, and the one most readings agree with wins. It is accepted only when at least four readings agree, at least two thirds of all readings do, and no other axis does as well.
 */
export function fitIrAxis(ticksIn: TickReading[], frame: {left: number; right: number}): AutoCalibrationResult | null {
  const C = AUTO_CALIBRATION_CONFIG, cfg = C.ir, width = frame.right - frame.left;
  // the end labels stand under the frame lines, where no separate tick mark can be seen
  const snap = (t: TickReading): TickReading => { if (t.aligned) return t; const e = [frame.left, frame.right].find(x => Math.abs(x - t.pixelX) <= Math.max(4, width * 0.008)); return e === undefined ? t : {...t, pixelX: e}; };
  const ticks = dedupe(ticksIn.filter(t => t.value >= 0 && t.value <= 5000).map(snap));
  const good = ticks.filter(t => t.value >= cfg.min && t.value <= cfg.max && t.value % cfg.step === 0);
  if (good.length < 4 || !(width > 0)) return null;
  interface Fit {at: (x: number) => number; hits: TickReading[]; broken: boolean; err: number; /** pixel of 2000 on a broken axis */ corner: number}
  const judge = (at: (x: number) => number, broken: boolean, corner = NaN): Fit => {
    const hits: TickReading[] = []; let err = 0;
    for (const t of good) {
      // one pixel of the compressed half is several cm-1
      const perPx = Math.abs(at(t.pixelX + 0.5) - at(t.pixelX - 0.5)), e = Math.abs(at(t.pixelX) - t.value);
      if (e <= Math.max(cfg.toleranceCm, 1.6 * perPx)) { hits.push(t); err += e / Math.max(cfg.toleranceCm, perPx); }
    }
    return {at, hits, broken, err, corner};
  };
  const line = (a: TickReading, b: TickReading) => { const s = (b.value - a.value) / (b.pixelX - a.pixelX); return {s, at: (x: number) => a.value + s * (x - a.pixelX)}; };
  const lines = (set: TickReading[]) => set.flatMap((a, i) => set.slice(i + 1).map(b => line(a, b))).filter(l => l.s < 0);
  const fits: Fit[] = lines(good).map(l => judge(l.at, false));
  for (const l of lines(good.filter(t => t.value >= cfg.breakCm))) for (const r of lines(good.filter(t => t.value <= cfg.breakCm))) {
    const xl = (cfg.breakCm - l.at(0)) / l.s, xr = (cfg.breakCm - r.at(0)) / r.s;
    if (Math.abs(xl - xr) > 2.5) continue;
    fits.push(judge(x => (x <= (xl + xr) / 2 ? l.at(x) : r.at(x)), true, (xl + xr) / 2));
  }
  // a broken axis has one more free number, so it must explain one more tick than a straight one
  const worth = (f: Fit) => f.hits.length - (f.broken ? 0.5 : 0);
  fits.sort((a, b) => worth(b) - worth(a) || a.err - b.err);
  const best = fits[0];
  if (!best || best.hits.length < 4 || best.hits.length * 3 < ticks.length * 2) return null;
  const set = [...best.hits].sort((a, b) => a.pixelX - b.pixelX);
  // Every number must be checked by another one. On a broken axis a side with a single number (besides 2000) has a slope nothing confirms; only 4000 is let through, and only as the leftmost number of the picture (a 3000 read as 4000 has another number on its left).
  const above = set.filter(t => t.value > cfg.breakCm), below = set.filter(t => t.value < cfg.breakCm);
  if (!above.length || !below.length || !spanCheck(set, frame)) return null;
  const loneMax = above[0].value === cfg.max && !ticksIn.some(t => t.pixelX < above[0].pixelX - C.minPixelSeparation);
  if (best.broken && (below.length < 2 || (above.length < 2 && !loneMax))) return null;
  if (best.broken && !set.some(t => t.value === cfg.breakCm) && above.length + below.length < 5) return null;
  // another axis with as many readings that puts the ends of the plot elsewhere: undecided
  const far = (f: Fit) => [frame.left, frame.right].some(x => Math.abs(f.at(x) - best.at(x)) > 60);
  if (fits.some(f => f.hits.length >= best.hits.length && far(f))) return null;
  // the corner at 2000 belongs to the axis even when its number was not read
  const withCorner = best.broken && !set.some(t => t.value === cfg.breakCm) ? [...set, {value: cfg.breakCm, pixelX: best.corner, confidence: 0}].sort((x, y) => x.pixelX - y.pixelX) : set;
  const a = irAxis(withCorner);
  if (!a) return null;
  const errors = set.map(t => Math.abs(best.at(t.pixelX) - t.value));
  return {
    ok: true, modality: 'IR', mode: 'PIECEWISE', knots: a.knots.map(k => ({pixelX: k.pixelX, physicalX: k.value})), trusted: asTrusted(set, a.knots, errors),
    rejected: ticks.filter(t => !best.hits.some(h => h.pixelX === t.pixelX)).map(t => asRejected(t, `與其他 ${set.length} 個刻度排出的座標軸不合（這個位置應為 ${fmt(Math.round(best.at(t.pixelX) / 10) * 10, 0)}），視為讀錯`)),
    tickCount: set.length, maxError: Math.max(...errors), unit: 'cm⁻¹', tolerance: cfg.toleranceCm, scaleBreakAt2000: best.broken,
  };
}

export function buildAutoCalibration(modality: AutoModality, ticks: TickReading[], frame: {left: number; right: number}): AutoCalibrationResult {
  if (modality === 'MS') return fail('MS', 'UNSUPPORTED_MODALITY', 'MS 圖片本站不做自動校正。');
  const finite = ticks.filter(t => Number.isFinite(t.value) && Number.isFinite(t.pixelX));
  if (modality !== 'IR') return buildNmr(modality, finite, frame);
  const first = buildIr(finite, frame);
  return first.ok ? first : fitIrAxis(finite, frame) ?? first;
}
