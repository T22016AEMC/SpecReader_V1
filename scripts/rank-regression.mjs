// Helper of the pre-release rank regression (docs/RANK_REGRESSION.md).
//   node scripts/rank-regression.mjs diff  <outDir> [baselineName]   list every sample whose result differs from the baseline (rank / first place / count / any other field)
//   node scripts/rank-regression.mjs build <outDir> <newBaselineName> <commit>   write tests/goldens/<newBaselineName>/*.baseline.default.json from a run done with RANK_REGRESSION_OUT=<outDir>
// <outDir> is the folder a run of `pnpm test:rank-regression` wrote when RANK_REGRESSION_OUT was set (one json per sample).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['v123', 'v130', 'v131', 'v132', 'v132.scenarios', 'v143Bpa'];
const [, , cmd, outDir, a3, a4] = process.argv;
const digest = r => ({targetRank: r.targetRank ?? null, first: r.top5?.[0]?.smiles ?? r.top?.[0]?.smiles ?? r.top3?.[0] ?? null, count: r.ranked ?? r.hypotheses ?? null});
const load = dir => fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const currentBaseline = () => fs.readFileSync(path.join(root, 'tests', 'rank-regression', 'jobs.ts'), 'utf8').match(/BASELINE_DIR = '([^']+)'/)[1];
const baselineName = () => (cmd === 'diff' ? a3 : undefined) ?? currentBaseline();
const label = (file, r) => `${file} ${r.sample ?? r.id}${r.mode ? ' ' + r.mode : ''}${r.typed === true ? ' typed' : ''}`;
if (cmd === 'diff') {
  const name = baselineName();
  const jobs = load(outDir);
  const rows = []; let same = 0;
  for (const f of FILES) {
    const base = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'goldens', name, `${f}.baseline.default.json`), 'utf8')).samples;
    const mine = jobs.filter(j => j.file === f).map(j => j.m);
    for (const b of base) {
      const m = mine.find(x => (x.sample ?? x.id) === (b.sample ?? b.id) && (x.mode ?? null) === (b.mode ?? null) && (x.typed ?? null) === (b.typed ?? null));
      if (!m) { rows.push({l: label(f, b), kind: 'MISSING'}); continue; }
      const db = digest(b), dm = digest(m);
      const digestSame = JSON.stringify(db) === JSON.stringify(dm), allSame = JSON.stringify(b) === JSON.stringify(m);
      if (allSame) { same++; continue; }
      rows.push({l: label(f, b), kind: digestSame ? 'other-fields' : 'DIGEST', rank: `${db.targetRank ?? '-'} -> ${dm.targetRank ?? '-'}`, count: `${db.count} -> ${dm.count}`, firstChanged: db.first !== dm.first, steps: b.steps !== undefined ? `${b.steps} -> ${m.steps}` : ''});
    }
  }
  console.log(`baseline ${name}: ${same} identical records, ${rows.length} differ`);
  for (const r of rows) console.log(JSON.stringify(r));
} else if (cmd === 'build') {
  const name = a3, commit = a4;
  const jobs = load(outDir), meta = JSON.parse(fs.readFileSync(path.join(outDir, fs.existsSync(path.join(outDir, '_meta.shard0.json')) ? '_meta.shard0.json' : '_meta.json'), 'utf8')) /* one file per shard since v1.4.7 */;
  const dest = path.join(root, 'tests', 'goldens', name); fs.mkdirSync(dest, {recursive: true});
  const old = baselineName();
  for (const f of FILES) {
    const oldBody = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'goldens', old, `${f}.baseline.default.json`), 'utf8'));
    const order = oldBody.samples; const mine = jobs.filter(j => j.file === f).map(j => j.m);
    const samples = order.map(b => mine.find(x => (x.sample ?? x.id) === (b.sample ?? b.id) && (x.mode ?? null) === (b.mode ?? null) && (x.typed ?? null) === (b.typed ?? null)));
    if (samples.some(s => !s)) throw new Error(`incomplete run for ${f}`);
    fs.writeFileSync(path.join(dest, `${f}.baseline.default.json`), JSON.stringify({note: `${oldBody.note.split('.')[0]}; regenerated for ${commit} (see README.md in this folder).`, meta: {commit, config: meta}, samples}, null, 1) + '\n');
  }
  console.log('written', dest);
} else { console.error('usage: diff <outDir> [baselineName] | build <outDir> <newBaselineName> <commit>'); process.exit(2); }
