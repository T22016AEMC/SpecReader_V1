import {ChemistryEngine} from '../chemistryEngine';
import {NMRGraphPredictor} from './nmrAtomicEnvironmentModel';
import type {ObservedLike} from './diastereotopicReading';

/**
 * v1.4.11: a quick 1H comparison for the list that is cut before the full scoring (about 1 ms per structure). The hydrogens of the table and of the prediction are two distributions over the shift axis; the distance is the mean
 * number of ppm one hydrogen has to be moved to turn one into the other (Wasserstein-1 distance). It does not pair signals, so overlapping kinds of H and the two H of one CH2 need no special rule. NOT a score: it only orders the list.
 */
export type HDistribution = {ppm: number; h: number}[];

export function shiftDistance(a: HDistribution, b: HDistribution): number {
  const ta = a.reduce((s, x) => s + x.h, 0), tb = b.reduce((s, x) => s + x.h, 0);
  if (!(ta > 0) || !(tb > 0)) return Infinity;
  const ev = [...a.map(x => ({ppm: x.ppm, d: x.h / ta})), ...b.map(x => ({ppm: x.ppm, d: -x.h / tb}))].sort((x, y) => x.ppm - y.ppm);
  let cum = 0, out = 0;
  for (let i = 0; i < ev.length - 1; i++) { cum += ev[i].d; out += Math.abs(cum) * (ev[i + 1].ppm - ev[i].ppm); }
  return out;
}
/** The observed tables a candidate may be compared with: broad signals are exchangeable H; when the candidate has exchangeable H, one singlet of the table may be that signal. null = a signal has no integral. */
export function observedVariants(obs: (ObservedLike & {broad?: boolean})[]): {all: HDistribution; withoutOneSinglet: HDistribution[]} | null {
  const ch = obs.filter(o => !o.broad && !String(o.multiplicity ?? '').startsWith('br'));
  if (!ch.length || ch.some(o => o.position === undefined || !((o.relativeIntegral ?? 0) > 0))) return null;
  const all = ch.map(o => ({ppm: o.position!, h: o.relativeIntegral!}));
  return {all, withoutOneSinglet: ch.length > 1 ? ch.flatMap((o, i) => (o.multiplicity === 's' ? [all.filter((_, k) => k !== i)] : [])) : []};
}
export function quickH1Distance(smiles: string, observed: NonNullable<ReturnType<typeof observedVariants>>, solvent: string): number {
  const env = NMRGraphPredictor.predict1HFromStructureGraph(ChemistryEngine.parseStructureInput({smiles}), {solvent: solvent as never}).environments;
  const pred = env.filter(e => !e.isExchangeable && (e.integration ?? 0) > 0).map(e => ({ppm: e.shiftPpm, h: e.integration!}));
  let d = shiftDistance(observed.all, pred);
  if (env.some(e => e.isExchangeable)) for (const v of observed.withoutOneSinglet) d = Math.min(d, shiftDistance(v, pred));
  return d;
}
