import {cropAndEnlarge, estimateTextHeight} from './preprocess';
import type {OcrFn, OcrWord, PixelImage, Rect} from './types';

/**
 * Browser OCR for the axis area (v1.4.4 stop 2). tesseract.js is loaded ONLY here, with a dynamic import, so a page that never gets a picture never downloads it.
 * Worker, wasm core (LSTM builds) and the English "fast" language data are served from this site under `<base>tesseract/`; nothing is fetched from a CDN.
 * Only the axis strip is recognised (never the whole picture) and only with a whitelist of digits and the few unit letters.
 */
export interface TesseractOcr {
  ocr: OcrFn;
  terminate: () => Promise<void>;
  /** Milliseconds from the start of the first `ocr` call's worker set-up until the worker was ready (first load: download + wasm compile). */
  loadMs: number;
}

/** The text height the recognition works best at (pixels of the glyph band after enlarging). */
const TARGET_TEXT_HEIGHT = 34;
/** PSM 6 (one block of text): PSM 11 (sparse text) dropped single-digit labels. */
const PAGE_SEG_MODE = '6';

let shared: Promise<TesseractOcr> | null = null;

export function tesseractAssetBase(): string {
  const base = (typeof import.meta !== 'undefined' && (import.meta as any).env?.BASE_URL) || '/';
  return new URL(`${String(base).replace(/\/?$/, '/')}tesseract/`, globalThis.location?.href ?? 'http://localhost/').href;
}

async function create(base: string): Promise<TesseractOcr> {
  const t0 = performance.now();
  const T: any = await import('tesseract.js');
  const createWorker = T.createWorker ?? T.default?.createWorker;
  const worker = await createWorker('eng', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base.replace(/\/$/, ''),
    langPath: `${base}lang`,
    gzip: false,
    cacheMethod: 'none',
    workerBlobURL: false,
    logger: () => undefined,
  });
  const loadMs = performance.now() - t0;
  let lastWhitelist = '';
  const ocr: OcrFn = async (image: PixelImage, region: Rect, options) => {
    const textH = estimateTextHeight(image, region);
    const scale = textH > 0 ? Math.max(2, Math.min(6, Math.round(TARGET_TEXT_HEIGHT / textH))) : 3;
    const g = cropAndEnlarge(image, region, scale);
    const canvas = document.createElement('canvas');
    canvas.width = g.width;
    canvas.height = g.height;
    const ctx = canvas.getContext('2d')!;
    const out = ctx.createImageData(g.width, g.height);
    for (let i = 0, p = 0; i < g.data.length; i++, p += 4) { out.data[p] = out.data[p + 1] = out.data[p + 2] = g.data[i]; out.data[p + 3] = 255; }
    ctx.putImageData(out, 0, 0);
    if (lastWhitelist !== options.whitelist) {
      await worker.setParameters({tessedit_char_whitelist: options.whitelist, tessedit_pageseg_mode: PAGE_SEG_MODE, preserve_interword_spaces: '1', user_defined_dpi: '300'});
      lastWhitelist = options.whitelist;
    }
    const res = await worker.recognize(canvas, {}, {blocks: true});
    const words: OcrWord[] = [];
    for (const b of res.data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
      const text = String(w.text ?? '').trim();
      if (!text) continue;
      words.push({
        text, confidence: w.confidence,
        bbox: {x0: g.offsetX + w.bbox.x0 / g.scale, y0: g.offsetY + w.bbox.y0 / g.scale, x1: g.offsetX + w.bbox.x1 / g.scale, y1: g.offsetY + w.bbox.y1 / g.scale},
      });
    }
    return words;
  };
  return {ocr, terminate: async () => { await worker.terminate(); shared = null; }, loadMs};
}

/** One shared worker per page: the first call loads it, later calls reuse it. */
export function getTesseractOcr(base: string = tesseractAssetBase()): Promise<TesseractOcr> {
  if (!shared) shared = create(base).catch(err => { shared = null; throw err; });
  return shared;
}
