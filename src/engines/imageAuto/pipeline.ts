import {buildAutoCalibration, type AutoCalibrationResult} from './calibrate';
import {classifyModality, type AxisOcrSummary, type ModalityClassification} from './classify';
import {buildInkMap} from './ink';
import {readAxisLabels} from './labels';
import {detectPlotFrame} from './plotFrame';
import {detectAxisTicks} from './ticks';
import type {AutoModality, AxisReading, AxisTick, OcrFn, PixelImage, PlotFrame, TickReading} from './types';

/**
 * One pass over a spectrum picture: plot frame → ticks → OCR of the axis area → modality. The calibration is made afterwards for a modality (the slot the user chose, the classified one, or the one the user picked
 * from the "uncertain" buttons), without reading the picture again.
 */
export interface ImageAnalysis {
  frame: PlotFrame;
  ticks: AxisTick[];
  reading: AxisReading;
  classification: ModalityClassification;
  /** The ticks that were read, ready for `buildAutoCalibration`. */
  tickReadings: TickReading[];
  /** True when the frame came from the caller (the user dragged it) and was not detected. */
  frameFromUser: boolean;
  /** Milliseconds spent in each stage. */
  timings: {frameMs: number; ticksMs: number; ocrMs: number};
}

export interface AnalyzeOptions {
  fileName: string;
  ocr: OcrFn;
  /** Use this frame instead of detecting one (the user adjusted it). */
  frame?: {left: number; top: number; right: number; bottom: number};
  now?: () => number;
}

export const toTickReadings = (reading: AxisReading): TickReading[] =>
  reading.labels.map(l => ({value: l.value, pixelX: l.pixelX, confidence: l.confidence, aligned: l.aligned}));

export const axisSummary = (reading: AxisReading): AxisOcrSummary => ({text: reading.unitText, ticks: reading.labels.map(l => ({value: l.value, pixelX: l.pixelX}))});

export async function analyzeSpectrumImage(img: PixelImage, options: AnalyzeOptions): Promise<ImageAnalysis> {
  const now = options.now ?? (() => Date.now());
  const t0 = now();
  const ink = buildInkMap(img);
  let frame = detectPlotFrame(img, ink);
  let frameFromUser = false;
  if (options.frame) {
    // v1.4.8: a frame drawn around the whole picture (numbers included) means "look in here": the plot frame found inside it is used. The numbers are read below the frame, so a frame that reaches the bottom would leave nothing to read.
    const o = options.frame, d = frame, inside = d.status === 'DETECTED' && d.left >= o.left - 3 && d.right <= o.right + 3 && d.bottom < o.bottom - Math.max(8, img.height * 0.02) && d.bottom > (o.top + o.bottom) / 2;
    if (!inside) frame = {...options.frame, found: {bottom: true, left: true, right: true, top: true}, status: 'DETECTED'};
    frameFromUser = true;
  }
  const t1 = now();
  const ticks = detectAxisTicks(img, frame, {}, ink);
  const t2 = now();
  const reading = await readAxisLabels(img, frame, ticks, options.ocr);
  const t3 = now();
  const classification = classifyModality(options.fileName, axisSummary(reading));
  return {frame, ticks, reading, classification, tickReadings: toTickReadings(reading), frameFromUser, timings: {frameMs: t1 - t0, ticksMs: t2 - t1, ocrMs: t3 - t2}};
}

/** Calibration for the chosen modality from an analysis (MS and an unclassified modality give a refusal). */
export function calibrateAnalysis(analysis: ImageAnalysis, modality: AutoModality): AutoCalibrationResult {
  return buildAutoCalibration(modality, analysis.tickReadings, analysis.frame);
}
