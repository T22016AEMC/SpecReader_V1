import fs from 'node:fs';
import path from 'node:path';
import {beforeAll, describe, expect, it} from 'vitest';
import {V12_CONFIG} from '../../src/engines/constraints/v12Config';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {BASELINE_DIR, buildJobs, digest} from './jobs';
import type {GoldenFile} from './jobs';

export const SHARDS = 8;
const GOLD = path.resolve(__dirname, '..', 'goldens', BASELINE_DIR);
const records = (f: GoldenFile): any[] => JSON.parse(fs.readFileSync(path.join(GOLD, `${f}.baseline.default.json`), 'utf8')).samples;

const flagsOf = () => { const C: any = V12_CONFIG; return {useV123: C.useV123, useV130: C.useV130, useV131: C.useV131, useV132: C.useV132, useV140H1: C.useV140H1, useV141IR: C.useV141IR, useV142IR: C.useV142IR, useV143Select: C.useV143Select, useV146: C.useV146, useV147: C.useV147, useV148: C.useV148, deferredSecondPass: C.v123.deferredSecondPass, v140: {...C.v140}, v145: {diastereotopic: C.v145?.diastereotopic}}; };

/** Registers the jobs whose index i satisfies i % SHARDS === shard. The shards are separate files so vitest runs them in parallel workers. */
export function registerShard(shard: number) {
  const jobs = buildJobs().filter((_, i) => i % SHARDS === shard);
  const out = process.env.RANK_REGRESSION_OUT; // optional: also write every measured record (used to regenerate the baseline / to list changes)
  beforeAll(async () => { await initializeRDKit(); if (process.env.V145_DT === '1') V12_CONFIG.v145.diastereotopic = true; /* v1.4.5: V145_DT=1 runs the regression with the diastereotopic CH2 reading on (it is off by default) */ if (out) { fs.mkdirSync(out, {recursive: true}); fs.writeFileSync(path.join(out, `_meta.shard${shard}.json`), JSON.stringify(flagsOf())); } }, 120000);
  describe(`rank regression vs ${BASELINE_DIR} (shard ${shard + 1}/${SHARDS})`, () => {
    for (const j of jobs) it(j.key, async () => {
      const m = JSON.parse(JSON.stringify(await j.run()));
      if (out) fs.writeFileSync(path.join(out, `${j.key.replace(/[|/]/g, '_')}.json`), JSON.stringify({key: j.key, file: j.file, m}));
      const rec = records(j.file).filter(j.match);
      expect(rec, `baseline record of ${j.key}`).toHaveLength(1);
      expect(digest(m)).toEqual(digest(rec[0]));
    }, 1_800_000);
  });
}
