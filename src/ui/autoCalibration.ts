import {
  analyzeSpectrumImage,
  calibrateAnalysis,
  type AutoCalibratedModality,
  type AutoCalibrationResult,
  type ImageAnalysis,
  type OcrFn,
  type PixelImage,
  type Rect,
} from '../engines/imageAuto';

/**
 * Browser glue for the automatic image calibration (v1.4.4 stop 2): decoding a picture to pixels, running the pure pipeline with the lazily loaded tesseract.js,
 * and the plain-data state the UI keeps per slot. Nothing here changes an analysis; the engine files it touches are only the additive AUTO_AXIS_OCR calibration source.
 */
export type AutoCalStatus = 'RUNNING' | 'APPLIED' | 'FAILED' | 'ERROR' | 'USER_OWNED';

export interface AutoCalPrefill {
  /** Ticks to put into the A–E inputs, sorted left → right (2–5). */
  points: {pixelX: number; value: number}[];
  pixelY: number;
}

export interface AutoCalEntry {
  /** Identity of the picture this belongs to (an old result never lands on a newer picture). */
  sourceKey: string;
  runId: number;
  status: AutoCalStatus;
  calModality: AutoCalibratedModality;
  result?: AutoCalibrationResult;
  analysis?: ImageAnalysis;
  /** The frame the run used (detected or dragged by the user). */
  frame?: Rect;
  frameFromUser: boolean;
  message?: string;
  totalMs?: number;
  prefill?: AutoCalPrefill;
}

export const spectrumSourceKey = (s: {originalImageUrl?: string; fileName?: string}): string =>
  `${s.fileName ?? ''}|${(s.originalImageUrl ?? '').length}|${(s.originalImageUrl ?? '').slice(-48)}`;

const MAX_PIXELS = 12_000_000;

/** Decode an image URL (a data URL here) to RGBA pixels. A picture over 12 megapixels is refused (the automatic reading is for ordinary screenshots and scans). */
export async function loadPixels(url: string): Promise<PixelImage> {
  const img = new Image();
  img.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('圖片無法解碼'));
    img.src = url;
  });
  const w = img.naturalWidth, h = img.naturalHeight;
  if (w * h > MAX_PIXELS) throw new Error('圖片超過 1200 萬像素，不做自動判讀');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('無法建立繪圖區');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  return {width: w, height: h, data: data.data};
}

let ocrPromise: Promise<OcrFn> | null = null;
/** tesseract.js and its wasm / language data are fetched only when the first picture is analysed. */
export function lazyOcr(): Promise<OcrFn> {
  if (!ocrPromise) {
    ocrPromise = import('../engines/imageAuto/tesseractOcr')
      .then(m => m.getTesseractOcr())
      .then(t => t.ocr)
      .catch(err => { ocrPromise = null; throw err; });
  }
  return ocrPromise;
}

export interface AnalyzeResult {analysis: ImageAnalysis; totalMs: number}

/** Frame → ticks → OCR → modality for one picture. `frame` (in picture pixels) replaces the detected frame (the user dragged it). */
export async function analyzePicture(url: string, fileName: string, frame?: Rect): Promise<AnalyzeResult> {
  const t0 = performance.now();
  const [image, ocr] = await Promise.all([loadPixels(url), lazyOcr()]);
  const analysis = await analyzeSpectrumImage(image, {fileName, ocr, frame});
  return {analysis, totalMs: performance.now() - t0};
}

/** The ticks to pre-fill into the A–E inputs: a successful IR calibration gives its 2–5 knots; otherwise the trusted ticks, spread evenly (IR up to five, NMR up to three), left → right. */
export function prefillFrom(result: AutoCalibrationResult, frameBottom: number, alignedPixelX?: ReadonlySet<number>): AutoCalPrefill | undefined {
  // A label that was not matched to a tick mark only has the centre of its text as position: too imprecise to offer as a calibration point.
  const pts = result.ok
    ? result.knots.map(k => ({pixelX: k.pixelX, value: k.physicalX}))
    : [...result.trusted].filter(t => !alignedPixelX || alignedPixelX.has(t.pixelX)).sort((a, b) => a.pixelX - b.pixelX).map(t => ({pixelX: t.pixelX, value: t.value}));
  if (pts.length < 2) return undefined;
  const want = result.modality === 'IR' ? 5 : 3;
  const k = Math.min(want, pts.length);
  const picked = Array.from({length: k}, (_, i) => pts[Math.round((i * (pts.length - 1)) / (k - 1))]);
  return {points: picked, pixelY: frameBottom};
}

export const calibratedModalityOf = (mod: string): AutoCalibratedModality | null =>
  mod === 'IR' || mod === '1H_NMR' || mod === '13C_NMR' ? mod : null;

export {calibrateAnalysis};
