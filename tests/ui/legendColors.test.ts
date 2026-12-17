// v1.4.4 stop 4 (fix A): the viewer's legend dots and the marks read the SAME colour variables, and they are the stop-3 ones (automatic = blue, manual = ochre).
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {PEAK_COLOR, peakOriginColor} from '../../src/engines/peakOrigin';
import {PEAK_LEGEND_ITEMS, PeakLegendItems} from '../../src/ui/layoutParts';
import type {SpectralPeak} from '../../src/types/spectrum';

const autoPeak = {id: 'a', x: 1, y: 1, detectionSource: 'AUTO_IMAGE_DETECTION', provenance: 'AI_DETECTED'} as unknown as SpectralPeak;
const manualPeak = {id: 'm', x: 1, y: 1, detectionSource: 'MANUAL', manualPeak: true} as unknown as SpectralPeak;
const css = readFileSync('src/index.css', 'utf8');
const cssValue = (name: string): string[] => [...css.matchAll(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`, 'g'))].map(m => m[1]);

describe('legend colours come from the same source as the peak marks', () => {
  it('the legend dots for automatic and manual are exactly the colours peakOriginColor gives the marks', () => {
    const color = (id: string) => PEAK_LEGEND_ITEMS.find(i => i.id === id)?.color;
    expect(color('auto')).toBe(peakOriginColor(autoPeak));
    expect(color('user')).toBe(peakOriginColor(manualPeak));
    expect(color('auto')).toBe('var(--sr-peak-auto)');
    expect(color('user')).toBe('var(--sr-peak-user)');
  });
  it('every legend dot uses a PEAK_COLOR variable (no colour literal, no Tailwind colour class)', () => {
    const allowed = new Set<string>(Object.values(PEAK_COLOR));
    for (const item of PEAK_LEGEND_ITEMS) expect(allowed.has(item.color), item.id).toBe(true);
    const h = renderToStaticMarkup(React.createElement(PeakLegendItems));
    expect(h).not.toMatch(/bg-(emerald|amber|rose|purple|slate|sky|blue)-\d/);
    expect(h).not.toMatch(/#[0-9a-fA-F]{3,6}/);
    expect(h).toContain('style="background-color:var(--sr-peak-auto)"');
    expect(h).toContain('style="background-color:var(--sr-peak-user)"');
  });
  it('the viewer draws its marks from the same PEAK_COLOR table and has no colour literals of its own for them', () => {
    const src = readFileSync('src/components/SpectrumViewer.tsx', 'utf8');
    expect(src).toContain('PeakLegendItems');
    expect(src).not.toMatch(/bg-emerald-400|bg-rose-500|bg-purple-400|bg-slate-500/);
    expect(src).not.toContain('"var(--sr-peak-solvent)"');
    expect(src).not.toContain('"var(--sr-peak-noise)"');
  });
  it('the variables are the stop-3 colours: automatic blue, manual ochre (paper theme), and a different pair in the default theme', () => {
    expect(cssValue('--sr-peak-auto')).toEqual(['#38bdf8', '#2E4A6E']);
    expect(cssValue('--sr-peak-user')).toEqual(['#f59e0b', '#8C3F1A']);
  });
  it('the legend explains automatic and manual separately', () => {
    const h = renderToStaticMarkup(React.createElement(PeakLegendItems));
    expect(h).toContain('自動標記');
    expect(h).toContain('手動標記');
    expect(h).toContain('原始像素標記');
  });
});
