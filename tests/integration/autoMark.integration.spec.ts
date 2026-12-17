import {test, expect, chromium, type Browser, type Page} from '@playwright/test';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {buildHarness} from './build-harness.mjs';
import {serveDir} from './static-server.mjs';

/**
 * v1.4.4 stop 3 integration test: the same canvas-drawn synthetic pictures as stop 2, now through the whole picture path (upload trace → real tesseract axis reading → automatic calibration → automatic marking).
 *  IR clean:   every drawn band (all are ≥ 10 % deep) is found within 5 cm⁻¹, and no automatic mark sits in a flat region (every mark is within 5 cm⁻¹ of a drawn band).
 *  IR noisy:   only the number of extra marks is reported (and the drawn bands that were missed).
 *  1H clean:   the drawn lines are found within 0.02 ppm.
 * Results go to test-results/automark-results.json.
 */
const IR_BANDS = [3350, 2930, 1715, 1240, 1050, 760];
const H1_LINES = [7.26, 3.7, 2.1, 1.2];
type Case = {kind: 'clean' | 'degraded'; expected: string; id: string; spec: Record<string, unknown>; fileName: string};
const cases: Case[] = (JSON.parse(readFileSync(path.join(process.cwd(), 'tests/integration/cases.json'), 'utf8')) as Case[]).filter(c => c.expected === 'IR' || c.expected === '1H_NMR');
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
  writeFileSync('test-results/automark-results.json', JSON.stringify(rows, null, 1));
  await browser?.close();
  close?.();
});

for (const c of cases) {
  test(`${c.kind}: ${c.id}`, async () => {
    const r = await page.evaluate(([s, f]) => (window as any).SpecAuto.markCase(s, f), [c.spec, c.fileName] as const);
    const isIR = c.expected === 'IR';
    const truth = isIR ? IR_BANDS : H1_LINES;
    const tol = isIR ? 5 : 0.02;
    const xs: number[] = r.peaks.map((p: {x: number}) => p.x);
    const missed = truth.filter(t => !xs.some(x => Math.abs(x - t) <= tol));
    const extra = xs.filter(x => !truth.some(t => Math.abs(x - t) <= tol));
    rows.push({id: c.id, kind: c.kind, calibrated: r.calibrated, source: r.source ?? null, marks: xs.length, drawn: truth.length, missed, extra: extra.length, extraAt: extra, uploadPeaks: r.uploadPeaks});
    if (c.kind === 'clean') {
      expect(r.calibrated, `${c.id}: ${r.reason ?? ''}`).toBe(true);
      expect(r.source).toBe('AUTO_AXIS_OCR');
      expect(missed, `${c.id}: bands not found`).toEqual([]);
      expect(extra, `${c.id}: marks in flat regions`).toEqual([]);
      expect(r.peaks.every((p: {origin: string}) => p.origin === 'AUTO')).toBe(true);
    } else if (r.calibrated) {
      // degraded: whatever calibration was given, the marks are only counted; no assertion on the count
      expect(r.calibrationFailed).toBe(false);
    }
  });
}
