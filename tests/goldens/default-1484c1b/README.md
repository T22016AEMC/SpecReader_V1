# Rank goldens under the DEFAULT behaviour of fix/v1.4.5 1484c1b (v1.4.5)

Regenerated per docs/RANK_REGRESSION.md after the v1.4.5 changes (parse fix finished and `v140.parseFix` retired, Mode B ambiguity prompt, diastereotopic CH2 reading with `v145.diastereotopic` default OFF).

Difference from `default-0bbd10a/`: **none in the 115 samples** (all records byte-identical; `node scripts/rank-regression.mjs diff` gave "115 identical records, 0 differ").
Only the `meta.config` block differs: `v140.parseFix` no longer exists, and `v145` (flag off) is recorded.
The old folder is kept for comparison. Measurement: step budget only (`SHAPE_BUDGET`), deterministic.
