import {traceNmrPixels} from '../../src/engines/imageAuto';
import {SpectrumParser} from '../../src/engines/spectrumParser';
import {WorkbenchOrchestrator} from '../../src/engines/workbenchOrchestrator';
import type {ExperimentalSpectrumData} from '../../src/types/spectrum';
import {drawNmr, type SynthOptions, type SynthSignal} from './nmrSynth';

const signals: SynthSignal[] = [
  {ppm: 0, h: 1, type: 's', kind: 'tms'}, {ppm: 1.25, h: 3, type: 't', j: [7]}, {ppm: 2.15, h: 3, type: 's'}, {ppm: 3.65, h: 2, type: 'q', j: [7]},
  {ppm: 4.90, h: 1, type: 'd', j: [7]}, {ppm: 7.26, h: 1, type: 's', kind: 'solvent'}, {ppm: 7.85, h: 2, type: 'dd', j: [9, 3]},
];

/**
 * A synthetic ¹H picture as the program holds it after upload and the axis reading: traced curve stored, axis calibrated by the axis reading (AUTO_AXIS_OCR, two knots),
 * frequency as given. Nothing is marked yet.
 */
export function nmrSpectrum(opts: {mhz: number; frequency?: number | null; draw?: Partial<SynthOptions>}): ExperimentalSpectrumData {
  const draw: SynthOptions = {width: 1400, height: 700, mhz: opts.mhz, ppmLeft: 10, ppmRight: -0.5, signals, ...(opts.draw ?? {})};
  const {image, truth} = drawNmr(draw);
  const trace = traceNmrPixels(image, truth.frame);
  const spectrum = SpectrumParser.createImageSpectrum({
    modality: '1H_NMR', fileName: 'synthetic-1h.png', originalImageUrl: 'data:image/png;base64,', imageDimensions: {width: draw.width, height: draw.height},
    calibration: {plotLeftPx: truth.frame.left, plotRightPx: truth.frame.right, plotTopPx: truth.frame.top, plotBottomPx: truth.frame.bottom, plotBoundaryStatus: 'DETECTED'},
    digitizationMethod: 'Manual', detectedSignals: [],
  });
  const withCurve: ExperimentalSpectrumData = {
    ...spectrum, nmrPixelCurve: trace.curve.map(c => ({x: c.x, y: c.y})),
    spectrometerFrequencyMHz: opts.frequency === null ? undefined : opts.frequency ?? opts.mhz,
  };
  return WorkbenchOrchestrator.applyAutoAxisCalibration(withCurve, {
    knots: [{pixelX: truth.pxAt(draw.ppmLeft), physicalX: draw.ppmLeft}, {pixelX: truth.pxAt(draw.ppmRight), physicalX: draw.ppmRight}],
    tickCount: 8, maxError: 0.01, unit: 'ppm', mode: 'LINEAR',
  });
}
