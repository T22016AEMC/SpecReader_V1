import type {NMRSolvent} from '../../types/spectrum';
import {fileNameTokens} from './classify';

/**
 * Solvent and spectrometer frequency named in the file name. Only a pre-fill: the caller applies it when the user has not set the field yet, and the user can change it.
 */
export interface FileNameHints {
  solvent?: NMRSolvent;
  frequencyMHz?: number;
}

const SOLVENT_TOKENS: Record<string, NMRSolvent> = {
  CDCL3: 'CDCl3',
  DMSO: 'DMSO-d6', DMSOD6: 'DMSO-d6',
  D2O: 'D2O',
  CD3OD: 'CD3OD',
  C6D6: 'C6D6',
  ACETONE: 'Acetone-d6', ACETONED6: 'Acetone-d6',
};

export const FREQUENCY_RANGE_MHZ = {min: 60, max: 1200} as const;

export function parseFileNameHints(fileName: string): FileNameHints {
  const tokens = fileNameTokens(fileName);
  const solvents = new Set<NMRSolvent>();
  const withUnit = new Set<number>(), bare = new Set<number>();
  for (const raw of tokens) {
    const t = raw.toUpperCase();
    if (SOLVENT_TOKENS[t]) solvents.add(SOLVENT_TOKENS[t]);
    const m = /^(\d{2,4})(MHZ|HZ)?$/.exec(t);
    if (m) {
      const n = Number(m[1]);
      if (n >= FREQUENCY_RANGE_MHZ.min && n <= FREQUENCY_RANGE_MHZ.max) (m[2] ? withUnit : bare).add(n);
    }
  }
  const out: FileNameHints = {};
  if (solvents.size === 1) out.solvent = [...solvents][0];
  // a number with a unit beats a bare number; two different candidates of the same kind are ambiguous, so nothing is filled
  const pick = withUnit.size ? withUnit : bare;
  if (pick.size === 1) out.frequencyMHz = [...pick][0];
  return out;
}
