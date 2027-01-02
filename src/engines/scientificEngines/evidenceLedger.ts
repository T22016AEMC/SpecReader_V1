import {v148Active} from '../constraints/v148Gate';
import {v1410Active} from '../constraints/v1410Gate';
import {groupedMatch} from './h1GroupedMatch';
import {irCandidateBands,irBandMatch} from './irBandKnowledge';
import {globalPeakAssignment} from './globalPeakAssignment';
import {IREngine} from '../irEngine';
import type {IntegratedAnalysisBundle} from '../chemicalFeatureEngine';
import type {ExtendedSpectrumModality,ExperimentalSpectrumData,SpectralPeak,NMRSolvent} from '../../types/spectrum';
import {ChemistryEngine,StructureParserAdapter} from '../chemistryEngine';
import {NMRGraphPredictor} from './nmrAtomicEnvironmentModel';
import {graphChemicalFeatures} from './graphChemicalFeatures';
import {graphFragments} from './graphFragmentation';
import {prepareIR,irRangeCovered} from './irSignalProcessing';
import {ionMz,type IonAdduct} from './ionMass';
import {V12_CONFIG} from '../constraints/v12Config';
import {carbonylBandActive,v130CarbonylMissingActive,v130OvertoneActive,v131ParsimonyActive,v140H1Active,v140AlkeneActive,v140MatchingActive,v142NegativeEvidenceActive,v142NegRuleActive,v145DiastereotopicActive} from '../composition/planningGate';
import {multiplicityCompatible,matchWithIntegrals} from './h1Matching';
import {gemDimethylObservedPair,hasGemDimethylOnAlkene,splitGemDimethylEnvs} from './h1AdditiveRules';
import {ch2EnvelopeMembers,dtObservedPairs} from './diastereotopicReading';
import {simplestIntegerRatio} from '../composition/nmrComposition';
import {v1411Active} from '../constraints/v1411Gate';
import {v1500Active} from '../constraints/v1500Gate';
import {c13MatchSettings} from '../constraints/v1510Gate';
import {matchC13} from './c13Matching';
import {carbonylBandEntries,carbonylMissingEntries} from './carbonylClasses';
import {amidePairObserved,splitAmideEnvs} from './h1BetaRules';
import {isCarbonylOvertone} from './irMissingXH';
import {isIrOvertone} from './irOvertone';
import {negativeEvidenceEntries} from './negativeEvidence';

export interface ScientificEvidence {
  id:string;sourceModality:ExtendedSpectrumModality|'FORMULA';observationIds:string[];
  originalObservedData:{position?:number;intensity?:number;relativeIntegral?:number|null;multiplicity?:string|null;jValues?:number[];formula?:string};
  processingMethod:string;processingSettings?:{irBaseline?:ExperimentalSpectrumData['irManualSettings'];intensityScale?:ExperimentalSpectrumData['irIntensityScale']};proposedInterpretation:string[];supportedFeature:string[];alternativeInterpretations:string[];
  uncertainty:{kind:'UNVALIDATED_MODEL'|'MEASUREMENT';note:string};
  dataCoverage:{min:number|null;max:number|null;complete:boolean};dependency:string[];correlationGroup:string;
}
export interface ScoreLedgerEntry {evidenceId:string;observationIds:string[];sourceModality:ScientificEvidence['sourceModality'];compatibility:number|null;weight:number;contribution:number;method:string;limitations:string[];
 /** v1.2: one readable Traditional-Chinese line for the candidate card (shift, H count, reason, discount); never an internal code. */
 display?:string}
export interface CandidateScoreLedger {entries:ScoreLedgerEntry[];modalityScores:Partial<Record<ExtendedSpectrumModality,number|null>>;modalityWeights:Partial<Record<ExtendedSpectrumModality,number>>;totalScore:number;scoreMeaning:'UNCALIBRATED_COMPATIBILITY';formulaHardCompatible:boolean;limitations:string[];
 /** v1.3.1: hydrogens per integral unit of the 1H table under this candidate (1 / the integral scale); present only while the parsimony prior is on, null when fewer than two signals are matched. */
 hydrogensPerUnit?:number|null}
