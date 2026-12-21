import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {BASELINE_DIR, buildJobs} from './jobs';
import type {GoldenFile} from './jobs';

// Cheap guard: every record of the baseline folder is claimed by exactly one job and the job list has no extra entry (115 samples).
describe(`baseline ${BASELINE_DIR} is covered by the job list`, () => {
  it('one job per record, one record per job', () => {
    const files: GoldenFile[] = ['v123', 'v130', 'v131', 'v132', 'v132.scenarios', 'v143Bpa'];
    const recs = files.map(f => ({f, r: JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'goldens', BASELINE_DIR, `${f}.baseline.default.json`), 'utf8')).samples as any[]}));
    const jobs = buildJobs();
    expect(new Set(jobs.map(j => j.key)).size).toBe(jobs.length);
    let total = 0;
    for (const {f, r} of recs) {
      total += r.length;
      for (const rec of r) expect(jobs.filter(j => j.file === f && j.match(rec)), `${f}`).toHaveLength(1);
      expect(jobs.filter(j => j.file === f)).toHaveLength(r.length);
    }
    expect(total).toBe(115);
    expect(jobs).toHaveLength(115);
  });
});
