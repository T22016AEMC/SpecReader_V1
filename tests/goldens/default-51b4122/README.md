# Rank goldens under the DEFAULT behaviour of release/v1.4.7 51b4122 (v1.4.7)

Regenerated per docs/RANK_REGRESSION.md after the v1.4.7 changes (total switch `useV147`, default ON: molecular-weight box, new ring templates, small-molecule search slots, 1H input repair,
oddity prior, no-N–H amide nitrogen evidence, larger 1H-only formula lists when there is N evidence). Corresponding commit: **51b4122** (the first v1.4.7 commit, on top of release/v1.4.6 7a0f7db).
The old folder `default-784cbd6/` is kept for comparison. Measurement: step budget only (`SHAPE_BUDGET`), deterministic.

Why regenerated: the new search plan changes candidate counts and, for some samples, the target rank. The run was done once with `RANK_REGRESSION_OUT` set and compared with
`default-784cbd6/` by `node scripts/rank-regression.mjs diff` (100 of 115 records differ, 15 identical); each of the 99 rows below was checked against the planner's expected list (RANK_CHANGES_EXPECTED.txt, identical line by line).

- **99 records differ in target rank / first place / candidate count**: 14 better (好), 85 same rank (同), 0 worse (退).
- 1 more record differs only in other fields (rank, first place and candidate count unchanged): v130 v130/EST1 dense（steps 429780 → 904837）. Accepted by the planner.

