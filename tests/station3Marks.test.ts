import {describe,expect,it} from 'vitest';
import {SpectrumParser} from '../src/engines/spectrumParser';
import {WorkbenchOrchestrator} from '../src/engines/workbenchOrchestrator';
import {prepareIR} from '../src/engines/scientificEngines/irSignalProcessing';
import {peakOrigin,isUnconfirmedAutoPeak} from '../src/engines/peakOrigin';
import {buildDataCheck} from '../src/ui/dataCheck';
import {irDirectionOf,snapModeFor} from '../src/ui/irDirection';
import type {ExperimentalSpectrumData,SpectralPeak} from '../src/types/spectrum';
import {nmrSpectrum} from './imageAuto/nmrSpectrum';
import {BANDS,refPoint,syntheticSegmentedIRImage,transmittance} from './irAxisFixture';

/** v1.4.4 stop 3: mark origin, the per-spectrum switch, confirmation, deleted peaks never coming back (every path), snap direction. Synthetic data only. */
const csv=(abs:boolean)=>[abs?'wavenumber,absorbance':'wavenumber,transmittance',...Array.from({length:1700},(_,i)=>{const x=4000-2*i;const t=transmittance(x,BANDS);return `${x},${(abs?(100-t)/100:t).toFixed(4)}`;})].join('\n');
const load=(text:string)=>SpectrumParser.parseUploadedFile(new File([text],'synthetic-ir.csv'),'IR',undefined,{disableAutoPeakDetection:false});
const knots=(cms:number[])=>cms.map(cm=>({pixelX:refPoint(cm).pixelX,realX:refPoint(cm).physicalX}));
const userCal=(s=syntheticSegmentedIRImage([]))=>WorkbenchOrchestrator.applyPiecewiseCalibration(s,{points:knots([4000,3000,2000,1000,500]),presetId:null});
const autoCal=(s=syntheticSegmentedIRImage([]))=>WorkbenchOrchestrator.applyAutoAxisCalibration(s,{knots:knots([4000,3000,2000,1000,500]).map(k=>({pixelX:k.pixelX,physicalX:k.realX})),tickCount:9,maxError:0.8,unit:'cm⁻¹',mode:'PIECEWISE'});
const near=(s:ExperimentalSpectrumData,x:number,tol=6)=>s.peaks.some(p=>Math.abs(p.x-x)<tol);
const autoIds=(s:ExperimentalSpectrumData)=>s.peaks.filter(p=>peakOrigin(p)==='AUTO').map(p=>p.id);

describe('peak origin',()=>{
 it('auto marks, manual marks and edited auto marks are told apart',async()=>{
  const s=WorkbenchOrchestrator.autoMarkPeaks(autoCal());
  expect(s.peaks.length).toBeGreaterThan(4);
  expect(s.peaks.every(p=>peakOrigin(p)==='AUTO'&&!p.autoConfirmed)).toBe(true);
  const manual=WorkbenchOrchestrator.addManualPeak(s,{x:1715,y:30,isCalibrated:true,signalDirection:'ABSORPTION_VALLEY'});
  const m=manual.peaks.find(p=>!s.peaks.some(o=>o.id===p.id))!;
  expect(peakOrigin(m)).toBe('MANUAL');
  const victim=s.peaks[0];
  const edited=WorkbenchOrchestrator.updatePeak(s,victim.id,{note:'mine'});
  expect(peakOrigin(edited.peaks.find(p=>p.id===victim.id)!)).toBe('MANUAL');
  // a file's own peak list (no detection source) counts as manual
  expect(peakOrigin({id:'x',x:1,y:1} as SpectralPeak)).toBe('MANUAL');
 });
 it('confirm all keeps them automatic and changes no value',()=>{
  const s=WorkbenchOrchestrator.autoMarkPeaks(autoCal());
  const c=SpectrumParser.confirmAutoPeaks(s);
  expect(c.peaks.every(p=>peakOrigin(p)==='AUTO'&&p.autoConfirmed===true&&!isUnconfirmedAutoPeak(p))).toBe(true);
  expect(c.peaks.map(p=>[p.id,p.x,p.y])).toEqual(s.peaks.map(p=>[p.id,p.x,p.y]));
 });
});

