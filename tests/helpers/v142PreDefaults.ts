import {afterAll} from 'vitest';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';

/**
 * v1.4.2 stop 36 (E): the planner switched the new rule sets on by default (useV140H1 with every v140 sub-flag, useV141IR, useV142IR with alkeneOOP; the negative evidence of
 * ir2 stays off). A test file that pins a result recorded under the defaults BEFORE 1.4.2 (a v1.2.x / v1.3.x baseline or golden, a rank table of that state) calls
 * usePreV142Defaults() right after its imports: it sets those flags to the values they had before 1.4.2 for the whole file and puts the current values back after it.
 * No expected value is changed by this; the values are written out here (not read from the configuration) so that the old state stays explicit.
 */
export const PRE_V142_DEFAULTS = {
  useV140H1: false,
  v140: {alkene: true, oxygen: true, matching: false, plausibility: false, coverage: false, solvent: false, calibration2: false, round3: false},
  useV141IR: false,
  useV142IR: false,
  /** v1.4.3: the formula-selection fix of planFormulaSearch (useV143Select) did not exist before 1.4.3; off = the v1.4.2 selection every pinned golden was recorded with. */
  useV143Select: false,
  /** v1.4.5: the diastereotopic CH2 reading (V12_CONFIG.v145.diastereotopic) did not exist before 1.4.5. */
  diastereotopic: false,
} as const;

export function usePreV142Defaults(): void {
  const c = V12_CONFIG as unknown as {useV140H1: boolean; useV141IR: boolean; useV142IR: boolean; useV143Select: boolean; v140: Record<string, boolean>; v145: {diastereotopic: boolean}};
  const was = {useV140H1: c.useV140H1, useV141IR: c.useV141IR, useV142IR: c.useV142IR, useV143Select: c.useV143Select, v140: {...c.v140}, dt: c.v145.diastereotopic};
  c.useV140H1 = PRE_V142_DEFAULTS.useV140H1; c.useV141IR = PRE_V142_DEFAULTS.useV141IR; c.useV142IR = PRE_V142_DEFAULTS.useV142IR; c.useV143Select = PRE_V142_DEFAULTS.useV143Select;
  Object.assign(c.v140, PRE_V142_DEFAULTS.v140); c.v145.diastereotopic = PRE_V142_DEFAULTS.diastereotopic;
  afterAll(() => { c.useV140H1 = was.useV140H1; c.useV141IR = was.useV141IR; c.useV142IR = was.useV142IR; c.useV143Select = was.useV143Select; Object.assign(c.v140, was.v140); c.v145.diastereotopic = was.dt; });
}