function analyte(p:SpectralPeak):boolean {
  return Number.isFinite(p.x)&&Number.isFinite(p.y)&&!p.isPredictedPeak&&!(p.pixelX!==undefined&&p.isCalibrated!==true)&&![p.role,p.signalRole,p.userClassification,p.classificationTag].some(r=>r&&['NOISE','SOLVENT','IMPURITY','WATER','REFERENCE_TMS','ARTIFACT'].includes(r));
}
export function sourceSpectra(bundle:IntegratedAnalysisBundle):Partial<Record<ExtendedSpectrumModality,ExperimentalSpectrumData>> {
  return bundle.scientificSources??bundle.calibratedSpectra??{};
}
export function uniqueObservations(peaks:SpectralPeak[]):SpectralPeak[] {
  const unique=new Map<number,SpectralPeak>();
  for(const p of peaks){if(!analyte(p))continue;const old=unique.get(p.x);if(!old||p.manualEdited||p.userModified||Math.abs(p.y)>Math.abs(old.y))unique.set(p.x,p);}
  return [...unique.values()];
}
export function buildScientificEvidence(bundle:IntegratedAnalysisBundle):ScientificEvidence[] {
  const evidence:ScientificEvidence[]=[];
  for(const [key,s] of Object.entries(sourceSpectra(bundle))) {
    if(!s||!s.validation.isValid||s.digitizationFailed||s.isSimulated)continue;
    const modality=key as ExtendedSpectrumModality,processed=modality==='IR'?prepareIR(s):s;
    const rawPoints=s.irPixelCurve?s.points:s.rawExperimentalSnapshot?.rawPoints?.length?s.rawExperimentalSnapshot.rawPoints:s.points;
    const xs=rawPoints.map(p=>p.x);
    for(const p of uniqueObservations(processed.peaks)) {
      const root=`${modality}:${s.sourceId??s.fileName}:${p.x}`;
      const interpretations=modality==='IR'?bundle.irFindings.filter(f=>Math.abs(f.observedPeak-p.x)<2).map(f=>f.family):modality==='1H_NMR'?bundle.h1Environments.filter(e=>Math.abs(e.shiftPpm-p.x)<.001).map(e=>e.environmentLabel):modality==='13C_NMR'?bundle.c13Summary.environments.filter(e=>Math.abs(e.shiftPpm-p.x)<.001).map(e=>e.assignment):[];
      evidence.push({id:root,sourceModality:modality,observationIds:[root],originalObservedData:{position:p.x,intensity:p.intensityKnown===false?undefined:rawPoints.find(raw=>raw.x===p.x)?.y??p.y,relativeIntegral:p.integration??p.integral??null,multiplicity:p.multiplicity??null,jValues:p.jValues??[]},processingMethod:modality==='IR'?'原始訊號－基線；依吸收方向取符號／相對峰形；原始資料保留':p.detectionSource==='MANUAL'?'人工標峰／座標校正':'數值峰或已校正圖像峰',processingSettings:modality==='IR'?{irBaseline:s.irManualSettings,intensityScale:processed.irIntensityScale}:undefined,proposedInterpretation:interpretations,supportedFeature:interpretations,alternativeInterpretations:['可能重疊、雜質或其他化學環境；未由單峰確認完整結構'],uncertainty:{kind:'UNVALIDATED_MODEL',note:'經驗判讀與模型相容度尚未以實測校準為機率'},dataCoverage:{min:xs.length?Math.min(...xs):null,max:xs.length?Math.max(...xs):null,complete:modality==='IR'&&irRangeCovered(s,Math.min(...xs),Math.max(...xs))},dependency:[],correlationGroup:root});
    }
  }
  if(bundle.userSuppliedFormula)evidence.push({id:'user-formula',sourceModality:'FORMULA',observationIds:['user-formula'],originalObservedData:{formula:bundle.userSuppliedFormula},processingMethod:'元素組成解析',proposedInterpretation:['使用者提供分子式'],supportedFeature:['ELEMENTAL_COMPOSITION'],alternativeInterpretations:[],uncertainty:{kind:'MEASUREMENT',note:'由使用者提供，未聲稱質量或光譜已驗證'},dataCoverage:{min:null,max:null,complete:false},dependency:[],correlationGroup:'user-formula'});
  return evidence;
}
function adduct(s?:ExperimentalSpectrumData):IonAdduct {return s?.msParams?.adductType&&s.msParams.adductType!=='Auto'?s.msParams.adductType:s?.msParams?.ionization==='ESI-'?'[M-H]-':s?.msParams?.ionization==='ESI+'?'[M+H]+':'[M]+•';}
const gaussian=(delta:number,sigma:number)=>Math.exp(-.5*(delta/Math.max(sigma,1e-6))**2);
/**
 * v1.2 (W4): the 1H score also looks from the prediction side. Predicted environments no observation was matched to count against the
 * candidate (exchangeable ones, signal overlaps and an unconfirmed 1H coverage are discounted), and the number of environments and the
 * non-exchangeable H total are compared. Engineering defaults in V12_CONFIG.scoring; the score remains an uncalibrated compatibility.
 */