describe('IR image: auto marking after calibration',()=>{
 it('the axis reading (AUTO_AXIS_OCR) is enough; no user calibration needed',()=>{
  const a=autoCal();
  expect(a.imageCalibration?.source).toBe('AUTO_AXIS_OCR');
  expect(SpectrumParser.isUserCalibratedSource(a.imageCalibration?.source)).toBe(false);
  const m=WorkbenchOrchestrator.autoMarkIfEnabled(a);
  expect(m.peaks.length).toBeGreaterThan(4);
  // the existing source rules are unchanged
  expect(m.imageCalibration?.source).toBe('AUTO_AXIS_OCR');
  expect(SpectrumParser.isUserCalibratedSource(m.imageCalibration?.source)).toBe(false);
 });
 it('with the switch off nothing is made',()=>{
  const m=WorkbenchOrchestrator.autoMarkIfEnabled({...autoCal(),autoPeaksEnabled:false});
  expect(m.peaks.length).toBe(0);
 });
 it('an uncalibrated picture gets no marks',()=>{
  expect(WorkbenchOrchestrator.autoMarkIfEnabled(syntheticSegmentedIRImage([])).peaks.length).toBe(0);
 });
});

describe('switch',()=>{
 it('off: auto marks the user did not touch go, manual and edited marks stay; on again brings the search back',()=>{
  const s0=WorkbenchOrchestrator.autoMarkPeaks(autoCal());
  const keepId=s0.peaks.find(p=>Math.abs(p.x-1510)<8)!.id;
  let s=WorkbenchOrchestrator.updatePeak(s0,keepId,{note:'edited'});
  s=WorkbenchOrchestrator.addManualPeak(s,{x:1715,y:30,isCalibrated:true,signalDirection:'ABSORPTION_VALLEY'});
  const off=SpectrumParser.setAutoPeaksEnabled(s,false);
  expect(off.autoPeaksEnabled).toBe(false);
  expect(off.peaks.some(p=>peakOrigin(p)==='AUTO')).toBe(false);
  expect(off.peaks.some(p=>p.id===keepId)).toBe(true);
  expect(near(off,1715,2)).toBe(true);
  expect(off.peaks.length).toBe(2);
  // while it is off nothing is produced (calibration again, re-search through the orchestrator's guard)
  const again=WorkbenchOrchestrator.autoMarkIfEnabled(WorkbenchOrchestrator.applyPiecewiseCalibration(off,{points:knots([4000,3000,2000,1000,500]),presetId:null}));
  expect(again.peaks.filter(p=>peakOrigin(p)==='AUTO').length).toBe(0);
  const on=WorkbenchOrchestrator.autoMarkIfEnabled(SpectrumParser.setAutoPeaksEnabled(again,true));
  expect(on.peaks.filter(p=>peakOrigin(p)==='AUTO').length).toBeGreaterThan(4);
  expect(on.peaks.some(p=>p.id===keepId)).toBe(true);
 });
 it('numeric IR: off removes the auto peaks and prepareIR adds none; on brings them back',async()=>{
  const s=await load(csv(false));
  expect(autoIds(s).length).toBeGreaterThan(4);
  const off=SpectrumParser.setAutoPeaksEnabled(s,false);
  expect(off.peaks.length).toBe(0);
  expect(prepareIR(off).peaks.length).toBe(0);
  const on=WorkbenchOrchestrator.autoMarkPeaks(SpectrumParser.setAutoPeaksEnabled(off,true));
  expect(on.peaks.length).toBeGreaterThan(4);
  expect(prepareIR(on).peaks.length).toBeGreaterThan(4);
 });
});

