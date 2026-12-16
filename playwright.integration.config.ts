import {defineConfig} from '@playwright/test';
/** v1.4.4 stop 2: canvas-drawn spectra + real tesseract.js in Chromium. Run: npx playwright test -c playwright.integration.config.ts */
export default defineConfig({testDir: 'tests/integration', testMatch: /.*\.spec\.ts/, timeout: 120000, workers: 1, reporter: [['list']]});
