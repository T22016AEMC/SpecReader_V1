/**
 * v1.4.4 stop 2: automatic recognition of spectrum IMAGES (modality, plot frame, axis ticks, axis calibration).
 * Everything in this folder is a pure function of a pixel array (width, height, RGBA); the OCR is injected as a parameter, so the unit tests never load tesseract.js.
 * Nothing here touches the analysis engine, the scoring, the search or the thresholds of the numeric (CSV / JCAMP / XLSX) path.
 */
export interface PixelImage {
  width: number;
  height: number;
  /** RGBA, row-major, 4 bytes per pixel (the layout of canvas ImageData). */
  data: Uint8ClampedArray;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The four modalities this stop distinguishes. MS is only classified, never calibrated automatically. */
export type AutoModality = 'IR' | '1H_NMR' | '13C_NMR' | 'MS';
/** Modalities whose x axis the stop calibrates by itself. */
export type AutoCalibratedModality = 'IR' | '1H_NMR' | '13C_NMR';

export interface PlotFrame extends Rect {
  /** Which sides were really found as lines in the picture (the others are inferred from the axis line or fixed fractions). */
  found: { bottom: boolean; left: boolean; right: boolean; top: boolean };
  status: 'DETECTED' | 'UNCERTAIN';
}

/** A short line on the x axis. Coordinates are continuous image coordinates: pixel i covers [i, i+1), so the centre of a pixel is i + 0.5. */
export interface AxisTick {
  x: number;
  /** Length in pixels of the dark run that leaves the axis line. */
  length: number;
  /** Sum of the ink weight, only used to break ties. */
  strength: number;
  side: 'outside' | 'inside';
}

/** One word as an OCR returns it. Coordinates are those of the SOURCE image (the adapter maps them back from its cropped and enlarged copy). */
export interface OcrWord {
  text: string;
  /** 0–100. */
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface OcrOptions {
  /** Characters the recognition may produce (numbers and the few unit letters). */
  whitelist: string;
}

/** The injected OCR: read the words inside `region` of `image`. */
export type OcrFn = (image: PixelImage, region: Rect, options: OcrOptions) => Promise<OcrWord[]>;

export interface AxisLabel {
  value: number;
  text: string;
  /** The position used for the calibration: the tick it was aligned to, or else the centre of the text. */
  pixelX: number;
  textCenterX: number;
  confidence: number;
  aligned: boolean;
  tickX: number | null;
}

export interface AxisReading {
  labels: AxisLabel[];
  /** All words that are not tick numbers, joined with spaces (the unit and the axis title). */
  unitText: string;
  words: OcrWord[];
  region: Rect;
}

export interface TickReading {
  value: number;
  pixelX: number;
  confidence: number;
  aligned?: boolean;
}
