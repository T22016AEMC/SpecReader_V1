# Rank goldens under the DEFAULT behaviour of release/v1.4.11 eaafee3 (v1.4.11)

Regenerated per docs/RANK_REGRESSION.md after the v1.4.11 changes (overlapping 1H signals and search order; see V1_4_11_CHANGELOG.md). Corresponding commit: **eaafee3** (the first v1.4.11 commit, on top of origin/main 49a8c973 = v1.4.10).
The old folder `default-ce23662/` is kept for comparison. Measurement: step budget only (`SHAPE_BUDGET`), deterministic.

Why regenerated: 65 records change target rank, first place or candidate count. The run was done once with `RANK_REGRESSION_OUT` set and compared with
`default-ce23662/` by `node scripts/rank-regression.mjs diff` (115 records compared); the 65 rows below were checked against the planner's expected list (RANK_CHANGES_EXPECTED.txt): same keys, same old and new (rank, first place, count), line by line.

- **65 records differ in target rank / first place / candidate count**: 4 better (好), 58 same target rank (同), 3 worse (退).
- The 3 worse records are the three copies of sample CR0 (v130/CR0 in v130, v131 and v132): target rank 2 → 5, accepted by the planner.
- 8 more records differ only in other fields (rank, first place and candidate count unchanged).
- 42 records are identical.

| sample (set / id / mode) | change | target rank | candidates | first place changed | first place (old → new) |
|---|---|---|---|---|---|
| v123 / P1 / sparse | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / P1 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / P2 / sparse | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v123 / P2 / dense | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v123 / P3 / sparse | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / P3 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / P4 / sparse | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / P4 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / B1 / sparse | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / B1 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / S2 / sparse | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / S2 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v123 / Q2 / sparse | 同 | 1 → 1 | 28 → 20 | 否 | (unchanged) |
| v123 / Q2 / dense | 同 | 1 → 1 | 28 → 20 | 否 | (unchanged) |
| v123 / Q3 / sparse | 同 | 1 → 1 | 174 → 300 | 否 | (unchanged) |
| v123 / Q3 / dense | 同 | 1 → 1 | 174 → 300 | 否 | (unchanged) |
| v123 / M1b / sparse | 同 | 1 → 1 | 278 → 295 | 否 | (unchanged) |
| v123 / M1b / dense | 同 | 1 → 1 | 278 → 295 | 否 | (unchanged) |
| v123 / M4 / sparse | 好 | – → 1 | 265 → 242 | 是 | CC(=O)CCC=C(C)C → CC(=O)OCCC=C(C)C |
| v123 / M4 / dense | 好 | – → 1 | 265 → 242 | 是 | CC(=O)CCC=C(C)C → CC(=O)OCCC=C(C)C |
| v123 / M6 / sparse | 同 | – → – | 160 → 160 | 是 | CC1=CC2(C)OC1(C)C2=O → CC=C(C)OC(C)=O |
| v123 / M7 / dense | 同 | 1 → 1 | 87 → 300 | 否 | (unchanged) |
| v130 / v130/CR1 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v130 / v130/CR0 / dense | 退 | 2 → 5 | 16 → 42 | 否 | (unchanged) |
| v130 / v130/NITROX / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v130 / v130/AMD1 / dense | 同 | 1 → 1 | 15 → 219 | 否 | (unchanged) |
| v130 / P1 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v130 / P2 / dense | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v130 / P3 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v130 / P4 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v130 / B1 / dense | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v131 / v130/CR1 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v131 / P1 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v131 / P2 / false | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v131 / v130/CR0 / false | 退 | 2 → 5 | 16 → 42 | 否 | (unchanged) |
| v131 / v131/CR2 / false | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v131 / B1 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v131 / v131/ETH1 / false | 同 | 1 → 1 | 16 → 42 | 否 | (unchanged) |
| v131 / v131/ASY1 / false | 同 | 1 → 1 | 67 → 70 | 否 | (unchanged) |
| v131 / v130/AMD1 / false | 同 | 1 → 1 | 15 → 219 | 否 | (unchanged) |
| v132 / M1b / false | 同 | 1 → 1 | 278 → 295 | 否 | (unchanged) |
| v132 / M4 / false | 好 | – → 1 | 265 → 242 | 是 | CC(=O)CCC=C(C)C → CC(=O)OCCC=C(C)C |
| v132 / M7 / false | 同 | 1 → 1 | 87 → 300 | 否 | (unchanged) |
| v132 / Q2 / false | 同 | 1 → 1 | 28 → 20 | 否 | (unchanged) |
| v132 / Q3 / false | 同 | 1 → 1 | 174 → 300 | 否 | (unchanged) |
| v132 / P1 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / P2 / false | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v132 / P3 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / P4 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / B1 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / v121/S1 / false | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v132 / v121/S2 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / v121/S3 / false | 同 | 1 → 1 | 14 → 22 | 否 | (unchanged) |
| v132 / v130/AMD1 / false | 同 | 1 → 1 | 15 → 219 | 否 | (unchanged) |
| v132 / v130/CR0 / false | 退 | 2 → 5 | 16 → 42 | 否 | (unchanged) |
| v132 / v130/CR1 / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / v130/NITROX / false | 同 | 1 → 1 | 13 → 25 | 否 | (unchanged) |
| v132 / v131/ASY1 / false | 同 | 1 → 1 | 67 → 70 | 否 | (unchanged) |
| v132 / v131/CR2 / false | 同 | 1 → 1 | 30 → 125 | 否 | (unchanged) |
| v132 / v131/ETH1 / false | 同 | 1 → 1 | 16 → 42 | 否 | (unchanged) |
| v132.scenarios / v130/ALK0 / false | 好 | – → 1 | 18 → 18 | 否 | (unchanged) |
| v143Bpa / BPA-A / false | 同 | 1 → 1 | 49 → 146 | 否 | (unchanged) |
| v143Bpa / BPA-B / false | 同 | 1 → 1 | 52 → 141 | 否 | (unchanged) |
| v143Bpa / BPA-C / false | 同 | 1 → 1 | 20 → 32 | 否 | (unchanged) |
| v143Bpa / BPA-D / false | 同 | – → – | 43 → 80 | 是 | C#CC(C)(O)c1ccc(O)cc1 → CC(=Cc1ccc(O)cc1)C(C)=Cc1ccc(O)cc1 |
