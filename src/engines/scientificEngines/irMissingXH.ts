import type {ExperimentalSpectrumData, SpectralPeak} from '../../types/spectrum';
import {V12_CONFIG} from '../constraints/v12Config';
import {matchingSMARTSCached} from './rdkitAdapter';
import {relativeIrIntensity} from './irOvertone';

/**
 * v1.4.10: O–H and N–H stretches are among the strongest and most easily seen bands, so a candidate with an OH / NH while the list shows nothing there is unlikely. Until now that cost nothing (an amide with NH2 stood above NMP).
 * Said only when the region was looked at (a C–H stretch is listed and there are enough bands) and the 1H table has no exchangeable signal; the candidate is scored down, never removed. ENGINEERING JUDGEMENT, not calibrated.
 */
export function missingXHBand(ir: ExperimentalSpectrumData | null | undefined, h1: SpectralPeak[] | undefined): boolean {
  const C = V12_CONFIG.irMissingXH, peaks = ir?.peaks ?? [];
  if (peaks.length < C.minBands || !peaks.some(p => p.x >= C.chRange[0] && p.x <= C.chRange[1])) return false;
  if ((h1 ?? []).some(p => p.isBroad || String(p.multiplicity ?? '').startsWith('br') || p.x > C.exchangeableAbovePpm)) return false;
  return !peaks.some(p => p.x > C.xhRange[0] && p.x <= C.xhRange[1] && !isCarbonylOvertone(p, peaks) && (p.isBroad || p.shape === 'broad' || (relativeIrIntensity(p, peaks) ?? 100) >= C.minRelative));
}
export const xhPoints = (smiles: string): number => {
  const C = V12_CONFIG.irMissingXH, hits = matchingSMARTSCached(smiles, C.groups.map(g => g.smarts)) ?? [];
  return Math.max(0, ...hits.map(i => C.groups[i].points));
};

/** The first overtone of a strong C=O (about 2 x 1715 - 25 = 3405): a weak sharp band that is no O–H / N–H (textbook). */
export function isCarbonylOvertone(p: SpectralPeak, peaks: SpectralPeak[]): boolean {
  const C = V12_CONFIG.irMissingXH.overtone;
  if (p.x < C.range[0] || p.x > C.range[1] || p.isBroad || p.shape === 'broad') return false;
  const rel = relativeIrIntensity(p, peaks);
  if (rel === null || rel >= C.maxRelative) return false;
  return peaks.some(q => q.x >= C.carbonyl[0] && q.x <= C.carbonyl[1] && (relativeIrIntensity(q, peaks) ?? 0) >= C.carbonylMinRelative && Math.abs(p.x - (2 * q.x - C.shift)) <= C.tolerance);
}