export function bidirectional1H(hObs:ScientificEvidence[],hPred:{shiftPpm:number;integration?:number|null;isExchangeable?:boolean}[],assignment:Map<number,number>,integralScale:number|null,coverageComplete:boolean,unknown?:{count:number;h:number},absorbed?:ReadonlySet<number>):ScoreLedgerEntry[]{
  const SC=V12_CONFIG.scoring,out:ScoreLedgerEntry[]=[];
  const assigned=new Set(assignment.values());
  const hOf=(p:{integration?:number|null})=>p.integration??0;
  const integralOf=(i:number)=>hObs[i].originalObservedData.relativeIntegral;
  const total=hPred.filter(p=>!p.isExchangeable).reduce((s,p)=>s+hOf(p),0)+(unknown?.h??0);   // v1.4.0 stop 14: environments listed as 資料不足 have no shift but their hydrogens and count are known
  let merged=0;
  hPred.forEach((p,j)=>{
    if(assigned.has(j))return;
    if(absorbed?.has(j)){merged++;return;}
    if(!p.isExchangeable&&integralScale){
      for(const [i,j2] of assignment){
        const q=hPred[j2],v=integralOf(i);
        if(q.isExchangeable||v==null||!(v>0)||Math.abs(q.shiftPpm-p.shiftPpm)>SC.overlapShiftPpm)continue;
        const sum=hOf(q)+hOf(p);
        if(sum>0&&Math.abs(v/integralScale-sum)<=SC.overlapIntegralTolerance*sum){merged++;return;}
      }
    }
    const factor=(p.isExchangeable?SC.exchangeableUnmatchedFactor:1)*(coverageComplete?1:SC.incompleteCoverageUnmatchedFactor);
    const id=`1H:unmatched-predicted:${p.shiftPpm.toFixed(2)}`;
    const display=`預測有 ${Number(p.shiftPpm.toFixed(2))} ppm 的 1H 環境（${Number(hOf(p).toFixed(1))}H），實測沒有對應訊號${p.isExchangeable?'（可交換 H，扣分已減輕）':''}${coverageComplete?'':'（1H 涵蓋未確認完整，扣分減半）'}`;
    out.push({evidenceId:id,observationIds:[id],sourceModality:'1H_NMR',compatibility:0,weight:SC.unmatchedPredictedWeight*factor,contribution:0,method:display,display,limitations:['雙向評分：預測多出的環境不一定是錯，可能未標記或重疊；未校準權重']});
  });
  const nPred=hPred.filter(p=>!p.isExchangeable).length+(unknown?.count??0);
  const nObs=hObs.filter((_,i)=>{const j=assignment.get(i);return j===undefined||!hPred[j].isExchangeable;}).length;
  const delta=Math.max(0,nPred-nObs-merged);
  const countId='1H:environment-count';
  const countDisplay=`預測 ${nPred} 種氫環境，實測 ${nObs} 組訊號（不含可交換 H）${merged?`（${merged} 種預測環境與其他環境位移重疊、積分吻合，已視為同一組訊號）`:''}`;
  out.push({evidenceId:countId,observationIds:[countId],sourceModality:'1H_NMR',compatibility:Math.exp(-((delta/SC.envCountSigma)**2)),weight:SC.envCountWeight,contribution:0,method:countDisplay,display:countDisplay,limitations:['經驗環境分組；對稱類別以預測器的拓樸分組為準']});
  if(integralScale!==null&&total>0){
    const obsH=hObs.reduce((s,_,i)=>{const j=assignment.get(i),v=integralOf(i);return s+((j!==undefined&&hPred[j].isExchangeable)||v==null||!(v>0)?0:v/integralScale);},0);
    const sigma=Math.max(SC.integralTotalSigmaMin,SC.integralTotalSigmaFraction*total);
    const id='1H:integral-total';
    const totalDisplay=`預測 H 總數 ${Number(total.toFixed(1))}，實測（依積分比例換算）${Number(obsH.toFixed(1))}（不含可交換 H）`;
    out.push({evidenceId:id,observationIds:[id],sourceModality:'1H_NMR',compatibility:gaussian(obsH-total,sigma),weight:SC.integralTotalWeight,contribution:0,method:totalDisplay,display:totalDisplay,limitations:['積分比例尺由已配對訊號的中位數估計']});
  }
  for(const e of out)e.contribution=e.weight*(e.compatibility??0);
  return out;
}
/**
 * v1.4.0 stop 6 (useV140H1 and v140.alkene): a candidate with a =C(CH3)2 group is scored under two readings of its 1H prediction - the two methyls as one 6H environment (the graph's topological equivalence, always scored) and as
 * two 3H environments (E / Z methyls, V12_CONFIG.gemDimethylReading) - and the reading with the higher 1H score is kept. The second reading is only computed when the observed table has two equal-integral singlet-type signals
 * in the allylic-methyl window. No score term is added: both readings go through the same scoring below. Flag off: exactly the original single reading.
 */
