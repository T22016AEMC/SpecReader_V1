// v1.4.4 station 1: WCAG 2.1 contrast of the warm-paper theme. Reads the real values from src/theme-paper.css (generated colour tokens + solid-fill anchors) and the paper block of src/index.css (--sr-* values).
// Every pair is asserted on its own (no averages).
import {describe, expect, test} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..', '..');
const themeCss = fs.readFileSync(path.join(root, 'src', 'theme-paper.css'), 'utf8');
const indexCss = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');

/** Custom properties of the `:root[data-theme="paper"] { ... }` blocks of a stylesheet (hex values only). */
function paperVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of css.matchAll(/:root\[data-theme="paper"\]\s*\{([^}]*)\}/g)) {
    for (const m of block[1].matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2].toUpperCase();
  }
  return out;
}
const V = {...paperVars(themeCss), ...paperVars(indexCss)};
const v = (name: string): string => {
  const value = V[name];
  if (!value) throw new Error(`paper variable ${name} not found`);
  return value;
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const BASES = {page: '--color-slate-950', card: '--color-slate-900', recessed: '--color-slate-800'} as const;
const GROUPS = {
  accent: ['cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'teal'],
  warning: ['amber', 'yellow', 'orange'],
  error: ['rose', 'red', 'pink', 'fuchsia'],
  success: ['emerald', 'green', 'lime'],
} as const;

describe('paper theme: anchors are the agreed values', () => {
  test.each([
    ['--color-slate-950', '#F3EEE3'], ['--color-slate-900', '#FAF7F0'], ['--color-slate-800', '#EAE3D3'], ['--color-slate-700', '#CFC5B0'], ['--color-slate-600', '#8C8169'],
    ['--color-slate-500', '#6B6357'], ['--color-slate-400', '#6B6357'], ['--color-slate-300', '#4F483E'], ['--color-slate-200', '#2A2620'], ['--color-slate-100', '#2A2620'], ['--color-slate-50', '#2A2620'],
    ['--color-white', '#2A2620'], ['--color-black', '#F3EEE3'],
    ['--color-cyan-950', '#DCE3EC'], ['--color-cyan-700', '#9FB0C6'], ['--color-cyan-300', '#2E4A6E'],
    ['--color-amber-950', '#F2E3C0'], ['--color-amber-700', '#CDB27A'], ['--color-amber-300', '#7A4E00'],
    ['--color-rose-950', '#F1DAD5'], ['--color-rose-700', '#C99A92'], ['--color-rose-300', '#8E2A26'],
    ['--color-emerald-950', '#DDE7D2'], ['--color-emerald-700', '#9DB592'], ['--color-emerald-300', '#355E32'],
  ])('%s = %s', (name, hex) => expect(v(name)).toBe(hex));
});

describe('paper theme: neutral text on the three surfaces (>= 4.5)', () => {
  const TEXT = {'main text (slate-100)': '--color-slate-100', 'main text (slate-200)': '--color-slate-200', 'main text (slate-50)': '--color-slate-50', 'secondary text (slate-300)': '--color-slate-300', 'muted text (slate-400)': '--color-slate-400', 'muted text (slate-500)': '--color-slate-500'};
  const rows = Object.entries(TEXT).flatMap(([tn, tv]) => Object.entries(BASES).map(([bn, bv]) => [tn, bn, tv, bv] as const));
  test.each(rows)('%s on %s', (_t, _b, tv, bv) => expect(contrast(v(tv), v(bv))).toBeGreaterThanOrEqual(4.5));
});

describe('paper theme: coloured text (>= 4.5) on its own tint and on the three surfaces', () => {
  const rows = Object.entries(GROUPS).flatMap(([group, hues]) => hues.flatMap((hue) => [
    [group, hue, 'its own tint 950', `--color-${hue}-300`, `--color-${hue}-950`] as const,
    [group, hue, 'its own tint 900', `--color-${hue}-300`, `--color-${hue}-900`] as const,
    [group, hue, 'page', `--color-${hue}-300`, BASES.page] as const,
    [group, hue, 'card', `--color-${hue}-300`, BASES.card] as const,
    [group, hue, 'recessed', `--color-${hue}-300`, BASES.recessed] as const,
  ]));
  test.each(rows)('%s / %s text on %s', (_g, _h, _on, fg, bg) => expect(contrast(v(fg), v(bg))).toBeGreaterThanOrEqual(4.5));
  // every text shade of a hue (400..50) is the same text colour, so the shades the UI uses all inherit the result above
  test.each(Object.values(GROUPS).flat().flatMap((hue) => [400, 300, 200, 100, 50].map((s) => [hue, s] as const)))('%s-%i is the group text colour', (hue, shade) => {
    expect(v(`--color-${hue}-${shade}`)).toBe(v(`--color-${hue}-300`));
  });
});

describe('paper theme: form-field border (>= 3.0, non-text contrast)', () => {
  test('input border on the card', () => expect(contrast(v('--color-slate-600'), v(BASES.card))).toBeGreaterThanOrEqual(3));
  test('input border on the page', () => expect(contrast(v('--color-slate-600'), v(BASES.page))).toBeGreaterThanOrEqual(3));
});

describe('paper theme: solid buttons (text on fill >= 4.5), at rest and on hover', () => {
  const rows = Object.keys(GROUPS).flatMap((g) => [[g, 'rest', `--sr-solid-${g}`] as const, [g, 'hover', `--sr-solid-${g}-hover`] as const]);
  test.each(rows)('%s fill (%s)', (_g, _s, fill) => expect(contrast(v('--sr-solid-fg'), v(fill))).toBeGreaterThanOrEqual(4.5));
  test('solid text is the card colour', () => expect(v('--sr-solid-fg')).toBe('#FAF7F0'));
  test.each(Object.keys(GROUPS))('%s solid fill is the group text colour', (g) => {
    const hue = GROUPS[g as keyof typeof GROUPS][0];
    expect(v(`--sr-solid-${g}`)).toBe(v(`--color-${hue}-300`));
  });
  test('hover fill is never lighter than the resting fill', () => {
    for (const g of Object.keys(GROUPS)) expect(luminance(v(`--sr-solid-${g}-hover`))).toBeLessThanOrEqual(luminance(v(`--sr-solid-${g}`)));
  });
});

describe('paper theme: --sr-* values (spectrum plot and brand), text >= 4.5 on page and card, lines >= 3.0', () => {
  const TEXT_VARS = ['--sr-page-fg', '--sr-brand-navy', '--sr-brand-blue', '--sr-plot-curve', '--sr-plot-tick-y', '--sr-plot-tick-x', '--sr-plot-unit', '--sr-plot-label', '--sr-plot-label-selected', '--sr-plot-label-solvent', '--sr-plot-label-noise',
    '--sr-peak-auto', '--sr-peak-user', '--sr-warn', '--sr-error', '--sr-ok', '--sr-calib-a', '--sr-calib-b', '--sr-calib-c', '--sr-calib-d', '--sr-calib-e'];
  const rows = TEXT_VARS.flatMap((n) => [[n, 'page', '#F3EEE3'] as const, [n, 'card', '#FAF7F0'] as const]);
  test.each(rows)('%s on %s', (name, _bg, bg) => expect(contrast(v(name), bg)).toBeGreaterThanOrEqual(4.5));
  test.each([['--sr-plot-axis'], ['--sr-plot-frame']])('%s (line) on page', (name) => expect(contrast(v(name), '#F3EEE3')).toBeGreaterThanOrEqual(3));
  test('plot badge text on the badge fill', () => expect(contrast(v('--sr-plot-badge-fg'), v('--sr-plot-badge-bg'))).toBeGreaterThanOrEqual(4.5));
  test('agreed --sr-* values', () => {
    expect(v('--sr-page-bg')).toBe('#F3EEE3');
    expect(v('--sr-page-fg')).toBe('#2A2620');
    expect(v('--sr-brand-navy')).toBe('#0B4A6F');
    expect(v('--sr-plot-curve')).toBe('#2A2620');
    expect(v('--sr-plot-grid')).toBe('#CFC5B0');
    expect(v('--sr-peak-auto')).toBe('#2E4A6E');
    expect(v('--sr-peak-user')).toBe('#8C3F1A');
    expect(v('--sr-warn')).toBe('#7A4E00');
    expect(v('--sr-error')).toBe('#8E2A26');
    expect([v('--sr-calib-a'), v('--sr-calib-b'), v('--sr-calib-c'), v('--sr-calib-d'), v('--sr-calib-e')]).toEqual(['#2E4A6E', '#8C3F1A', '#355E32', '#7A4E00', '#5B3E73']);
  });
});

// v1.4.4 station 4: colour combinations that the new layout puts on screen and the tests above do not cover yet.
describe('paper theme (station 4): plot area, molecule picture', () => {
  test('the plot area of the spectrum viewer is painted with the card colour', () => {
    expect(v('--sr-plot-bg')).toBe('#FAF7F0');
    expect(v('--sr-plot-bg')).toBe(v(BASES.card));
  });
  test('the RDKit molecule picture is transparent in the paper theme (no white box), white in the others', () => {
    const paper = /:root\[data-theme="paper"\]\s*\{[^}]*--sr-structure-bg:\s*([^;]+);/.exec(indexCss);
    expect(paper?.[1].trim()).toBe('transparent');
    expect(/:root\s*\{[^}]*--sr-structure-bg:\s*#ffffff;/i.test(indexCss)).toBe(true);
  });
  // plot text (axis numbers, curve, labels) is drawn on the plot area = card colour; the rows above test every one of them on the card
  test.each(['--sr-plot-tick-y', '--sr-plot-tick-x', '--sr-plot-unit', '--sr-plot-label', '--sr-plot-curve'])('%s on the plot area', (name) => expect(contrast(v(name), v('--sr-plot-bg'))).toBeGreaterThanOrEqual(4.5));
});

describe('paper theme (station 4): neutral text on the coloured tints of the calibration bar, status line and explanation block', () => {
  // slate-400 (muted) is not put on a coloured tint by the new layout; on the rose tints it would be 4.43:1, so it is deliberately not part of this list
  const NEUTRAL = {'slate-100': '--color-slate-100', 'slate-200': '--color-slate-200', 'slate-300': '--color-slate-300'} as const;
  const TINTS = Object.values(GROUPS).map((hues) => hues[0]);
  const rows = Object.entries(NEUTRAL).flatMap(([nn, nv]) => TINTS.flatMap((hue) => [[nn, hue, 950, nv] as const, [nn, hue, 900, nv] as const]));
  test.each(rows)('%s text on the %s-%i tint', (_n, hue, shade, nv) => expect(contrast(v(nv), v(`--color-${hue}-${shade}`))).toBeGreaterThanOrEqual(4.5));
  // the data check bar is green or blue when nothing is wrong, and the amber 「自動標峰數量異常」 hint is written on it
  test.each([['emerald'], ['cyan']])('amber hint text on the %s data-check bar tint', (hue) => {
    for (const shade of [950, 900]) expect(contrast(v('--color-amber-300'), v(`--color-${hue}-${shade}`))).toBeGreaterThanOrEqual(4.5);
  });
});
