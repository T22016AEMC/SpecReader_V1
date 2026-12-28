// v1.4.4 stop 4: the folding pieces of the new layout. Rendered with react-dom/server: `hidden` and visually hidden content is in the markup, so "folded but still in the page" is checked directly.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {EvidenceCenter, ExplainBlock, StatusLine, type EvidenceCenterProps} from '../../src/ui/layoutParts';
import {BulkUploadZone} from '../../src/components/BulkUploadZone';

const noop = () => undefined;
const base: EvidenceCenterProps = {variant: 'summary', formula: '', onFormula: noop, weight: '', onWeight: noop, polymer: false, onPolymer: noop, notes: '', onNotes: noop, hasFormula: false, modalities: [], onReset: noop, resetActive: true};
const html = (props: Partial<EvidenceCenterProps>) => renderToStaticMarkup(React.createElement(EvidenceCenter, {...base, ...props}));
const text = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

describe('EvidenceCenter', () => {
  it('summary: one line 「分子式：未提供｜分子量：未提供｜備註：無」 and an 「編輯」 button', () => {
    const h = html({});
    expect(text(h)).toContain('分子式：未提供 ｜ 分子量：未提供 ｜ 備註：無');
    expect(h).toContain('data-testid="evidence-edit"');
    expect(text(h)).toContain('編輯');
    expect(h).toContain('aria-expanded="false"');
  });
  it('summary shows the formula, the notes and the spectra when they are given', () => {
    const t = text(html({formula: ' C2H6O ', notes: 'FeCl3 呈色', modalities: ['IR', '1H_NMR'], hasFormula: true}));
    expect(t).toContain('分子式：C2H6O');
    expect(t).toContain('備註：FeCl3 呈色');
    expect(t).toContain('光譜：IR、1H_NMR');
  });
  it('summary keeps both input boxes (and the reset button) in the page, visually hidden until editing or focus', () => {
    const h = html({});
    expect(h).toContain('aria-label="分子式（選填）"');
    expect(h).toContain('aria-label="其他化學證據備註（選填）"');
    expect(h).toContain('重置空白未知物');
    expect(h).toMatch(/data-testid="evidence-editor" data-open="false" class="sr-only focus-within:not-sr-only/);
  });
  it('card (page 1): title 「Mode A 輸入證據中心」, both inputs, reset, summary line', () => {
    const h = html({variant: 'card', modalities: ['IR']});
    expect(text(h)).toContain('Mode A 輸入證據中心');
    expect(h).toContain('aria-label="分子式（選填）"');
    expect(text(h)).toContain('○ 分子式未提供');
    expect(text(h)).toContain('光譜：IR');
    expect(h).not.toContain('evidence-edit');
  });
  it('v1.4.7: the weight box is next to the formula box; the summary shows the weight, says when it is not used, and unreadable text is explained', () => {
    for (const variant of ['card', 'summary'] as const) expect(html({variant})).toContain('aria-label="分子量（選填）"');
    expect(text(html({weight: '228'}))).toContain('分子量：228');
    expect(text(html({weight: '228', formula: 'C15H16O2', hasFormula: true}))).toContain('228（已填分子式，不使用）');
    expect(html({variant: 'card', weight: '約 228'})).toContain('data-testid="weight-problem"');
    expect(html({variant: 'card', weight: '228'})).not.toContain('weight-problem');
  });
  it('the title text appears once per variant (E2E finds it with getByText)', () => {
    expect((text(html({variant: 'card'})).match(/Mode A 輸入證據中心/g) ?? []).length).toBe(1);
    expect((text(html({variant: 'summary'})).match(/Mode A 輸入證據中心/g) ?? []).length).toBe(0);
  });
});

describe('ExplainBlock and StatusLine', () => {
  it('the explanation is in the page but hidden; the toggle says 說明', () => {
    const h = renderToStaticMarkup(React.createElement(ExplainBlock, {testId: 'x', children: React.createElement('p', null, '很長的一句說明')}));
    expect(h).toContain('很長的一句說明');
    expect(h).toMatch(/data-testid="x"[^>]*hidden/);
    expect(h).toContain('aria-expanded="false"');
    expect(text(h)).toContain('說明');
  });
  it('the status line shows one message with a close button, and nothing without a message', () => {
    expect(renderToStaticMarkup(React.createElement(StatusLine, {message: null, onDismiss: noop}))).toBe('');
    const h = renderToStaticMarkup(React.createElement(StatusLine, {message: '已載入光譜圖片', onDismiss: noop}));
    expect(text(h)).toContain('已載入光譜圖片');
    expect(h).toContain('aria-label="關閉這則訊息"');
  });
});

describe('BulkUploadZone compact', () => {
  const props = {items: [], slots: [{id: 'IR', shortLabel: 'IR'}], onFiles: noop, onPick: noop, onReplace: noop, onClear: noop};
  it('shrinks to 「＋再加入圖譜」 once a file is loaded, and still holds the explanation; it never contains an input element', () => {
    const compact = renderToStaticMarkup(React.createElement(BulkUploadZone, {...props, compact: true}));
    expect(compact).toContain('＋再加入圖譜');
    expect(compact).toContain('點這裡選檔');
    expect(compact).not.toContain('<input');
    const full = renderToStaticMarkup(React.createElement(BulkUploadZone, props));
    expect(full).toContain('一次放入多個光譜');
    expect(full).not.toContain('<input');
  });
});
