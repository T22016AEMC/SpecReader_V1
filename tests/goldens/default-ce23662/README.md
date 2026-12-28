# Rank goldens under the DEFAULT behaviour of release/v1.4.10 ce23662 (v1.4.10)

Regenerated per docs/RANK_REGRESSION.md after the v1.4.10 changes (monomer accuracy; see V1_4_10_CHANGELOG.md). Corresponding commit: **ce23662** (the first v1.4.10 commit, on top of origin/main 12ad998 = v1.4.9).
The old folder `default-8bf9874/` is kept for comparison. Measurement: step budget only (`SHAPE_BUDGET`), deterministic.

Why regenerated: 70 records change target rank, first place or candidate count. The run was done once with `RANK_REGRESSION_OUT` set and compared with
`default-8bf9874/` by `node scripts/rank-regression.mjs diff` (115 records compared); the 70 rows below were checked against the planner's expected list (RANK_CHANGES_EXPECTED.txt): same keys, same old and new (rank, first place, count), line by line.

- **70 records differ in target rank / first place / candidate count**: 0 better, 70 same target rank (同), 0 worse (退). No target rank got worse.
- 37 more records differ only in other fields (rank, first place and candidate count unchanged).
- 8 records are identical.

| sample (set / id / mode) | change | target rank | candidates | first place changed | first place (old → new) |
|---|---|---|---|---|---|
| bpa / BPA-A | 同 | 1 → 1 | 41 → 49 | 否 | (unchanged) |
| bpa / BPA-D | 同 | – → – | 30 → 43 | 否 | (unchanged) |
| v123 / M1 / dense | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v123 / M1 / sparse | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v123 / M1b / dense | 同 | 1 → 1 | 260 → 278 | 否 | (unchanged) |
| v123 / M1b / sparse | 同 | 1 → 1 | 260 → 278 | 否 | (unchanged) |
| v123 / M4 / dense | 同 | – → – | 286 → 265 | 是 | CC(C)=C(C)CCOC=O → CC(=O)CCC=C(C)C |
| v123 / M4 / sparse | 同 | – → – | 286 → 265 | 是 | CC(C)=C(C)CCOC=O → CC(=O)CCC=C(C)C |
| v123 / M5 / dense | 同 | 1 → 1 | 275 → 293 | 否 | (unchanged) |
| v123 / M5 / sparse | 同 | 1 → 1 | 275 → 293 | 否 | (unchanged) |
| v123 / M5b / dense | 同 | 1 → 1 | 275 → 293 | 否 | (unchanged) |
| v123 / M5b / sparse | 同 | 1 → 1 | 275 → 293 | 否 | (unchanged) |
| v123 / M6 / dense | 同 | 1 → 1 | 100 → 191 | 否 | (unchanged) |
| v123 / M6 / sparse | 同 | – → – | 37 → 160 | 是 | CC=C(C)C(C)=O → CC1=CC2(C)OC1(C)C2=O |
| v123 / M7 / dense | 同 | 1 → 1 | 76 → 87 | 否 | (unchanged) |
| v123 / P2 / dense | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v123 / P2 / sparse | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v123 / Q1 / dense | 同 | 1 → 1 | 50 → 227 | 否 | (unchanged) |
| v123 / Q1 / sparse | 同 | 1 → 1 | 50 → 227 | 否 | (unchanged) |
| v123 / Q2 / dense | 同 | 1 → 1 | 22 → 28 | 否 | (unchanged) |
| v123 / Q2 / sparse | 同 | 1 → 1 | 22 → 28 | 否 | (unchanged) |
| v123 / Q3 / dense | 同 | 1 → 1 | 165 → 174 | 否 | (unchanged) |
| v123 / Q3 / sparse | 同 | 1 → 1 | 165 → 174 | 否 | (unchanged) |
| v123 / v121/G3 / dense | 同 | 1 → 1 | 46 → 264 | 否 | (unchanged) |
| v123 / v121/G3 / sparse | 同 | 1 → 1 | 46 → 264 | 否 | (unchanged) |
| v130 / M1 / false | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v130 / P2 / false | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v130 / v130/AMD1 / false | 同 | 1 → 1 | 11 → 15 | 否 | (unchanged) |
| v130 / v130/CR0 / false | 同 | 2 → 2 | 17 → 16 | 否 | (unchanged) |
| v130 / v130/EST1 / false | 同 | 1 → 1 | 5 → 15 | 否 | (unchanged) |
| v131 / M1 / false | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v131 / P2 / false | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v131 / v130/AMD1 / false | 同 | 1 → 1 | 11 → 15 | 否 | (unchanged) |
| v131 / v130/CR0 / false | 同 | 2 → 2 | 17 → 16 | 否 | (unchanged) |
| v131 / v130/EST1 / false | 同 | 1 → 1 | 5 → 15 | 否 | (unchanged) |
| v131 / v131/ASY1 / false | 同 | 1 → 1 | 46 → 67 | 否 | (unchanged) |
| v131 / v131/CR2 / false | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v131 / v131/ETH1 / false | 同 | 1 → 1 | 17 → 16 | 否 | (unchanged) |
| v132 / M1 / false | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v132 / M1b / false | 同 | 1 → 1 | 260 → 278 | 否 | (unchanged) |
| v132 / M4 / false | 同 | – → – | 286 → 265 | 是 | CC(C)=C(C)CCOC=O → CC(=O)CCC=C(C)C |
| v132 / M5 / false | 同 | 1 → 1 | 275 → 293 | 否 | (unchanged) |
| v132 / M5b / false | 同 | 1 → 1 | 275 → 293 | 否 | (unchanged) |
| v132 / M6 / false | 同 | 1 → 1 | 100 → 191 | 否 | (unchanged) |
| v132 / M7 / false | 同 | 1 → 1 | 76 → 87 | 否 | (unchanged) |
| v132 / P2 / false | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v132 / Q1 / false | 同 | 1 → 1 | 50 → 227 | 否 | (unchanged) |
| v132 / Q2 / false | 同 | 1 → 1 | 22 → 28 | 否 | (unchanged) |
| v132 / Q3 / false | 同 | 1 → 1 | 165 → 174 | 否 | (unchanged) |
| v132 / v121/D1 / false | 同 | – → – | 2 → 3 | 是 | CCC(O)(C=O)C=O → CCC(C=O)(C=O)C(C=O)(C=O)CC |
| v132 / v121/E1 / false | 同 | 1 → 1 | 8 → 17 | 否 | (unchanged) |
| v132 / v121/G1 / false | 同 | 1 → 1 | 11 → 39 | 否 | (unchanged) |
| v132 / v121/G3 / false | 同 | 1 → 1 | 46 → 264 | 否 | (unchanged) |
| v132 / v121/S1 / false | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v132 / v130/ALK0 / false | 同 | 1 → 1 | 253 → 300 | 否 | (unchanged) |
| v132 / v130/ALK1 / false | 同 | 1 → 1 | 259 → 300 | 否 | (unchanged) |
| v132 / v130/AMD1 / false | 同 | 1 → 1 | 11 → 15 | 否 | (unchanged) |
| v132 / v130/CR0 / false | 同 | 2 → 2 | 17 → 16 | 否 | (unchanged) |
| v132 / v130/EST1 / false | 同 | 1 → 1 | 5 → 15 | 否 | (unchanged) |
| v132 / v131/ASY1 / false | 同 | 1 → 1 | 46 → 67 | 否 | (unchanged) |
| v132 / v131/CR2 / false | 同 | 1 → 1 | 29 → 30 | 否 | (unchanged) |
| v132 / v131/ETH1 / false | 同 | 1 → 1 | 17 → 16 | 否 | (unchanged) |
| v132 / v132/CYHEX_A / false | 同 | 1 → 1 | 300 → 299 | 否 | (unchanged) |
| v132 / v132/CYHEX_B / false | 同 | 1 → 1 | 300 → 299 | 否 | (unchanged) |
| v132 / v132/M1y575 / false | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v132 / v132/M1y625 / false | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v132 / v132/M1y70 / false | 同 | 1 → 1 | 265 → 300 | 否 | (unchanged) |
| v132 / v132/M1y80 / false | 同 | – → – | 256 → 300 | 否 | (unchanged) |
| v132 / v132/XYL_mod / false | 同 | 1 → 1 | 11 → 14 | 否 | (unchanged) |
| v132 / v132/XYL_weak / false | 同 | 1 → 1 | 11 → 14 | 否 | (unchanged) |
