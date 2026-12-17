import {describe, expect, it} from 'vitest';
import {NMR_CASES, runCase} from './nmrCases';

/** Station 3: every synthetic ¹H case must pass on its own (no totals across cases). */
describe('1H image auto-marking (synthetic)', () => {
  for (const c of NMR_CASES) {
    it(c.id, () => {
      const r = runCase(c);
      expect(r.problems, r.problems.join('\n')).toEqual([]);
      if (!c.frequencyMHz) expect(r.rows.every(x => x.multiplicity === null && x.integration === null)).toBe(true);
    });
  }
});
