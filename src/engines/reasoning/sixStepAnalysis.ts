import {WorkbenchOrchestrator} from '../workbenchOrchestrator';
import {createReasoningPlan} from './hypothesisGenerator';
import {graphSearchHints} from '../scientificEngines/deNovoGraphSearch';
import {inferComposition} from '../composition/inferComposition';
import {generateForCompositions} from '../composition/structureGenerator';
import {ENUMERATION_CONFIG as ENUM} from '../enumeration/enumerationConfig';
import {buildPlausibilityEvidence} from '../scientificEngines/structurePlausibility';
import {V12_CONFIG} from '../constraints/v12Config';
import {irCalibrationTrusted,irRangeCovered} from '../scientificEngines/irSignalProcessing';
import {sourceSpectra} from '../scientificEngines/evidenceLedger';
import {analysePolymer} from '../polymer/polymerAnalysis';
import {acceptRepair,needsRepair,repairText,repairVariants} from './inputRepair';
import type {AnalysisInput,ModeAResult} from '../analysisSession';
import type {AnalysisProgress,ReasoningPlan} from './types';
export function planningSearchHints(plan:ReasoningPlan,base:ReturnType<typeof graphSearchHints>):ReturnType<typeof graphSearchHints>{
 const hints={...base,localStructures:plan.localStructures,observedSignals:plan.localStructures.length?Math.max(base.observedSignals??0,plan.observations.filter(o=>['IR','1H_NMR','13C_NMR'].includes(o.modality)).length):base.observedSignals,aromatic:base.aromatic||plan.localStructures.some(l=>l.kind.startsWith('ARYL')||l.kind==='AROMATIC'),oxygen:base.oxygen||plan.localStructures.some(l=>l.atoms.some(a=>a.element==='O')),nitrogen:base.nitrogen||plan.localStructures.some(l=>l.atoms.some(a=>a.element==='N'))};
 // v1.1.6: without N-specific evidence the search alphabet excludes N (a mass alone no longer opens it).
 return plan.nitrogenEvidence?.mode==='NONE'?{...hints,nitrogen:false,nitrogenForbidden:true}:hints;
}
/** v1.4.7: the analysis, and when it finds nothing sensible for a typed formula or weight, the same analysis with one number of the 1H table changed (see inputRepair.ts). */
export async function executeSixStepAnalysis(input:AnalysisInput,options:{shouldCancel?:()=>boolean;onProgress?:(p:AnalysisProgress)=>void;timeMs?:number;maxStates?:number}={}):Promise<ModeAResult>{
 if(input.extraInput.isPolymer)return analysePolymerInput(input,options);
 const first=await analyseOnce(input,options);
 if(!needsRepair(input,first))return first;
 const started=performance.now(),R=V12_CONFIG.inputRepair;
 let best=first,text='',tried=0;
 for(const v of repairVariants(input)){
  if(options.shouldCancel?.()||performance.now()-started>R.totalTimeMs)break;
  tried++;
  options.onProgress?.({step:4,stage:`照原表找不到合理結構，改試：${v.text}`});
  const r=await analyseOnce({...input,spectra:v.spectra},{...options,onProgress:undefined,timeMs:Math.min(options.timeMs??R.timeMsPerTry,R.timeMsPerTry)});
  if(acceptRepair(first,r)&&(best===first||topScore(r)>topScore(best))){best=r;text=v.text;}
 }
 return best===first?first:{...best,inputSpectra:input.spectra,inputRepair:{text:repairText(text),tried}};
}
/** v1.4.9: the polymer mode. The functional groups are read as always; no molecular formula is inferred and no whole molecule is searched, the repeat units are compared instead. */
async function analysePolymerInput(input:AnalysisInput,options:{shouldCancel?:()=>boolean;onProgress?:(p:AnalysisProgress)=>void}):Promise<ModeAResult>{
 options.onProgress?.({step:1,stage:'讀取使用者觀測與實驗條件'});await new Promise<void>(r=>setTimeout(r,0));
 const extraInput={...input.extraInput,molecularFormula:undefined,userSuppliedFormula:undefined,molecularWeight:undefined};
 const prepared=WorkbenchOrchestrator.prepareModeAEvidence(input.spectra,extraInput),plan=createReasoningPlan(prepared.bundle);
 options.onProgress?.({step:4,stage:'聚合物模式：比對重複單元'});await new Promise<void>(r=>setTimeout(r,0));
 const polymer=await analysePolymer(input.spectra as Parameters<typeof analysePolymer>[0],{shouldCancel:options.shouldCancel,yieldNow:()=>new Promise<void>(r=>setTimeout(r,0))});
 const cancelled=Boolean(options.shouldCancel?.());
 const searchResult={smiles:[],status:'BOUNDED' as const,visited:0,note:'聚合物模式：不搜尋整個分子',termination:cancelled?'CANCELLED' as const:'GRAMMAR_EXHAUSTED' as const,complete:true,partialHypotheses:[],rejectedByComposition:0,derivations:{},formulaSources:{},elapsedMs:0,frontierPeak:0};
 const result=WorkbenchOrchestrator.runModeAPipeline(input.spectra,extraInput,{prepared,plan,searchResult});
 options.onProgress?.({step:6,stage:'整理重複單元候選',candidateCount:polymer.candidates.length});
 return {...result,polymer,inputSpectra:input.spectra};
}
const topScore=(r:ModeAResult)=>r.rankedCandidates[0]?.scoreBreakdown.totalScore??0;
async function analyseOnce(input:AnalysisInput,options:{shouldCancel?:()=>boolean;onProgress?:(p:AnalysisProgress)=>void;timeMs?:number;maxStates?:number}={}):Promise<ModeAResult>{
 const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
 options.onProgress?.({step:1,stage:'讀取使用者觀測與實驗條件'});await tick();
 const prepared=WorkbenchOrchestrator.prepareModeAEvidence(input.spectra,input.extraInput);
 options.onProgress?.({step:2,stage:'建立競爭性化學環境假設'});await tick();
 const plan=createReasoningPlan(prepared.bundle);
 plan.composition=inferComposition({bundle:prepared.bundle,observations:plan.observations,userFormula:plan.userFormula,nitrogen:plan.nitrogenEvidence});
 options.onProgress?.({step:3,stage:'建立原子／鍵／連接點與局部關係',localStructures:plan.localStructures});await tick();
 const baseHints=planningSearchHints(plan,graphSearchHints(prepared.bundle.constraints));
 // P1b: observed (non-solvent) 1H / 13C signal counts for the pre-ranking before scoring; harmless for the legacy search.
 const countSignals=(modality:string)=>{const n=plan.observations.filter(o=>o.modality===modality&&!o.optional).length;return n>0?n:null;};
 const hints={...baseHints,observedH1Signals:countSignals('1H_NMR'),observedC13Signals:countSignals('13C_NMR')};
 options.onProgress?.({step:4,stage:'局部結構引導的增量分子圖搜尋',localStructures:plan.localStructures});
 // Composition inference (P1a) belongs to progress step 3; the generator bridge keeps the original total budget.
 // v1.2: only built when the flag is on (with the flag off nothing below differs from v1.1.8).
 const ir=V12_CONFIG.useV12Constraints?sourceSpectra(prepared.bundle).IR:undefined;
 const constraintEvidence=V12_CONFIG.useV12Constraints?{observations:plan.observations,irCoversAldehydeRegion:Boolean(ir)&&irRangeCovered(ir!,V12_CONFIG.aldehydeIr.rangeCm1[0],V12_CONFIG.aldehydeIr.rangeCm1[1]),nitrogenAllowed:plan.nitrogenEvidence?.mode==='EVIDENCE'||plan.nitrogenEvidence?.mode==='USER_MASS',...(plan.nitrogenEvidence?.mode==='USER_MASS'||prepared.bundle.userMolecularWeight?{userMass:true}:{}),...(plan.nitrogenEvidence?.azine?{azine:true}:{}),...(ir?{irImage:{isImage:Boolean(ir.digitizedFromImage||ir.sourceType==='IMAGE_EXPERIMENTAL'||ir.sourceType==='IMAGE_DIGITIZED'),calibrationTrusted:irCalibrationTrusted(ir,V12_CONFIG.conjugatedCarbonylIr.rangeCm1[0],V12_CONFIG.conjugatedCarbonylIr.rangeCm1[1])}}:{})}:undefined;
 const outcome=await generateForCompositions({userFormula:plan.userFormula,composition:plan.composition??null,hints,constraintEvidence,
  plausibility:buildPlausibilityEvidence({observations:plan.observations,userFormula:plan.userFormula,nitrogenEvidence:plan.nitrogenEvidence?.mode==='EVIDENCE'}),
  sharedPool:options.timeMs!==undefined||options.maxStates!==undefined,
  enumerationBudget:{timeMs:options.timeMs??ENUM.analysis.timeMs,maxStates:options.maxStates??ENUM.analysis.maxStates,maxCandidates:ENUM.analysis.maxCandidatesPerFormula},
  budget:{timeMs:options.timeMs??12000,maxStates:options.maxStates??120000,maxFrontier:4096,maxResults:48,beamWidth:64,shouldCancel:options.shouldCancel,onProgress:p=>options.onProgress?.({step:4,stage:'搜尋中；進度為實際已展開狀態，非完成百分比',...p})}});
 const search=outcome.search;plan.compositionSearch={mode:outcome.mode,note:outcome.note,runs:outcome.runs};
 options.onProgress?.({step:5,stage:search.termination==='CANCELLED'?'搜尋取消，驗證已取得的部分候選':'逐候選檢查化學圖與全部已提供光譜',candidateCount:search.smiles.length,termination:search.termination});await tick();
 const result=WorkbenchOrchestrator.runModeAPipeline(input.spectra,input.extraInput,{prepared,plan,searchResult:search});
 options.onProgress?.({step:6,stage:'組成完整分子圖及可追溯證據',candidateCount:result.rankedCandidates.length,termination:search.termination});
 return {...result,inputSpectra:input.spectra};
}
