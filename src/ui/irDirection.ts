import type {ExperimentalSpectrumData} from '../types/spectrum';
import {inferIRDirection} from '../engines/scientificEngines/irManualBaseline';
import {resolveIRScale} from '../engines/scientificEngines/irSignalProcessing';

/**
 * Which way an IR band points in the plotted numbers: UP (absorbance) or DOWN (transmittance).
 * The same order the band measurement uses: the user's setting, else the intensity scale (from the unit), else the shape of the curve.
 */
export function irDirectionOf(s: ExperimentalSpectrumData): 'UP' | 'DOWN' {
  const setting = s.irManualSettings?.direction;
  if (setting && setting !== 'AUTO') return setting;
  const scale = resolveIRScale(s.yUnit, s.irManualSettings?.intensityScale ?? s.irIntensityScale);
  if (scale === 'ABSORBANCE') return 'UP';
  if (scale === 'TRANSMITTANCE' || scale === 'PERCENT_TRANSMITTANCE') return 'DOWN';
  const points = (s.points || []).filter(q => Number.isFinite(q.x) && Number.isFinite(q.y));
  return points.length >= 5 ? inferIRDirection(points).direction : 'DOWN';
}

/** The snap mode of a click or drag on the plotted curve. */
export function snapModeFor(s: ExperimentalSpectrumData): 'PEAK_TOP' | 'ABSORPTION_VALLEY' {
  return s.modality === 'IR' && irDirectionOf(s) === 'DOWN' ? 'ABSORPTION_VALLEY' : 'PEAK_TOP';
}
