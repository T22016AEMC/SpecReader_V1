import {v1412Active} from './v1412Gate';
import type {ObservedEvidence} from '../reasoning/types';
import {strongCarbonylBands} from './requiredSubstructures';
import type {H1Signal, IrAldehydeContext} from './shiftClasses';
import {V12_CONFIG} from './v12Config';
import {v123EsterMethineActive} from '../composition/planningGate';

/** What the v1.2 constraint layer needs from the analysis, assembled once by the caller (the pipeline or a test). */
export interface V12Evidence {
  observations: ObservedEvidence[];
  /** The IR coverage includes 1680–1740 cm-1 (the pipeline uses irRangeCovered). */
  irCoversAldehydeRegion: boolean;
  /** N-specific evidence exists (nitrogen gating of v1.1.6). */
  nitrogenAllowed: boolean;
  /** v1.4.7: the user typed a molecular weight, so the formula list is already cut by mass. */
  userMass?: boolean;
  /** v1.4.8: the IR shows a triazine ring without H (nitrogenEvidence.azine). */
  azine?: boolean;
  /**
   * v1.2.1 (B3): what kind of IR spectrum the observations came from. Absent / isImage false (peak table or numeric spectrum) = the conjugated-C=O context is null.
   * calibrationTrusted: irCalibrationTrusted() over the conjugated-C=O window (image IR only).
   */
  irImage?: {isImage: boolean; calibrationTrusted: boolean};
}

/** 1H observations → inventory signals. The solvent is the one the 1H spectrum states ("Unknown" when missing). */
export function h1SignalsFromObservations(observations: ObservedEvidence[]): {signals: H1Signal[]; solvent: string; coverageComplete: boolean} {
  const h = observations.filter(o => o.modality === '1H_NMR');
  const signals: H1Signal[] = h.map(o => ({
    observationId: o.id, shiftPpm: o.value, relativeIntegral: o.relativeIntegral, multiplicity: o.multiplicity, broad: o.shape === 'BROAD',
    optional: Boolean(o.optional), ...(o.exchangeable ? {exchangeable: true} : {}),
  }));
  const counted = h.filter(o => !o.optional);
  return {signals, solvent: h.find(o => o.metadata.solvent)?.metadata.solvent ?? 'Unknown', coverageComplete: counted.length > 0 && counted.every(o => o.coverage === 'CONFIRMED_COMPLETE')};
}

/** D5: IR facts for the aldehyde reading. strongCarbonyl is null when the intensities are unknown. */
export function irAldehydeContext(observations: ObservedEvidence[], coversRegion: boolean, irImage?: V12Evidence['irImage']): IrAldehydeContext {
  const ir = observations.filter(o => o.modality === 'IR' && !o.optional);
  if (!ir.length) return {present: false, coversAldehydeRegion: false, strongCarbonyl: null, conjugatedCarbonyl: null};
  const known = ir.some(o => o.relativeIntensity !== null && o.relativeIntensity > 0);
  const c = V12_CONFIG.aldehydeIr, j = V12_CONFIG.conjugatedCarbonylIr;
  // B3: true / false only for an image IR with a trusted calibration and known intensities; peak-table (non-image) IR, untrusted calibration and unknown intensities give null.
  const judged = Boolean(irImage?.isImage && irImage.calibrationTrusted && known);
  const em = V12_CONFIG.esterMethine;
  // v1.4.12: a strong ester C=O band is positive evidence and counts without a declared complete range (the page never declares one); only the claim that there is NO such band needs the range.
  const esterState = (): 'STRONG' | 'ABSENT' | 'UNKNOWN' => {
    if (!known || (!coversRegion && !v1412Active())) return 'UNKNOWN';
    if (strongCarbonylBands(observations, em.carbonylRangeCm1, em.strongRelativeIntensity).length > 0) return ir.some(o => o.value >= em.alkeneBandRangeCm1[0] && o.value <= em.alkeneBandRangeCm1[1]) ? 'UNKNOWN' : 'STRONG';
    return coversRegion ? 'ABSENT' : 'UNKNOWN';
  };
  const esterCarbonyl = v123EsterMethineActive() ? {esterCarbonyl: esterState() as 'STRONG' | 'ABSENT' | 'UNKNOWN'} : {};
  return {
    ...esterCarbonyl, present: true, coversAldehydeRegion: coversRegion, strongCarbonyl: known ? strongCarbonylBands(observations, c.rangeCm1, c.strongRelativeIntensity).length > 0 : null,
    conjugatedCarbonyl: judged ? strongCarbonylBands(observations, j.rangeCm1, j.strongRelativeIntensity).length > 0 : null,
  };
}
