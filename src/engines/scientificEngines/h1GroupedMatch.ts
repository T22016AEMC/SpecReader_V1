import {V12_CONFIG} from '../constraints/v12Config';

/**
 * v1.4.8: several kinds of H inside ONE observed signal (2-naphthaldehyde: 7.91 3H and 7.62 3H are three kinds of ring H each). The one-to-one pairing gave each such signal to one predicted H, so the integral scale came out
 * wrong and every other signal lost points with it. Here the scale comes from the whole table (all observed H = all predicted non-exchangeable H), and the predicted kinds, in order of shift, are cut into as many runs as there are
 * signals: the run of a signal should have its H. Only a signal whose label allows it (none, m, unresolved, broad) may hold more than one kind.
 */
export interface GroupedMatch {assignment: Map<number, number>; scale: number; /** compatibility per observation */ values: number[]; /** predicted kinds that share a signal with the one paired to it */ absorbed: Set<number>; worth: number}
interface Pred {shiftPpm: number; integration?: number | null; isExchangeable?: boolean}

const gaussian = (d: number, s: number) => Math.exp(-0.5 * (d / s) ** 2);

export function groupedMatch(base: number[][], obs: {ppm: number; integral: number | null | undefined; label: string; exchangeable: boolean}[], pred: Pred[]): GroupedMatch | null {
  const C = V12_CONFIG.groupedMatch;
  const cols = pred.map((_, j) => j).filter(j => !pred[j].isExchangeable && (pred[j].integration ?? 0) > 0).sort((a, b) => pred[a].shiftPpm - pred[b].shiftPpm);
  const rows = obs.map((_, i) => i).filter(i => !obs[i].exchangeable).sort((a, b) => obs[a].ppm - obs[b].ppm);
  if (rows.length < 2 || cols.length <= rows.length || cols.length > 40 || rows.some(i => !((obs[i].integral ?? 0) > 0))) return null;
  const obsTotal = rows.reduce((t, i) => t + obs[i].integral!, 0), predTotal = cols.reduce((t, j) => t + pred[j].integration!, 0), scale = obsTotal / predTotal;
  const free = (i: number) => C.freeLabels.includes(obs[i].label.trim().toLowerCase());
  // best[r][c]: the first r signals hold the first c kinds
  const best = rows.map(() => new Array<number>(cols.length + 1).fill(-Infinity)), from = rows.map(() => new Array<number>(cols.length + 1).fill(-1));
  const value = (i: number, a: number, b: number): number => {
    let h = 0, v = 0;
    for (let q = a; q < b; q++) { const n = pred[cols[q]].integration!; h += n; v += n * (base[i]?.[cols[q]] ?? 0); }
    return (v / h) * gaussian(Math.log(obs[i].integral! / (scale * h)), C.integralSigmaLn);
  };
  rows.forEach((i, r) => {
    for (let c = r + 1; c <= cols.length; c++) for (let a = r; a < c; a++) {
      if (c - a > 1 && !free(i)) continue;
      const before = r === 0 ? (a === 0 ? 0 : -Infinity) : best[r - 1][a];
      if (before === -Infinity) continue;
      const v = before + value(i, a, c);
      if (v > best[r][c]) { best[r][c] = v; from[r][c] = a; }
    }
  });
  const last = rows.length - 1;
  if (best[last][cols.length] === -Infinity) return null;
  const assignment = new Map<number, number>(), absorbed = new Set<number>(), values = obs.map(() => 0);
  for (let r = last, c = cols.length; r >= 0; r--) {
    const a = from[r][c], i = rows[r], run = cols.slice(a, c);
    const anchor = run.reduce((p, j) => (Math.abs(pred[j].shiftPpm - obs[i].ppm) < Math.abs(pred[p].shiftPpm - obs[i].ppm) ? j : p), run[0]);
    assignment.set(i, anchor); values[i] = value(i, a, c);
    run.forEach(j => { if (j !== anchor) absorbed.add(j); });
    c = a;
  }
  return {assignment, scale, values, absorbed, worth: best[last][cols.length]};
}