export function scoreScientificEvidence(smiles:string,bundle:IntegratedAnalysisBundle):CandidateScoreLedger {
  let best=scoreCore(smiles,bundle,false,null)!;
  const h1=(l:CandidateScoreLedger)=>l.modalityScores['1H_NMR']??-Infinity;
  const evidence=bundle.scientificEvidence??buildScientificEvidence(bundle);
  if(v140AlkeneActive()&&V12_CONFIG.gemDimethylReading.enabled){
    const graph=StructureParserAdapter.parseSmilesGraph(smiles.trim()).graph;
    if(graph&&hasGemDimethylOnAlkene(graph)&&gemDimethylObservedPair(evidence.filter(e=>e.sourceModality==='1H_NMR').map(e=>e.originalObservedData))){
      const alt=scoreCore(smiles,bundle,true,null);
      if(alt&&h1(alt)>h1(best))best=alt;
    }
  }
  if(v1410Active()&&/N/.test(smiles)&&amidePairObserved(evidence.filter(e=>e.sourceModality==='1H_NMR').map(e=>e.originalObservedData))){
    const alt=scoreCore(smiles,bundle,'AMIDE',null);
    if(alt&&h1(alt)>h1(best))best=alt;
  }
  // v1.4.5 (v145.diastereotopic, scoring B): when the observed table has two signals that can be the two hydrogens of diastereotopic CH2 carbons (O1-O4), the candidate is scored once more with each such pair merged into ONE signal that may only be
  // assigned to an environment marked isDiastereotopicCh2; the higher 1H score of the two readings is kept. No weight, no bonus: both readings go through the same scoring below.
  if(v145DiastereotopicActive()){
    const hEv=evidence.filter(e=>e.sourceModality==='1H_NMR'),pairs=dtObservedPairs(hEv.map(e=>e.originalObservedData));
    if(pairs.length){
      const alt=scoreCore(smiles,bundle,false,pairs.map(([i,j])=>[hEv[i].id,hEv[j].id]));
      if(alt&&h1(alt)>h1(best))best=alt;
    }
    // v1.4.11: the multiplets of a saturated ring scored together (see V12_CONFIG.ch2Envelope)
    if(v1411Active()){
      const data=hEv.map(e=>e.originalObservedData),env=ch2EnvelopeMembers(data,simplestIntegerRatio(data.map(d=>d.relativeIntegral??0)));
      if(env.length){
        const alt=scoreCore(smiles,bundle,false,[env.map(i=>hEv[i].id)],true);
        if(alt&&h1(alt)>h1(best))best=alt;
      }
    }
  }
  return best;
}
function scoreCore(smiles:string,bundle:IntegratedAnalysisBundle,gemSplit:boolean|'AMIDE',dtPairs:string[][]|null,envelope=false):CandidateScoreLedger|null {
  // v1.4.0: the candidate IS a SMILES. As a bare string, parseStructureInput takes methanol 'CO', THF 'C1CCOC1', cyclopentane, cyclohexanol … (no branch, no '=', only letters and ring digits) for a MOLECULAR FORMULA, drops the SMILES
  // and the 1H / 13C predictors then return no environment at all. The {smiles} form is never read as a formula.
  const structure=ChemistryEngine.parseStructureInput({smiles}),features=graphChemicalFeatures(smiles),sources=sourceSpectra(bundle);
  let evidence=bundle.scientificEvidence??buildScientificEvidence(bundle);const entries:ScoreLedgerEntry[]=[];
  const dtMergedIds=new Map<string,number>();   // merged signal -> number of observed signals it stands for
  if(dtPairs){
    const drop=new Set(dtPairs.flatMap(p=>p.slice(1)));
    evidence=evidence.filter(e=>!drop.has(e.id)).map(e=>{
      const p=dtPairs.find(x=>x[0]===e.id);
      if(!p)return e;
      const all=(bundle.scientificEvidence??buildScientificEvidence(bundle)).filter(x=>p.includes(x.id)),v=(x:ScientificEvidence)=>x.originalObservedData.relativeIntegral??0,sum=all.reduce((t,x)=>t+v(x),0);
      dtMergedIds.set(e.id,p.length);
      return {...e,observationIds:all.flatMap(x=>x.observationIds),originalObservedData:{...e.originalObservedData,position:Number((all.reduce((t,x)=>t+(x.originalObservedData.position??0)*(envelope&&sum>0?v(x)/sum:1/all.length),0)).toFixed(3)),relativeIntegral:sum,multiplicity:'m',jValues:[]}};
    });
  }
  const hPredResult=NMRGraphPredictor.predict1HFromStructureGraph(structure,{solvent:sources['1H_NMR']?.nmrSolvent??'Unknown'});
  let hPred=hPredResult.environments;
  // v1.4.0 stop 14 (v140.calibration2): carbons listed as 資料不足 (F / I polyhalomethane C-H) have no predicted number; they are never a ranking basis (see the 1H entry below)
  const hInsufficient=(hPredResult as {insufficientDataEnvironments?:{integration:number}[]}).insufficientDataEnvironments??[];
  if(gemSplit){const g=StructureParserAdapter.parseSmilesGraph(smiles.trim()).graph,sp=g?(gemSplit==='AMIDE'?splitAmideEnvs:splitGemDimethylEnvs)(hPred,g):null;if(!sp||!sp.split)return null;hPred=sp.envs;}
  // only needed next to a 13C table (v1.5.0: before, it was computed for every candidate and thrown away)
  const cPred=evidence.some(e=>e.sourceModality==='13C_NMR')?NMRGraphPredictor.predict13CFromStructureGraph(structure,{solvent:sources['13C_NMR']?.nmrSolvent??'Unknown'}).environments:[];

  const hObs=evidence.filter(e=>e.sourceModality==='1H_NMR'),cObs=evidence.filter(e=>e.sourceModality==='13C_NMR'),matchOn=v140MatchingActive();
  const hMatrix=hObs.map(ev=>hPred.map(p=>{
    let v=gaussian((ev.originalObservedData.position??0)-p.shiftPpm,(p.uncertaintyPpm??.3)+.2);
    const mult=ev.originalObservedData.multiplicity;
    // v1.4.0 stop 8 (v140.matching): compare by multiplicity family (h1Matching.multiplicityCompatible); flag off: the exact-string rule below
    if(mult&&p.multiplicity&&(matchOn?!multiplicityCompatible(mult,p.multiplicity):mult!==p.multiplicity&&!['m','unresolved','br s'].includes(mult)))v*=.5;
    const observedJ=ev.originalObservedData.jValues??[],predictedJ=p.couplings?.map(c=>c.J)??[];
    if(observedJ.length&&predictedJ.length)v*=.7+.3*observedJ.reduce((sum,j)=>sum+Math.max(...predictedJ.map(k=>gaussian(j-k,3))),0)/observedJ.length;
    return v;
  }));
  if(dtMergedIds.size)hObs.forEach((ev,i)=>{if(dtMergedIds.has(ev.id))hPred.forEach((p,j)=>{if(!p.spinCouplingAnalysis?.isDiastereotopicCh2&&!(envelope&&!p.isExchangeable&&(p.integration??0)>0&&p.integration===(p.atomIndices?.length??0)))hMatrix[i][j]=0;});});   // v1.4.5: a merged signal may only go to a diastereotopic CH2 environment
  const hBase=hMatrix.map(r=>r.slice());
  const cObsTotal=cObs.reduce((sum,e)=>sum+(e.originalObservedData.relativeIntegral??0),0),cPredTotal=cPred.reduce((sum,e)=>sum+(e.equivalentCarbonCount??1),0);
  const cMatrix=cObs.map(ev=>cPred.map(p=>{let v=gaussian((ev.originalObservedData.position??0)-p.shiftPpm,(p.uncertaintyPpm??8)+3);if(sources['13C_NMR']?.quantitativeCarbonExperiment&&cObsTotal>0&&ev.originalObservedData.relativeIntegral!=null)v*=gaussian(ev.originalObservedData.relativeIntegral/cObsTotal-(p.equivalentCarbonCount??1)/cPredTotal,.15);return v;}));
  let hAssignment=matchOn?new Map<number,number>():globalPeakAssignment(hMatrix);
  // Relative integrals constrain ratios only among matched observations. Extra
  // predicted environments may simply be unmarked; they are never the denominator.
  const relativeScale=(assignment:Map<number,number>)=>{
    const ratios=[...assignment].flatMap(([i,j])=>{const value=hObs[i].originalObservedData.relativeIntegral,p=hPred[j];return value!=null&&value>0&&!p.isExchangeable&&(p.integration??0)>0?[value/p.integration!]:[];}).sort((a,b)=>a-b);
    return ratios.length>=2?ratios[Math.floor(ratios.length/2)]:null;
  };
  // v1.4.0 stop 8: pairing and scale together (environments inside one observed signal counted together; a swapped pairing of near-identical predictions found by trying candidate scales)
  let integralScale:number|null;
  if(matchOn){const mi=matchWithIntegrals(hMatrix,hObs.map(e=>e.originalObservedData.relativeIntegral),hPred);integralScale=mi.scale;hAssignment=mi.assignment;mi.matrix.forEach((row,i)=>row.forEach((v,j)=>{hMatrix[i][j]=v;}));}
  else integralScale=relativeScale(hAssignment);
  if(!matchOn&&integralScale!==null){
    for(let i=0;i<hObs.length;i++)for(let j=0;j<hPred.length;j++){
      const value=hObs[i].originalObservedData.relativeIntegral,p=hPred[j];
      if(value!=null&&value>0&&!p.isExchangeable&&(p.integration??0)>0)hMatrix[i][j]*=gaussian(Math.log(value/(integralScale*p.integration!)),.4);
    }
    hAssignment=globalPeakAssignment(hMatrix);
  }
  // v1.4.8: several kinds of H in one signal; used only when it explains the table clearly better than the one-to-one pairing
  let absorbed:ReadonlySet<number>|undefined;
  if(v148Active()&&(!dtMergedIds.size||v1411Active())){
    const isX=(i:number)=>{const j=hAssignment.get(i),o=hObs[i].originalObservedData;return Boolean(j!==undefined&&hPred[j].isExchangeable)||String(o.multiplicity??'').startsWith('br')&&hPred.some(p=>p.isExchangeable);};
    const g=groupedMatch(hBase,hObs.map((e,i)=>({ppm:e.originalObservedData.position??0,integral:e.originalObservedData.relativeIntegral,label:String(e.originalObservedData.multiplicity??''),exchangeable:isX(i)})),hPred);
    if(g){
      const used=new Set(hAssignment.values()),rowsG=[...g.assignment.keys()];
      const now=rowsG.reduce((t,i)=>{const j=hAssignment.get(i);return t+(j===undefined?0:hMatrix[i][j]);},0)-.5*hPred.filter((p,j)=>!p.isExchangeable&&!used.has(j)).length;
      if(g.worth>now+V12_CONFIG.groupedMatch.minGain){absorbed=g.absorbed;integralScale=g.scale;for(const [i,j] of g.assignment){hAssignment.set(i,j);hMatrix[i][j]=g.values[i];}}
    }
  }
  const cAssignment=globalPeakAssignment(cMatrix),solventLines=new Set((sources['13C_NMR']?.peaks??[]).filter(p=>p.optionalObservation).map(p=>p.x));
  // v1.5.0: two-way comparison with the error of each predicted carbon (c13Matching.ts)
  const c13=v1500Active()&&cObs.length&&cPred.length?matchC13(cObs.map(e=>({ppm:e.originalObservedData.position??0,share:sources['13C_NMR']?.quantitativeCarbonExperiment&&cObsTotal>0&&e.originalObservedData.relativeIntegral!=null?e.originalObservedData.relativeIntegral/cObsTotal:null})),cPred):null;
  const irPred=IREngine.predictIRFromStructure(structure).spectrum.peaks;
  const candidateIRBands=irCandidateBands(smiles,true);
  const irProcessed=sources.IR?prepareIR(sources.IR):null;
  const irTop=Math.max(1,...(irProcessed?.peaks??[]).filter(p=>p.intensityKnown!==false).map(p=>p.y));
  const precursor=bundle.msmsAnalysis?.physicsModel.precursorIon;
  const msmsFragments=graphFragments(smiles,adduct(sources['MS/MS']),sources['MS/MS']?.msParams?.chargeState??1);
  const tofNegative=(sources['ToF-SIMS']?.msParams?.tofSims?.polarity??sources['ToF-SIMS']?.msParams?.polarity)==='Negative';
  const tofFragments=graphFragments(smiles,'[M]+•',tofNegative?-1:1,true);
  for(const ev of evidence) {
    const x=ev.originalObservedData.position;let compatibility:number|null=null,weight=0,method='資料不足；無獨立分數';const limitations:string[]=[];
    if(ev.sourceModality==='FORMULA') {
      compatibility=structure.molecularFormula===ev.originalObservedData.formula?1:0;method='分子式硬限制；不再當作光譜加分';
    } else if(x!==undefined && ev.sourceModality==='IR') {
      const observed=irProcessed?.peaks.find(p=>Math.abs(p.x-x)<2);
      // v1.3.0 (E): an overtone / combination band is not evidence for or against any candidate (it used to count as an unexplained observation, weight and all).
      const overtone=Boolean(observed&&irProcessed&&v130OvertoneActive()&&(isIrOvertone(observed,irProcessed.peaks)||v1410Active()&&isCarbonylOvertone(observed,irProcessed.peaks)));
      compatibility=overtone?null:observed&&candidateIRBands.length?Math.max(...candidateIRBands.map(k=>irBandMatch(k,observed,irProcessed!.peaks,(a,b)=>irRangeCovered(sources.IR!,a,b)))):0;
      weight=overtone?0:Math.min(1,(observed?.signalToNoise??10)/10)*(irProcessed?.irDataQuality??.6)*(.5+.5*Math.sqrt(Math.max(0,observed?.relativeArea??1)))*(.7+.3*Math.min(1,(observed?.prominence??100)/100));
      if(v1410Active()&&!overtone&&observed&&irProcessed){const S=V12_CONFIG.irStrength,rel=observed.intensityKnown===false?S.unknown:Math.min(1,Math.max(0,observed.y)/irTop);weight=(irProcessed.irDataQuality??.6)*(S.floor+(1-S.floor)*rel);}
      method=overtone?'苯環泛音／合頻帶（1650–2000 cm⁻¹ 弱帶，旁有芳環帶）：不當官能基證據，不計分':'候選分子圖選出區間／環境知識，與實測峰型／寬度／伴隨峰比較；每原始峰只計一次';limitations.push('經驗振動特徵模型，非量子光譜；相對像素峰高不是吸光度');
    } else if(x!==undefined && ev.sourceModality==='1H_NMR') {
      const row=hObs.indexOf(ev),best=hAssignment.get(row);
      compatibility=best===undefined?0:hMatrix[row][best];weight=(best!==undefined&&hPred[best].isExchangeable?.3:.8)*(v1411Active()?dtMergedIds.get(ev.id)??1:1);   // v1.4.11: a merged signal counts as many observations as it replaces; before, merging halved the cost of an unexplained pair
      method='全域一對一位移／多重性／J／已配對局部積分比例（未標記預測訊號不扣分）';limitations.push('經驗一階模型；重疊及二階效應未完整求解');
      // an unmatched observed signal inside the window of a carbon the candidate cannot give a number for: no evidence for or against (compatibility null, weight 0 = the ledger's 資料不足 entry)
      if(best===undefined&&hInsufficient.length&&x>=V12_CONFIG.v140Calibration2.insufficientWindowPpm[0]&&x<=V12_CONFIG.v140Calibration2.insufficientWindowPpm[1]){compatibility=null;weight=0;method='資料不足；無獨立分數（候選有同碳多鹵 C-H，含 F 或 I，無預測位移）';limitations.push('F／I 多鹵甲烷只有各 2 個真值，不校準也不輸出預測值；不當排名依據');}
    } else if(x!==undefined && ev.sourceModality==='13C_NMR') {
      const row=cObs.indexOf(ev),best=cAssignment.get(row);
      compatibility=c13?c13.values[row]:best===undefined?0:cMatrix[row][best];weight=.8;
      // v1.5.0: a line at the solvent's own place speaks for a candidate that has a carbon there and against none that has not
      if(c13&&compatibility<c13MatchSettings().solventLineMin&&solventLines.has(x)){compatibility=null;weight=0;method='落在溶劑 ¹³C 位置的峰：候選在此沒有碳，不計分';}method='全域碳環境匹配（含未匹配訊號）';limitations.push('經驗位移與等價碳模型，非高精度量子或訓練模型');
    } else if(x!==undefined && ev.sourceModality==='MS') {
      const s=sources.MS,observed=bundle.msAnalysis?.molecularIonCandidateMz;
      if(s?.msParams?.ionAssignmentConfirmed&&observed!==null&&observed!==undefined&&Math.abs(x-observed)<.001){const theoretical=ionMz(ChemistryEngine.calculateMasses(structure.atomCounts).exactMass,adduct(s),s?.msParams?.chargeState??1);const tolerance=s?.msParams?.isHighResolution?theoretical*(s.msParams.massTolerancePpm??5)/1e6:(s?.msParams?.massToleranceDa??.5);compatibility=gaussian(x-theoretical,tolerance);weight=.9;method='實測分子離子候選與理論離子 m/z／電荷／加合比較';limitations.push('未人工確認分子離子時，其歸屬仍為假設');}
    } else if(x!==undefined && ev.sourceModality==='MS/MS') {
      if(!precursor||precursor.charge===null){method='前驅／電荷未提供，保留實測產品離子，無法可靠換算中性損失';limitations.push('未指定電荷時不將 m/z 差當 Da');entries.push({evidenceId:ev.id,observationIds:ev.observationIds,sourceModality:ev.sourceModality,compatibility:null,weight:0,contribution:0,method,limitations});continue;}if(Math.abs(x-precursor.mz)<.01)continue;
      const params=sources['MS/MS']?.msParams;
      const tol=params?.isHighResolution?Math.max(1e-6,x*(params.massTolerancePpm??5)/1e6):(params?.massToleranceDa??.5);
      compatibility=msmsFragments.length?Math.max(...msmsFragments.map(f=>gaussian(x-f.mz,tol)*f.plausibility)):null;
      const loss=(precursor.mz-x)*Math.abs(precursor.charge);
      const plausibleLoss=(Math.abs(loss-18.010564684)<tol&&(features.alcohol||features.phenol||features.acid))||(Math.abs(loss-43.989829239)<tol&&features.acid)||(Math.abs(loss-17.0265491)<tol&&(features.primaryAmine||features.amide));
      if(plausibleLoss)compatibility=Math.max(compatibility??0,.65);
      weight=compatibility===null?0:.55;method='候選圖單鍵裂解／有限中性損失相容；每個產物離子計一次';limitations.push('未建立 CE 依賴、完整重排或 CFM-ID 模型；產品電荷暫按同價假設');
    } else if(x!==undefined && ev.sourceModality==='ToF-SIMS') {
      compatibility=tofFragments.length?Math.max(...tofFragments.map(f=>gaussian(x-f.mz,.5)*f.plausibility)):null;
      const interpreted=bundle.tofSimsAnalysis?.physicsModel.secondaryIonFeatures.find(f=>Math.abs(f.mz-x)<.001);
      if(interpreted?.ionClass==='organosilicon_secondary_ion')compatibility=(structure.atomCounts.Si??0)>0?.65:0;
      else if(interpreted?.ionClass==='aromatic_hydrocarbon_secondary_ion')compatibility=features.aromatic?.6:0;
      else if(interpreted?.ionClass==='oxygenated_secondary_ion')compatibility=(structure.atomCounts.O??0)>0?.55:0;
      weight=compatibility===null?0:.3;method='表面碎片／極性與候選組成的弱相容性';limitations.push('基質、基底、污染及离子產率未知；不能確認整個表面分子');
    }
    if(V12_CONFIG.useV12Constraints){
      // v1.2 (D3): one image-source factor for every spectrum (default 1.0); the LOW-quality rule is unchanged.
      if(ev.sourceModality!=='FORMULA'){const input=sources[ev.sourceModality];if(input?.digitizedFromImage)weight*=V12_CONFIG.scoring.imageSourceWeightFactor;if(ev.sourceModality!=='IR'&&input?.dataQuality==='LOW')weight*=.5;}
    }else if(ev.sourceModality!=='FORMULA'&&ev.sourceModality!=='IR'){const input=sources[ev.sourceModality];if(input?.digitizedFromImage)weight*=.5;if(input?.dataQuality==='LOW')weight*=.5;}
    entries.push({evidenceId:ev.id,observationIds:ev.observationIds,sourceModality:ev.sourceModality,compatibility,weight,contribution:weight*(compatibility??0),method,limitations});
  }
  if(V12_CONFIG.useV12Constraints&&hObs.length&&hPred.length)entries.push(...bidirectional1H(hObs,hPred,hAssignment,integralScale,sources['1H_NMR']?.observationCoverage==='CONFIRMED_COMPLETE',hInsufficient.length?{count:hInsufficient.length,h:hInsufficient.reduce((s,e)=>s+e.integration,0)}:undefined,absorbed));
  if(sources.IR&&irProcessed){
    // v1.3.0 (G4): the missing-carbonyl item of every carbonyl class; its weight is a share of the sum of this candidate's other IR weights (taken before any deduction item is added).
    const missingCarbonyl=v130CarbonylMissingActive()?carbonylMissingEntries(smiles,sources.IR,irProcessed,entries.filter(e=>e.sourceModality==='IR').reduce((t,e)=>t+e.weight,0)):[];
    // v1.4.2 (ir.negativeEvidence): the sum of this candidate's other IR weights, taken before any deduction item is added (the same moment as the missing-carbonyl item above)
    const negIrWeight=v142NegativeEvidenceActive()?entries.filter(e=>e.sourceModality==='IR').reduce((t,e)=>t+e.weight,0):0;
    for(const [lo,hi] of [[1630,1850],[2100,2300]]){
      if(lo===1630&&missingCarbonyl.length)continue; // the same fact (no carbonyl band) is already one item
      // v1.4.2: with ir.negativeEvidence on, the nitrile / alkyne window is covered by the new nitrile item (same fact, one item). NOTE: this window NEVER fires today (the predicted nitrile band is y = 55, the alkyne band 45, both below the y >= 70 condition), so this skip is a guard for the day someone makes the nitrile band strong.
      // stop 30: tied to the nitrile rule itself (the item that states the same fact); with the total sub-flag this is the stop-25 condition
      if(lo===2100&&v142NegRuleActive('nitrile'))continue;
      const expected=irPred.filter(p=>p.x>=lo&&p.x<=hi&&p.y>=70);
      if(!expected.length||!irRangeCovered(sources.IR,lo,hi)||irProcessed.peaks.some(p=>p.x>=lo&&p.x<=hi))continue;
      const id=`IR:coverage:${lo}-${hi}`;
      const weight=.2*(irProcessed.irDataQuality??.5);
      entries.push({evidenceId:id,observationIds:[id],sourceModality:'IR',compatibility:0,weight,contribution:0,method:'實際掃描範圍內未檢出候選預期強吸收，弱反證（不適用 OH/NH）',limitations:['偵測門檻／重疊可能遮蔽；非硬限制']});
    }
    // v1.2.1 (B4): image IR with a trusted calibration and a trace over the carbonyl windows; the candidate is scored down, never rejected
    if(v130CarbonylMissingActive())entries.push(...missingCarbonyl);
    else if(carbonylBandActive())entries.push(...carbonylBandEntries(smiles,sources.IR,irProcessed));
    // v1.4.2 (ir.negativeEvidence, default off): missing nitrile / C-nitro / terminal alkyne C-H band, behind the data gate; scored down, never rejected
    if(v142NegativeEvidenceActive())entries.push(...negativeEvidenceEntries(smiles,sources.IR,irProcessed,negIrWeight));
  }
  if(c13)for(const m of c13.missing){const p=cPred[m.env];entries.push({evidenceId:`13C:unmatched-predicted:${(p.shiftPpm+m.env/1000).toFixed(3)}`,observationIds:[],sourceModality:'13C_NMR',compatibility:m.value,weight:m.weight,contribution:m.value*m.weight,method:`候選有一種碳（預測 δ ${p.shiftPpm.toFixed(1)}）沒有自己的 ¹³C 訊號；附近有峰時視為重疊`,display:`候選有一種碳（預測 δ ${p.shiftPpm.toFixed(1)}）沒有自己的 ¹³C 訊號${m.value>=.3?'，可能與鄰近的峰重疊':''}`,limitations:['不含氫的碳訊號弱，可能沒有被標出']});}
  const modalityScores:CandidateScoreLedger['modalityScores']={},modalityWeights:CandidateScoreLedger['modalityWeights']={};
  let totalWeight=0,totalContribution=0;
  for(const mod of ['IR','1H_NMR','13C_NMR','MS','MS/MS','ToF-SIMS'] as const){const terms=entries.filter(e=>e.sourceModality===mod&&e.weight>0);const total=terms.reduce((s,e)=>s+e.weight,0);modalityScores[mod]=total?100*terms.reduce((s,e)=>s+e.contribution,0)/total:null;const reliability=mod==='IR'&&terms.length&&irProcessed&&v1410Active()?V12_CONFIG.irStrength.modality*(irProcessed.irDataQuality??.6):terms.length?total/terms.length:0;modalityWeights[mod]=reliability;if(modalityScores[mod]!=null){totalWeight+=reliability;totalContribution+=modalityScores[mod]!*reliability;}}
  return {...(v131ParsimonyActive()?{hydrogensPerUnit:integralScale?1/integralScale:null}:{}),entries,modalityScores,modalityWeights,totalScore:totalWeight?totalContribution/totalWeight:0,scoreMeaning:'UNCALIBRATED_COMPATIBILITY',formulaHardCompatible:!bundle.userSuppliedFormula||bundle.userSuppliedFormula===structure.molecularFormula,limitations:[...(gemSplit==='AMIDE'?['1H：醯胺 N 上兩個相同的基讀成兩組訊號（C–N 旋轉慢；v1.4.10）']:gemSplit?['1H：=C(CH3)2 的兩個甲基讀成兩個 3H 環境（E／Z 甲基不等價；v1.4.0）']:[]),'候選集合非完整異構物搜尋；全域峰配對每側最多 128 個環境；排名不能證明唯一結構','評分是未校準的模型相容度，並非結構正確機率']};
}