| sample (set / id / mode) | change | target rank | candidates | first place changed |
|---|---|---|---|---|
| v123 / P1 / sparse | 同 | 1 → 1 | 12 → 13 | 否 |
| v123 / P1 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v123 / P2 / sparse | 同 | 1 → 1 | 13 → 29 | 否 |
| v123 / P2 / dense | 同 | 1 → 1 | 13 → 29 | 否 |
| v123 / P3 / sparse | 同 | 1 → 1 | 12 → 13 | 否 |
| v123 / P3 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v123 / P4 / sparse | 同 | 1 → 1 | 12 → 13 | 否 |
| v123 / P4 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v123 / B1 / sparse | 好 | 3 → 1 | 12 → 13 | 是 |
| v123 / B1 / dense | 好 | 3 → 1 | 12 → 13 | 是 |
| v123 / S2 / sparse | 好 | 3 → 1 | 12 → 13 | 是 |
| v123 / S2 / dense | 好 | 3 → 1 | 12 → 13 | 是 |
| v123 / Q1 / sparse | 同 | 1 → 1 | 20 → 50 | 否 |
| v123 / Q1 / dense | 同 | 1 → 1 | 20 → 50 | 否 |
| v123 / Q2 / sparse | 同 | 1 → 1 | 15 → 22 | 否 |
| v123 / Q2 / dense | 同 | 1 → 1 | 15 → 22 | 否 |
| v123 / Q3 / sparse | 同 | 1 → 1 | 153 → 165 | 否 |
| v123 / Q3 / dense | 同 | 1 → 1 | 153 → 165 | 否 |
| v123 / M1 / sparse | 同 | 1 → 1 | 209 → 265 | 否 |
| v123 / M1 / dense | 同 | 1 → 1 | 209 → 265 | 否 |
| v123 / M1b / sparse | 同 | 1 → 1 | 204 → 260 | 否 |
| v123 / M1b / dense | 同 | 1 → 1 | 204 → 260 | 否 |
| v123 / M4 / sparse | 同 | – → – | 253 → 286 | 否 |
| v123 / M4 / dense | 同 | – → – | 253 → 286 | 否 |
| v123 / M5 / sparse | 同 | 1 → 1 | 224 → 275 | 否 |
| v123 / M5 / dense | 同 | 1 → 1 | 224 → 275 | 否 |
| v123 / M5b / sparse | 同 | 1 → 1 | 224 → 275 | 否 |
| v123 / M5b / dense | 同 | 1 → 1 | 224 → 275 | 否 |
| v123 / M6 / sparse | 同 | – → – | 9 → 37 | 是 |
| v123 / M6 / dense | 同 | 1 → 1 | 7 → 100 | 否 |
| v123 / M7 / sparse | 同 | – → – | 13 → 22 | 否 |
| v123 / M7 / dense | 同 | 1 → 1 | 36 → 76 | 否 |
| v123 / G3 / sparse | 同 | 1 → 1 | 3 → 46 | 否 |
| v123 / G3 / dense | 同 | 1 → 1 | 3 → 46 | 否 |
| v130 / v130/CR1 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v130 / v130/CR0 / dense | 同 | 2 → 2 | 10 → 17 | 否 |
| v130 / v130/NITROX / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v130 / v130/AMD1 / dense | 好 | 2 → 1 | 100 → 11 | 是 |
| v130 / v130/HCA / dense | 同 | 1 → 1 | 230 → 129 | 否 |
| v130 / M1 / dense | 同 | 1 → 1 | 209 → 265 | 否 |
| v130 / P1 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v130 / P2 / dense | 同 | 1 → 1 | 13 → 29 | 否 |
| v130 / P3 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v130 / P4 / dense | 同 | 1 → 1 | 12 → 13 | 否 |
| v130 / B1 / dense | 好 | 3 → 1 | 12 → 13 | 是 |
| v131 / v130/CR1 / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v131 / P1 / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v131 / P2 / false | 同 | 1 → 1 | 13 → 29 | 否 |
| v131 / v130/CR0 / false | 同 | 2 → 2 | 10 → 17 | 否 |
| v131 / v131/CR2 / false | 同 | 2 → 2 | 13 → 29 | 否 |
| v131 / B1 / false | 好 | 3 → 1 | 12 → 13 | 是 |
| v131 / v131/ETH1 / false | 同 | 1 → 1 | 10 → 17 | 否 |
| v131 / v131/ASY1 / false | 同 | 1 → 1 | 68 → 46 | 否 |
| v131 / M1 / false | 同 | 1 → 1 | 209 → 265 | 否 |
| v131 / v130/AMD1 / false | 好 | 2 → 1 | 100 → 11 | 是 |
| v131 / v130/HCA / true | 同 | 1 → 1 | 230 → 129 | 否 |
| v132 / M1 / false | 同 | 1 → 1 | 209 → 265 | 否 |
| v132 / M1b / false | 同 | 1 → 1 | 204 → 260 | 否 |
| v132 / M4 / false | 同 | – → – | 253 → 286 | 否 |
| v132 / M5 / false | 同 | 1 → 1 | 224 → 275 | 否 |
| v132 / M5b / false | 同 | 1 → 1 | 224 → 275 | 否 |
| v132 / M6 / false | 同 | 1 → 1 | 7 → 100 | 否 |
| v132 / M7 / false | 同 | 1 → 1 | 36 → 76 | 否 |
| v132 / Q1 / false | 同 | 1 → 1 | 20 → 50 | 否 |
| v132 / Q2 / false | 同 | 1 → 1 | 15 → 22 | 否 |
| v132 / Q3 / false | 同 | 1 → 1 | 153 → 165 | 否 |
| v132 / P1 / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v132 / P2 / false | 同 | 1 → 1 | 13 → 29 | 否 |
| v132 / P3 / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v132 / P4 / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v132 / B1 / false | 好 | 3 → 1 | 12 → 13 | 是 |
| v132 / v121/S1 / false | 同 | 1 → 1 | 13 → 29 | 否 |
| v132 / v121/S2 / false | 好 | 3 → 1 | 12 → 13 | 是 |
| v132 / v121/S3 / false | 好 | 4 → 3 | 9 → 14 | 否 |
| v132 / v121/G3 / false | 同 | 1 → 1 | 3 → 46 | 否 |
| v132 / v121/D1 / false | 同 | – → – | 0 → 2 | 是 |
| v132 / v130/ALK0 / false | 同 | 1 → 1 | 211 → 253 | 否 |
| v132 / v130/ALK1 / false | 同 | 1 → 1 | 211 → 259 | 否 |
| v132 / v130/AMD1 / false | 好 | 2 → 1 | 100 → 11 | 是 |
| v132 / v130/CR0 / false | 同 | 2 → 2 | 10 → 17 | 否 |
| v132 / v130/CR1 / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v132 / v130/NITROX / false | 同 | 1 → 1 | 12 → 13 | 否 |
| v132 / v130/HCA / true | 同 | 1 → 1 | 230 → 129 | 否 |
| v132 / v131/ASY1 / false | 同 | 1 → 1 | 68 → 46 | 否 |
| v132 / v131/CR2 / false | 同 | 2 → 2 | 13 → 29 | 否 |
| v132 / v131/ETH1 / false | 同 | 1 → 1 | 10 → 17 | 否 |
| v132 / v132/M1y575 / false | 同 | 1 → 1 | 209 → 265 | 否 |
| v132 / v132/M1y625 / false | 同 | 1 → 1 | 209 → 265 | 否 |
| v132 / v132/M1y70 / false | 同 | 1 → 1 | 209 → 265 | 否 |
| v132 / v132/M1y80 / false | 同 | – → – | 91 → 256 | 否 |
| v132 / v132/XYL_weak / false | 同 | 1 → 1 | 1 → 11 | 否 |
| v132 / v132/XYL_mod / false | 同 | 1 → 1 | 1 → 11 | 否 |
| v132 / v132/CYHEX_A / false | 同 | 1 → 1 | 157 → 300 | 否 |
| v132 / v132/CYHEX_B / false | 同 | 1 → 1 | 157 → 300 | 否 |
| v132.scenarios / v130/ALK1 | 好 | 3 → 2 | 18 → 18 | 否 |
| v143Bpa / BPA-A | 同 | 3 → 3 | 17 → 41 | 否 |
| v143Bpa / BPA-B | 同 | 3 → 3 | 19 → 52 | 否 |
| v143Bpa / BPA-C | 好 | 3 → 1 | 13 → 20 | 是 |
| v143Bpa / BPA-D | 同 | – → – | 7 → 30 | 是 |