describe('item 4: a deleted auto peak never comes back',()=>{
 it('numeric file: prepareIR (analysis), re-search, switch off→on, re-analysis',async()=>{
  const s=await load(csv(false));
  const victim=s.peaks.find(p=>Math.abs(p.x-1240)<6)!;
  expect(victim).toBeTruthy();
  const d=SpectrumParser.deletePeakAnnotation(s,victim.id);
  expect(near(d,victim.x,3)).toBe(false);
  expect(near(prepareIR(d) as ExperimentalSpectrumData,victim.x,3),'prepareIR re-added it').toBe(false);
  expect(near(SpectrumParser.reRunAutoPeakDetection(d),victim.x,3),'re-search brought it back').toBe(false);
  expect(near(WorkbenchOrchestrator.autoMarkPeaks(d),victim.x,3),'重新自動標峰 brought it back').toBe(false);
  const cycled=WorkbenchOrchestrator.autoMarkPeaks(SpectrumParser.setAutoPeaksEnabled(SpectrumParser.setAutoPeaksEnabled(d,false),true));
  expect(near(cycled,victim.x,3),'switch off→on brought it back').toBe(false);
  expect(near(prepareIR(cycled) as ExperimentalSpectrumData,victim.x,3),'analysis after off→on').toBe(false);
  // the other bands are still there: the switch brings back what the upload found, minus the deleted one
  expect(cycled.peaks.map(p=>p.x).sort((a,b)=>a-b)).toEqual(s.peaks.filter(p=>p.id!==victim.id).map(p=>p.x).sort((a,b)=>a-b));
 });
 it('image, user calibration: re-calibration, re-search, switch off→on, analysis',()=>{
  const s=WorkbenchOrchestrator.autoMarkIfEnabled(userCal());
  const victim=s.peaks.find(p=>Math.abs(p.x-1240)<8)!;
  expect(victim).toBeTruthy();
  const d=SpectrumParser.deletePeakAnnotation(s,victim.id);
  expect(near(d,victim.x,3)).toBe(false);
  const recal=WorkbenchOrchestrator.autoMarkIfEnabled(WorkbenchOrchestrator.applyTwoPointCalibration(d,{pointA:{...refPoint(3500),pixelY:0,realX:3500,realY:0},pointB:{...refPoint(830),pixelY:0,realX:830,realY:0}}));
  expect(recal.peaks.some(p=>p.id===victim.id),'re-calibration').toBe(false);
  expect(near(WorkbenchOrchestrator.autoMarkPeaks(d),victim.x,3),'re-search').toBe(false);
  const cycled=WorkbenchOrchestrator.autoMarkIfEnabled(SpectrumParser.setAutoPeaksEnabled(SpectrumParser.setAutoPeaksEnabled(d,false),true));
  expect(cycled.peaks.some(p=>p.id===victim.id),'off→on').toBe(false);
  expect(prepareIR(cycled).peaks.some(p=>p.id===victim.id),'analysis').toBe(false);
  expect(cycled.peaks.length).toBeGreaterThan(4);
 });
 it('image, axis reading: the same paths',()=>{
  const s=WorkbenchOrchestrator.autoMarkIfEnabled(autoCal());
  const victim=s.peaks.find(p=>Math.abs(p.x-1510)<8)!;
  const d=SpectrumParser.deletePeakAnnotation(s,victim.id);
  const again=WorkbenchOrchestrator.autoMarkIfEnabled(autoCal(d));   // calibrated again from the same picture
  expect(again.peaks.some(p=>p.id===victim.id)).toBe(false);
  expect(near(WorkbenchOrchestrator.autoMarkPeaks(d),victim.x,3)).toBe(false);
 });
 it('1H image: re-mark, frequency change, switch off→on, re-calibration',async()=>{
  const s=WorkbenchOrchestrator.autoMarkPeaks(nmrSpectrum({mhz:90}));
  expect(s.peaks.length).toBeGreaterThan(3);
  const victim=s.peaks.find(p=>Math.abs(p.x-3.65)<0.1)!;
  expect(victim,'the quartet').toBeTruthy();
  const d=SpectrumParser.deletePeakAnnotation(s,victim.id);
  const gone=(x:ExperimentalSpectrumData)=>!x.peaks.some(p=>Math.abs(p.x-victim.x)<0.05);
  expect(gone(d)).toBe(true);
  expect(gone(WorkbenchOrchestrator.autoMarkPeaks(d)),'re-mark').toBe(true);
  expect(gone(WorkbenchOrchestrator.autoMarkIfEnabled({...d,spectrometerFrequencyMHz:100})),'frequency change').toBe(true);
  expect(gone(WorkbenchOrchestrator.autoMarkIfEnabled(SpectrumParser.setAutoPeaksEnabled(SpectrumParser.setAutoPeaksEnabled(d,false),true))),'off→on').toBe(true);
 });
});

