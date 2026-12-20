# Rank goldens under the DEFAULT behaviour of main 0bbd10a (v1.4.5 round 3)

The files here record the same samples as `tests/goldens/{v123,v130,v131,v132,v132.scenarios}.baseline.json` (plus the four BPA samples of `tests/helpers/v143Bpa.ts`, which had no golden file),
measured with the **default configuration of 0bbd10a** (no flag touched: v1.4.0 / v1.4.1 / v1.4.2 rule sets, v1.4.3 formula selection, v1.2.3-v1.3.2 flags all on).

The original golden files are **not changed and not stale**: their tests (`tests/v12/v123Baseline.test.ts` etc.) deliberately switch the flags back to the old states
(`usePreV142Defaults()`, `useV130 = false`, `useV131 = false`, `useV132 = false`, `deferredSecondPass = false`), so they pin the "flag off = older engine" guarantee. They pass on 0bbd10a.
The files in this folder are NOT read by any test; they only record what the default behaviour gives, for comparison with experiments.

Measurement: step budget only (`SHAPE_BUDGET`, deterministic); same measure functions as the tests; run twice, byte-identical.
