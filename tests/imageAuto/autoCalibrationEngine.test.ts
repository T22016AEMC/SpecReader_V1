import {beforeAll, describe, expect, it} from 'vitest';
import {initializeRDKit} from '../../src/engines/scientificEngines/rdkitAdapter';
import {SpectrumParser} from '../../src/engines/spectrumParser';
import {WorkbenchOrchestrator} from '../../src/engines/workbenchOrchestrator';
import {irCalibrationTrusted, prepareIR} from '../../src/engines/scientificEngines/irSignalProcessing';
import {calibrationStatus} from '../../src/ui/calibrationStatus';
import {refPoint, syntheticSegmentedIRImage, BANDS} from '../irAxisFixture';

// v1.4.4 stop 2: an automatic (axis-label) calibration converts the marks but is NOT a user calibration, so the trust rules of the analysis stay as before.
// The picture is a synthetic placeholder (tests/irAxisFixture.ts).
beforeAll(() => initializeRDKit());
const knots = (cms: number[]) => cms.map(cm => ({pixelX: refPoint(cm).pixelX, physicalX: refPoint(cm).physicalX}));
const auto = (s = syntheticSegmentedIRImage()) => WorkbenchOrchestrator.applyAutoAxisCalibration(s, {knots: knots([4000, 3000, 2000, 1000, 500]), tickCount: 9, maxError: 0.8, unit: 'cm⁻¹', mode: 'PIECEWISE'});

describe('applyAutoAxisCalibration', () => {
  it('converts the marks to physical coordinates and keeps their ids and pixel positions', () => {
    const before = syntheticSegmentedIRImage();
    const s = auto(before);
    expect(s.calibrationFailed).toBeFalsy();
    expect(s.imageCalibration?.source).toBe('AUTO_AXIS_OCR');
    expect(s.imageCalibration?.autoCalibration).toMatchObject({tickCount: 9, maxError: 0.8, unit: 'cm⁻¹', mode: 'PIECEWISE'});
    expect(s.peaks.map(p => p.id).sort()).toEqual(before.peaks.map(p => p.id).sort());
    for (const p of s.peaks) {
      const old = before.peaks.find(q => q.id === p.id)!;
      expect(p.pixelX).toBe(old.pixelX);
      expect(p.isCalibrated).toBe(true);
    }
    for (const [cm] of BANDS) expect(s.peaks.some(p => Math.abs(p.x - cm) <= 8), `band ${cm}`).toBe(true);
  });
  it('is calibrated for the engine, but not a user calibration, not trusted, and not "two-point calibrated"', () => {
    const s = auto();
    expect(SpectrumParser.isSpectrumCalibrated(s)).toBe(true);
    expect(SpectrumParser.isUserCalibratedSource(s.imageCalibration?.source)).toBe(false);
    expect(s.digitizedMetadata?.isTwoPointCalibrated ?? false).toBe(false);
    expect(irCalibrationTrusted(s, 600, 3500)).toBe(false);
    expect(calibrationStatus(s)).toMatchObject({kind: 'AUTO', level: 'warn', userCalibrated: false});
  });
  it('the IR analysis input is exactly the page marks: no continuous curve from an unconfirmed calibration', () => {
    const s = auto();
    const prepared = prepareIR(s);
    expect(prepared.peaks.length).toBe(s.peaks.length);
  });
  it('a user calibration through the same knots becomes a user calibration and is trusted', () => {
    const user = WorkbenchOrchestrator.applyPiecewiseCalibration(auto(), {points: knots([4000, 3000, 2000, 1000, 500]).map(k => ({pixelX: k.pixelX, realX: k.physicalX})), presetId: null});
    expect(user.imageCalibration?.source).toBe('USER_CORRECTED');
    expect(SpectrumParser.isUserCalibratedSource(user.imageCalibration?.source)).toBe(true);
    expect(irCalibrationTrusted(user, 600, 3500)).toBe(true);
    expect(calibrationStatus(user).kind).toBe('USER');
  });
  it('the default path is unchanged: calibrateImageFromPiecewise without the option still writes USER_CORRECTED at 0.98', () => {
    const s = SpectrumParser.calibrateImageFromPiecewise(syntheticSegmentedIRImage(), knots([4000, 2000, 500]));
    expect(s.imageCalibration).toMatchObject({source: 'USER_CORRECTED', confidence: 0.98});
    expect(s.imageCalibration?.autoCalibration).toBeUndefined();
  });
  it('bad knots are refused and nothing is applied', () => {
    const s = WorkbenchOrchestrator.applyAutoAxisCalibration(syntheticSegmentedIRImage(), {knots: [{pixelX: 100, physicalX: 4000}, {pixelX: 100, physicalX: 400}], tickCount: 3, maxError: 0, unit: 'cm⁻¹', mode: 'PIECEWISE'});
    expect(s.calibrationFailed).toBe(true);
  });
});