describe('item 5: where a click on the plotted curve lands',()=>{
 it('absorbance file: the click lands on the band top (it used to land on the lowest point)',async()=>{
  const a=await load(csv(true));
  expect(a.yUnit).toMatch(/absorb/i);
  expect(irDirectionOf(a)).toBe('UP');
  expect(snapModeFor(a)).toBe('PEAK_TOP');
  const snapped=SpectrumParser.snapToLocalNumericExtremum(a,2960,0.2,snapModeFor(a));
  expect(Math.abs(snapped.x-2960)).toBeLessThanOrEqual(4);
  expect(snapped.y).toBeGreaterThan(0.3);
  const old=SpectrumParser.snapToLocalNumericExtremum(a,2960,0.2,'ABSORPTION_VALLEY');
  expect(old.y).toBeLessThan(snapped.y);
 });
 it('transmittance file: still the valley; an explicit user direction wins',async()=>{
  const t=await load(csv(false));
  expect(irDirectionOf(t)).toBe('DOWN');
  expect(snapModeFor(t)).toBe('ABSORPTION_VALLEY');
  const up={...t,irManualSettings:{...(t.irManualSettings??{}),direction:'UP'}} as ExperimentalSpectrumData;
  expect(snapModeFor(up)).toBe('PEAK_TOP');
  const nmr={...t,modality:'1H_NMR'} as ExperimentalSpectrumData;
  expect(snapModeFor(nmr)).toBe('PEAK_TOP');
 });
});

describe('data check lines',()=>{
 it('says how many peaks the analysis uses and how many are unconfirmed automatic ones; hidden at 0',()=>{
  const s=WorkbenchOrchestrator.autoMarkPeaks(autoCal());
  const n=s.peaks.length;
  const withLine=buildDataCheck({IR:s});
  const item=withLine.items.find(i=>i.id==='auto-peaks')!;
  expect(item.text).toBe(`分析使用 ${n} 個峰，其中 ${n} 個是自動偵測、未確認`);
  expect(withLine.summary.some(x=>x.id==='auto-peaks')).toBe(false);
  expect(withLine.worst).toBe(buildDataCheck({IR:{...s,peaks:[]}}).worst);
  const one=WorkbenchOrchestrator.updatePeak(s,s.peaks[0].id,{note:'x'});
  expect(buildDataCheck({IR:one}).items.find(i=>i.id==='auto-peaks')!.text).toBe(`分析使用 ${n} 個峰，其中 ${n-1} 個是自動偵測、未確認`);
  expect(buildDataCheck({IR:SpectrumParser.confirmAutoPeaks(s)}).items.some(i=>i.id==='auto-peaks')).toBe(false);
  expect(buildDataCheck({IR:{...s,peaks:[]}}).items.some(i=>i.id==='auto-peaks')).toBe(false);
 });
});
