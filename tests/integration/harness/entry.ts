import {analyzeSpectrumImage, calibrateAnalysis, detectPlotFrame, detectAxisTicks, buildInkMap, type AutoModality} from '../../../src/engines/imageAuto';
import {getTesseractOcr, tesseractAssetBase} from '../../../src/engines/imageAuto/tesseractOcr';
import {physicalFromPixel} from '../../../src/engines/scientificEngines/axisCalibration';
import {drawSynthetic, type SynthSpec} from '../../helpers/synthSpectrumImage';
import {SpectrumParser} from '../../../src/engines/spectrumParser';
import {WorkbenchOrchestrator} from '../../../src/engines/workbenchOrchestrator';
import {peakOrigin} from '../../../src/engines/peakOrigin';

/** Browser entry of the stop-2 integration harness: draws a synthetic spectrum, runs the real pipeline with the real tesseract.js, and reports the result against the drawn truth. */
async function runCase(spec: SynthSpec, fileName: string, slotModality?: AutoModality) {
  const {canvas, truth} = drawSynthetic(spec);
  const ctx = canvas.getContext('2d')!;
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const image = {width: d.width, height: d.height, data: d.data};
  const tLoad0 = performance.now();
  const engine = await getTesseractOcr(tesseractAssetBase());
  const loadMs = performance.now() - tLoad0;
  const t0 = performance.now();
  const analysis = await analyzeSpectrumImage(image, {fileName, ocr: engine.ocr});
  const modality = (slotModality ?? (analysis.classification.modality === 'UNCERTAIN' ? undefined : analysis.classification.modality)) as AutoModality | undefined;
  const cal = modality ? calibrateAnalysis(analysis, modality) : null;
  const ms = performance.now() - t0;
  let truthErrors: {value: number; error: number}[] = [];
  if (cal && cal.ok) {
    const map = (px: number) => cal.mode === 'LINEAR' ? cal.intercept! + cal.slope! * px : physicalFromPixel(cal.knots, px);
    truthErrors = truth.ticks.map(t => ({value: t.value, error: Math.abs(map(t.pixelX) - t.value)}));
  }
  const frameErr = {
    left: analysis.frame.left - truth.frame.left, right: analysis.frame.right - truth.frame.right, bottom: analysis.frame.bottom - truth.frame.bottom, top: analysis.frame.top - truth.frame.top,
  };
  return {
    id: spec.id, ms, loadMs, ocrMs: analysis.timings.ocrMs,
    classification: analysis.classification, modality,
    tickCount: analysis.ticks.length, trueTickCount: truth.ticks.length,
    labels: analysis.reading.labels.map(l => ({v: l.value, x: l.pixelX, aligned: l.aligned, conf: l.confidence})),
    unitText: analysis.reading.unitText,
    frameErr,
    cal: cal ? (cal.ok ? {ok: true as const, tickCount: cal.tickCount, maxError: cal.maxError, scaleBreak: cal.scaleBreakAt2000 ?? false, rejected: cal.rejected.length} : {ok: false as const, code: cal.code, reason: cal.reason}) : null,
    truthErrors,
    maxTruthError: truthErrors.length ? Math.max(...truthErrors.map(t => t.error)) : null,
  };
}
function debugFrame(spec: SynthSpec) {
  const {canvas, truth} = drawSynthetic(spec);
  const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  const image = {width: d.width, height: d.height, data: d.data};
  const ink = buildInkMap(image);
  const frame = detectPlotFrame(image, ink);
  const ticks = detectAxisTicks(image, frame, {}, ink);
  return {frame, truth: truth.frame, background: ink.background, ticks: ticks.map(t => ({x: t.x, len: t.length, side: t.side})), trueTicks: truth.ticks.map(t => t.pixelX)};
}

/**
 * Stop 3: the whole picture path as the app runs it, minus React: upload (trace) → axis reading (real OCR) → automatic calibration → automatic marking.
 * Returns the marks with their positions so the test can compare them with the bands that were drawn.
 */
async function markCase(spec: SynthSpec, fileName: string, frequencyMHz?: number) {
  const {canvas, truth} = drawSynthetic(spec);
  const blob: Blob = await new Promise(r => canvas.toBlob(b => r(b!), 'image/png'));
  const file = new File([blob], fileName, {type: 'image/png'});
  const mod = spec.modality as 'IR' | '1H_NMR';
  let spectrum = await SpectrumParser.parseUploadedFile(file, mod, undefined, {disableAutoPeakDetection: false});
  const uploadPeaks = spectrum.peaks.length;
  if (frequencyMHz) spectrum = {...spectrum, spectrometerFrequencyMHz: frequencyMHz};
  const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  const engine = await getTesseractOcr(tesseractAssetBase());
  const analysis = await analyzeSpectrumImage({width: d.width, height: d.height, data: d.data}, {fileName, ocr: engine.ocr});
  const res = calibrateAnalysis(analysis, mod);
  if (!res.ok) return {id: spec.id, calibrated: false, reason: res.reason, uploadPeaks, peaks: [] as {x: number; origin: string}[]};
  const dims = spectrum.imageDimensions || {width: d.width, height: d.height};
  const prevCal = spectrum.imageCalibration || SpectrumParser.buildImageCalibration(spectrum.modality, dims);
  const withFrame = analysis.frame.status === 'DETECTED'
    ? {...spectrum, imageCalibration: {...prevCal, plotLeftPx: Math.round(analysis.frame.left), plotRightPx: Math.round(analysis.frame.right), plotTopPx: Math.round(analysis.frame.top), plotBottomPx: Math.round(analysis.frame.bottom), plotBoundaryStatus: 'DETECTED' as const}}
    : spectrum;
  const cal = WorkbenchOrchestrator.applyAutoAxisCalibration(withFrame, {knots: res.knots, tickCount: res.tickCount, maxError: res.maxError, unit: res.unit, mode: res.mode});
  const marked = WorkbenchOrchestrator.autoMarkIfEnabled(cal);
  return {
    id: spec.id, calibrated: true, source: marked.imageCalibration?.source, uploadPeaks, calibrationFailed: Boolean(marked.calibrationFailed),
    peaks: marked.peaks.map(p => ({x: p.x, y: p.y, origin: peakOrigin(p), multiplicity: p.multiplicity ?? null, integration: p.integration ?? null, j: p.jValues ?? []})),
    traced: Boolean(marked.irPixelCurve?.length || marked.nmrPixelCurve?.length),
    truthTicks: truth.ticks.length,
  };
}
(window as any).SpecAuto = {runCase, drawSynthetic, debugFrame, markCase};
