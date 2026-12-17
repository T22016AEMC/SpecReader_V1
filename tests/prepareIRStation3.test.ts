import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {describe,expect,it} from 'vitest';
import {SpectrumParser} from '../src/engines/spectrumParser';
import {WorkbenchOrchestrator} from '../src/engines/workbenchOrchestrator';
import {prepareIR} from '../src/engines/scientificEngines/irSignalProcessing';
import type {ExperimentalSpectrumData} from '../src/types/spectrum';
import {BANDS,refPoint,syntheticSegmentedIRImage,transmittance} from './irAxisFixture';

/**
 * v1.4.4 stop 3, item 4: prepareIR now leaves out the auto peaks the user deleted. With NO deletion (and the per-image switch left alone) the analysis input must be bit-for-bit what it was before.
 * The golden (tests/goldens/prepareIR.pre-station3.json) was recorded with the code of station 2 (5221171) before the change. Wall-clock stamps (`capturedAt`, `calibratedAt`, and the millisecond count and random suffix inside a manual peak's id) are dropped before hashing.
 */
const csv=(abs:boolean)=>[abs?'wavenumber,absorbance':'wavenumber,transmittance',...Array.from({length:1700},(_,i)=>{const x=4000-2*i;const t=transmittance(x,BANDS);return `${x},${(abs?(100-t)/100:t).toFixed(4)}`;})].join('\n');
const load=(text:string)=>SpectrumParser.parseUploadedFile(new File([text],'synthetic-ir.csv'),'IR',undefined,{disableAutoPeakDetection:false});
const strip=(v:unknown):unknown=>JSON.parse(JSON.stringify(v,(k,x)=>k==='capturedAt'||k==='calibratedAt'?undefined:typeof x==='string'?x.replace(/\d{12,}(-\d+)?/g,'T'):x));
const digest=(s:ExperimentalSpectrumData)=>{const out=strip(prepareIR(s)) as ExperimentalSpectrumData;return {peaks:out.peaks.map(p=>[p.id,p.x,p.y]),sha:createHash('sha256').update(JSON.stringify(out)).digest('hex')};};
const knots=[4000,3000,2000,1000,500].map(cm=>({pixelX:refPoint(cm).pixelX,realX:refPoint(cm).physicalX}));
async function cases():Promise<Record<string,ReturnType<typeof digest>>> {
 const t=await load(csv(false)),a=await load(csv(true));
 const withManual=WorkbenchOrchestrator.addManualPeak(t,{x:1715,y:30,isCalibrated:true,signalDirection:'ABSORPTION_VALLEY'});
 const userCal=WorkbenchOrchestrator.applyPiecewiseCalibration(syntheticSegmentedIRImage(),{points:knots,presetId:null});
 const requested=SpectrumParser.reRunAutoPeakDetection(userCal);
 return {numericTransmittance:digest(t),numericAbsorbance:digest(a),numericWithManual:digest(withManual),imageUserCalibrated:digest(userCal),imageAutoRequested:digest(requested)};
}
describe('prepareIR without deletions is unchanged (station 3 item 4)',()=>{
 it('equals the golden recorded before the change',async()=>{
  const out=await cases();
  const file=path.resolve(__dirname,'goldens','prepareIR.pre-station3.json');
  if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(out,null,1));
  expect(out).toEqual(JSON.parse(fs.readFileSync(file,'utf8')));
  expect(out.numericTransmittance.peaks.length).toBeGreaterThan(4);
  expect(out.imageAutoRequested.peaks.length).toBeGreaterThan(0);
 });
});
