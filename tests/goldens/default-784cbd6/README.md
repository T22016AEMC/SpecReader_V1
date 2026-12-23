# Rank goldens under the DEFAULT behaviour of release/v1.4.6 784cbd6 (v1.4.6)

Regenerated per docs/RANK_REGRESSION.md after the v1.4.6 changes (total switch `useV146`, default ON: aromatic valence of fused rings / furan, fused-ring 1H shifts, peri H up to 9.5 ppm,
overlapped aromatic multiplets, =CH2 singlets, unknown IR intensity, nitro look-alikes, lower-O names kept, DBE prior, one-atom naphthalene peri bridge; prediction tab shows the top 5).
The old folder `default-1484c1b/` is kept for comparison. Measurement: step budget only (`SHAPE_BUDGET`), deterministic.

Difference from `default-1484c1b/` (`node scripts/rank-regression.mjs diff`: 65 identical records, 50 differ):

- **39 records differ in target rank / first place / candidate count** (table below; every one was checked against the planner's expected list).
  Only one gets worse: **v130/AMD1 (acetanilide) 1 -> 2** in all three baseline sets. Reason: more molecular formulas now enter the search, and a C9H9NO2 candidate ranks ahead of it
  (new first place `CC(=O)C(=O)Nc1ccccc1`, 100 candidates instead of 11).
- 11 more records differ only in other fields (scores / top-5 list; rank, first place, candidate count and steps unchanged): v123 Q3 sparse and dense, v123 M7 dense, v131 v130/CR0, B1, v131/ETH1,
  v132 B1, v121/S2, v130/CR0, v131/ETH1, v143Bpa BPA-D. Accepted by the planner.

| sample (set / id / mode) | change | target rank | candidates | first place changed |
|---|---|---|---|---|
| v123 / M1 / dense | 同 | 1 → 1 | 239 → 209 | 否 |
| v123 / M1 / sparse | 同 | 1 → 1 | 239 → 209 | 否 |
| v123 / M1b / dense | 同 | 1 → 1 | 240 → 204 | 否 |
| v123 / M1b / sparse | 同 | 1 → 1 | 240 → 204 | 否 |
| v123 / M4 / dense | 同 | – → – | 289 → 253 | 否 |
| v123 / M4 / sparse | 同 | – → – | 289 → 253 | 否 |
| v123 / M5 / dense | 同 | 1 → 1 | 274 → 224 | 否 |
| v123 / M5 / sparse | 同 | 1 → 1 | 274 → 224 | 否 |
| v123 / M5b / dense | 同 | 1 → 1 | 274 → 224 | 否 |
| v123 / M5b / sparse | 同 | 1 → 1 | 274 → 224 | 否 |
| v123 / M7 / sparse | 同 | – → – | 51 → 13 | 否 |
| v123 / Q1 / dense | 同 | 1 → 1 | 38 → 20 | 否 |
| v123 / Q1 / sparse | 同 | 1 → 1 | 38 → 20 | 否 |
| v123 / Q2 / dense | 同 | 1 → 1 | 42 → 15 | 否 |
| v123 / Q2 / sparse | 同 | 1 → 1 | 42 → 15 | 否 |
| v123 / v121/G3 / dense | 同 | 1 → 1 | 6 → 3 | 否 |
| v123 / v121/G3 / sparse | 同 | 1 → 1 | 6 → 3 | 否 |
| v130 / M1 / false | 同 | 1 → 1 | 239 → 209 | 否 |
| v130 / v130/AMD1 / false | 退 | 1 → 2 | 11 → 100 | 是 |
| v130 / v130/EST1 / false | 同 | 1 → 1 | 3 → 5 | 否 |
| v131 / M1 / false | 同 | 1 → 1 | 239 → 209 | 否 |
| v131 / v130/AMD1 / false | 退 | 1 → 2 | 11 → 100 | 是 |
| v131 / v130/EST1 / false | 同 | 1 → 1 | 3 → 5 | 否 |
| v131 / v131/ASY1 / false | 同 | 1 → 1 | 24 → 68 | 否 |
| v132 / M1 / false | 同 | 1 → 1 | 239 → 209 | 否 |
| v132 / M1b / false | 同 | 1 → 1 | 240 → 204 | 否 |
| v132 / M4 / false | 同 | – → – | 289 → 253 | 否 |
| v132 / M5 / false | 同 | 1 → 1 | 274 → 224 | 否 |
| v132 / M5b / false | 同 | 1 → 1 | 274 → 224 | 否 |
| v132 / Q1 / false | 同 | 1 → 1 | 38 → 20 | 否 |
| v132 / Q2 / false | 同 | 1 → 1 | 42 → 15 | 否 |
| v132 / v121/E1 / false | 同 | 1 → 1 | 6 → 8 | 否 |
| v132 / v121/G3 / false | 同 | 1 → 1 | 6 → 3 | 否 |
| v132 / v130/AMD1 / false | 退 | 1 → 2 | 11 → 100 | 是 |
| v132 / v130/EST1 / false | 同 | 1 → 1 | 3 → 5 | 否 |
| v132 / v131/ASY1 / false | 同 | 1 → 1 | 24 → 68 | 否 |
| v132 / v132/M1y575 / false | 同 | 1 → 1 | 239 → 209 | 否 |
| v132 / v132/M1y625 / false | 同 | 1 → 1 | 239 → 209 | 否 |
| v132 / v132/M1y70 / false | 同 | 1 → 1 | 239 → 209 | 否 |
