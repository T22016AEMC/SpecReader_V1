import type {SpectralPeak} from '../types/spectrum';

/**
 * v1.4.4 stop 3: where a mark on the page comes from. Display and bookkeeping only; nothing in the analysis reads this file.
 *  - AUTO   = found by a program (numeric-file search, curve search of an image, picture scan) and not touched by the user afterwards.
 *  - MANUAL = marked by the user, edited by the user (an automatic mark that was moved or whose fields were changed counts as manual from then on),
 *             or read from a peak table the user supplied (nobody detected it).
 * It is derived from fields the marks already carry (detectionSource, manualPeak, manualEdited, userModified, userOverride, provenance), so the analysis sees exactly the same peaks as before.
 * "Confirmed" (`autoConfirmed`) is separate: a confirmed automatic mark is still AUTO.
 */
export type PeakOrigin = 'AUTO' | 'MANUAL';

type OriginFields = Pick<SpectralPeak, 'detectionSource' | 'manualPeak' | 'manualEdited' | 'userModified' | 'userOverride' | 'provenance' | 'autoConfirmed'>;

export function peakOrigin(p: OriginFields): PeakOrigin {
  if (p.manualPeak || p.manualEdited || p.userModified || p.userOverride) return 'MANUAL';
  if (p.detectionSource === 'MANUAL' || p.detectionSource === 'USER_MARKED') return 'MANUAL';
  if (p.provenance === 'USER_DEFINED' || p.provenance === 'USER_MODIFIED' || p.provenance === 'USER_EDITED') return 'MANUAL';
  if (p.detectionSource === 'AUTO' || p.detectionSource === 'AUTO_IMAGE_DETECTION' || p.detectionSource === 'ESTIMATED_FROM_IMAGE' || p.provenance === 'AI_DETECTED') return 'AUTO';
  return 'MANUAL';
}

export const isAutoPeak = (p: OriginFields): boolean => peakOrigin(p) === 'AUTO';
/** An automatic mark the user has not confirmed (what the data check counts). */
export const isUnconfirmedAutoPeak = (p: OriginFields): boolean => isAutoPeak(p) && !p.autoConfirmed;

/** Colour of a peak by where it came from: automatic (confirmed or not) → the automatic colour; manual or edited → the user colour. */
/** The one place that names the colour variables of the marks: the viewer's dots and lines, the peak table's labels and the legend all read these. */
export const PEAK_COLOR = {
  auto: 'var(--sr-peak-auto)',
  user: 'var(--sr-peak-user)',
  solvent: 'var(--sr-peak-solvent)',
  noise: 'var(--sr-peak-noise)',
  selected: 'var(--sr-error)',
  uncalibrated: 'var(--sr-warn)',
} as const;

export const peakOriginColor = (p: SpectralPeak): string => (peakOrigin(p) === 'AUTO' ? PEAK_COLOR.auto : PEAK_COLOR.user);
