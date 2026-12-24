# Rank goldens under the DEFAULT behaviour of release/v1.4.8 8bf9874 (v1.4.8)

Regenerated per docs/RANK_REGRESSION.md after the v1.4.8 changes (total switch `useV148`, default ON: azine candidates, grouped 1H match, v148 gate, new 「分子式」「分子量」 box titles). Corresponding commit: **8bf9874** (the first v1.4.8 commit, on top of origin/main 26ea36f = v1.4.7).
The old folder `default-51b4122/` is kept for comparison. Measurement: step budget only (`SHAPE_BUDGET`), deterministic.

Why regenerated: seven records change target rank, first place or candidate count. The run was done once with `RANK_REGRESSION_OUT` set and compared with
`default-51b4122/` by `node scripts/rank-regression.mjs diff` (52 of 115 records differ, 63 identical); the seven rows below were checked against the planner's expected list (RANK_CHANGES_EXPECTED.txt): same keys, same old and new (rank, first place, count), line by line.

- **7 records differ in target rank / first place / candidate count**: 6 better (好), 1 same rank (同), 0 worse (退).
- 45 more records differ only in other fields (rank, first place and candidate count unchanged; scores and the other entries of the top-5 list; 9 of them also carry a step count that did not change).

| sample (set / id / mode) | change | target rank | candidates | first place changed | first place (old → new) |
|---|---|---|---|---|---|
| v131 / v131/CR2 / false | 好 | 2 → 1 | 29 → 29 | 是 | Cc1ccc(C2OC2c2ccc(C)cc2)cc1 → Cc1ccc(O)cc1 |
| v132 / v121/S3 / false | 好 | 3 → 1 | 14 → 14 | 是 | CC(=C(C)c1ccc(O)cc1)c1ccc(O)cc1 → CC(C)(c1ccc(O)cc1)c1ccc(O)cc1 |
| v132 / v131/CR2 / false | 好 | 2 → 1 | 29 → 29 | 是 | Cc1ccc(C2OC2c2ccc(C)cc2)cc1 → Cc1ccc(O)cc1 |
| v132.scenarios / v130/ALK1 | 好 | 2 → 1 | 18 → 18 | 否 | C7H12O → C7H12O (the molecular-formula hypothesis list) |
| v143Bpa / BPA-A | 好 | 3 → 1 | 41 → 41 | 是 | CC(=C(C)c1ccc(O)cc1)c1ccc(O)cc1 → CC(C)(c1ccc(O)cc1)c1ccc(O)cc1 |
| v143Bpa / BPA-B | 好 | 3 → 1 | 52 → 52 | 是 | CC(=C(C)c1ccc(O)cc1)c1ccc(O)cc1 → CC(C)(c1ccc(O)cc1)c1ccc(O)cc1 |
| v143Bpa / BPA-D | 同 | – → – | 30 → 30 | 是 | COC1Oc2ccccc2O1 → C#CC(C)(O)c1ccc(O)cc1 |
