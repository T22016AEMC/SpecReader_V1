// Builds the browser harness for the stop-2 integration test (esbuild, one IIFE file) and copies the OCR assets next to it. Output: test-results/integration-harness/
import {build} from 'esbuild';
import {mkdir, cp, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';

export async function buildHarness(root = process.cwd()) {
  const out = path.join(root, 'test-results', 'integration-harness');
  await rm(out, {recursive: true, force: true});
  await mkdir(out, {recursive: true});
  await build({
    entryPoints: [path.join(root, 'tests/integration/harness/entry.ts')],
    bundle: true, format: 'iife', platform: 'browser', target: 'es2022', outfile: path.join(out, 'harness.js'), logLevel: 'error',
    define: {'import.meta.env.BASE_URL': '"/"'},
    // stop 3: the harness imports the orchestrator (no chemistry is run here), which reaches RDKit; its wasm loader is not needed and is stubbed out
    plugins: [{name: 'stub-rdkit', setup(b) {
      b.onResolve({filter: /^@rdkit\/rdkit/}, a => ({path: a.path, namespace: 'stub-rdkit'}));
      b.onLoad({filter: /.*/, namespace: 'stub-rdkit'}, () => ({contents: 'export default function initRDKitModule(){return Promise.reject(new Error("RDKit is not loaded in the harness"));}', loader: 'js'}));
    }}],
  });
  await cp(path.join(root, 'public', 'tesseract'), path.join(out, 'tesseract'), {recursive: true});
  await writeFile(path.join(out, 'harness.html'), '<!doctype html><meta charset="utf-8"><title>harness</title><body><script src="/harness.js"></script></body>');
  return out;
}
