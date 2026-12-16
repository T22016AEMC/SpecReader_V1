import {test, expect, chromium, type Browser, type Page} from '@playwright/test';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {buildHarness} from './build-harness.mjs';
import {serveDir} from './static-server.mjs';

/**
 * v1.4.4 stop 2 integration test: synthetic spectrum pictures are DRAWN on a canvas in Chromium (no real spectrum, nothing from benchmark/), then the real pipeline
 * (frame → ticks → real tesseract.js OCR → modality → calibration) runs on them. Acceptance is per case, not in aggregate:
 *  clean case:    must calibrate, every labelled tick within the threshold, modality correct.
 *  degraded case: may give up; a calibration it gives must be within the threshold; the modality may be 不確定 but never wrong.
 * Results are also written to test-results/integration-results.json (the report table is made from it).
 */
const TOL: Record<string, number> = {IR: 5, '1H_NMR': 0.02, '13C_NMR': 0.3};
type Case = {kind: 'clean' | 'degraded'; expected: string; id: string; spec: unknown; fileName: string};
const cases: Case[] = JSON.parse(readFileSync(path.join(process.cwd(), 'tests/integration/cases.json'), 'utf8'));
const rows: Record<string, unknown>[] = [];
let browser: Browser, page: Page, close: () => void;

test.describe.configure({mode: 'serial'});
test.beforeAll(async () => {
  const dir = await buildHarness(process.cwd());
  const s = await serveDir(dir);
  close = () => s.server.close();
  browser = await chromium.launch({channel: process.env.E2E_BROWSER_CHANNEL || 'chrome'});
  page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${s.port}/harness.html`);
});
test.afterAll(async () => {
  mkdirSync('test-results', {recursive: true});
  writeFileSync('test-results/integration-results.json', JSON.stringify(rows, null, 1));
  await browser?.close();
  close?.();
});

for (const c of cases) {
  test(`${c.kind}: ${c.id}`, async () => {
    const r = await page.evaluate(([s, f]) => (window as any).SpecAuto.runCase(s, f), [c.spec, c.fileName] as const);
    const cls = r.classification.modality as string;
    const tol = TOL[c.expected];
    const outcome = r.cal ? (r.cal.ok ? 'CALIBRATED' : 'GAVE_UP') : 'UNCERTAIN';
    rows.push({
      id: c.id, kind: c.kind, expected: c.expected, classified: cls, outcome, giveUpCode: r.cal && !r.cal.ok ? r.cal.code : null,
      ticksRead: r.labels.length, ticksDrawn: r.trueTickCount, checkError: r.cal?.ok ? r.cal.maxError : null,
      truthError: r.maxTruthError, tolerance: tol, ms: Math.round(r.ms), ocrMs: Math.round(r.ocrMs), workerLoadMs: Math.round(r.loadMs),
    });
    // never a wrong modality
    expect(['UNCERTAIN', c.expected]).toContain(cls);
    // any calibration given is within the threshold at EVERY labelled tick
    if (r.cal?.ok) for (const t of r.truthErrors) expect(t.error, `${c.id} tick ${t.value}`).toBeLessThanOrEqual(tol);
    if (c.kind === 'clean') {
      expect(cls).toBe(c.expected);
      expect(r.cal?.ok, `${c.id}: ${r.cal && !r.cal.ok ? r.cal.reason : 'no calibration'}`).toBe(true);
      expect(r.truthErrors.length).toBeGreaterThanOrEqual(3);
    }
    // the stop's time budget: no image over 5 s
    expect(r.ms).toBeLessThan(5000);
  });
}
