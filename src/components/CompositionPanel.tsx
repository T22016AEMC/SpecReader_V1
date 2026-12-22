import React, {useState} from 'react';
import type {ModeAResult} from '../engines/analysisSession';
import {carbonylBandStatusOfIr} from '../engines/scientificEngines/carbonylClasses';
import {isSearchedRow} from '../ui/diagnosticSummary';
import {BTN_GHOST} from '../ui/styles';
import {buildCompositionPanel, type PanelBadge, type PanelModel, type ReasonLine} from '../engines/enumeration/compositionPanelModel';

const Badge = ({b}: {b: PanelBadge}) => <span data-testid="composition-badge" data-badge={b.id} className="mr-1 rounded border border-amber-500/60 bg-amber-950/60 px-1.5 py-0.5 text-xs font-bold text-amber-300">{b.text}</span>;
const Reasons = ({title, items}: {title: string; items: ReasonLine[]}) => items.length === 0 ? null : <div><p className="font-semibold text-slate-300">{title}</p><ul className="ml-4 list-disc">{items.map((r, i) => <li key={i}>{r.text}（{r.source}，{r.strength}）</li>)}</ul></div>;

/** Read-only, collapsible composition panel (P1b stage 3/4). Rendering only: all wording comes from compositionPanelModel. */
export function CompositionPanelView({model, stale, unsearchedRowLimit}: {model: PanelModel; stale: boolean; unsearchedRowLimit?: number}) {
  // v1.2.2 display parameter: the hypothesis table lists every searched row plus the first N not-searched rows; 「展開全部」 shows all (nothing is removed from the model).
  const [showAllRows, setShowAllRows] = useState(false);
  const limited = unsearchedRowLimit !== undefined && !showAllRows;
  let unsearchedSeen = 0;
  const visibleRows = limited ? model.rows.filter(r => isSearchedRow(r) || ++unsearchedSeen <= unsearchedRowLimit) : model.rows;
  const hiddenRowCount = model.rows.length - visibleRows.length;
  return <details data-testid="composition-panel" className="rounded border border-slate-700 bg-slate-950 p-3 text-xs">
    <summary data-testid="composition-panel-summary" className="cursor-pointer font-bold text-cyan-300">
      {model.summary}
      {model.badges.length > 0 && <span className="ml-2">{model.badges.map(b => <Badge key={b.id} b={b}/>)}</span>}
      {stale && <span className="ml-2 font-normal text-amber-300">資料已變更，以下為舊結果</span>}
    </summary>
    <div className="mt-2 space-y-2">
      <details open data-testid="composition-hypotheses">
        <summary className="font-semibold text-slate-200">分子式假設（{model.hypothesisCount}）</summary>
        {model.emptyMessage && <p className="mt-1 text-slate-400">{model.emptyMessage}</p>}
        {model.rows.length > 0 && <table className="mt-1 w-full border-collapse text-left">
          <thead><tr className="border-b border-slate-800 text-xs text-slate-400">
            <th className="py-1 pr-2">排序</th><th className="px-2">分子式</th><th className="px-2">DBE</th>
            <th className="px-2" title="對稱單元倍數：總 H ≈ k × 單元 H；沒有 1H 積分時為 —">k</th><th className="px-2">質量依據</th>
            <th className="px-2" title="各假設間的相對比較，不是機率，也沒有以實測準確度校準">相對信心（未校準）</th><th className="px-2">大小</th><th className="px-2">窮舉結果</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-800/60 align-top">{visibleRows.map(r => <tr key={r.rank} data-formula={r.formula}>
            <td className="py-1 pr-2">{r.rank}</td>
            <td className="px-2 font-mono">{r.formula}{r.unsupportedNote && <span className="block text-xs text-slate-400">{r.unsupportedNote}</span>}</td>
            <td className="px-2">{r.dbe}</td><td className="px-2">{r.k}</td>
            <td className="px-2">{r.massBasis}{r.massDetail && <span className="block text-xs text-slate-400">{r.massDetail}</span>}</td>
            <td className="px-2" title={r.confidenceTooltip} data-testid="composition-confidence"><span>#{r.confidenceRank}</span><span aria-hidden className="ml-1 inline-block h-2 w-16 rounded bg-slate-800 align-middle"><span className="block h-2 rounded bg-cyan-500" style={{width: `${Math.round(r.confidenceBar * 100)}%`}}/></span></td>
            <td className="px-2">{r.size}</td>
            <td className="px-2" data-testid="composition-search-cell">
              <span>{r.search.text}</span>{r.search.round && <span data-testid="composition-round" data-round={r.search.round.id} className="ml-1 rounded border border-cyan-500/60 bg-cyan-950/60 px-1.5 py-0.5 text-xs font-bold text-cyan-300">{r.search.round.text}</span>}{r.search.badges.length > 0 && <span className="ml-1">{r.search.badges.map(b => <Badge key={b.id} b={b}/>)}</span>}
              {r.search.note && <span className="block text-xs text-slate-400">{r.search.note}</span>}
              {(r.search.readings.length > 0 || r.search.excluded.length > 0) && <details className="mt-1"><summary className="cursor-pointer text-slate-300">各讀法</summary>
                {r.search.readings.map((x, i) => <p key={i}>{x.text}</p>)}
                {r.search.excluded.map((x, i) => <p key={`x${i}`} data-testid="composition-excluded-local" className="text-slate-400">{x}</p>)}
              </details>}
            </td>
          </tr>)}</tbody>
        </table>}
        {unsearchedRowLimit !== undefined && (hiddenRowCount > 0 || showAllRows) && (
          <button type="button" data-testid="composition-rows-toggle" aria-expanded={showAllRows} onClick={() => setShowAllRows(v => !v)} className={`${BTN_GHOST} mt-1.5`}>
            {showAllRows ? '只顯示已搜尋的列與前幾個未搜尋列' : `展開全部 ${model.rows.length} 筆（目前顯示 ${visibleRows.length} 筆：所有被搜尋的列＋前 ${unsearchedRowLimit} 個未搜尋列）`}
          </button>
        )}
      </details>
      {model.planning && <details open data-testid="composition-planning">
        <summary className="font-semibold text-slate-200">{model.planning.title}</summary>
        <p data-testid="composition-planning-summary">{model.planning.summary}</p>
        <p data-testid="composition-oxygen">{model.planning.oxygenText}</p>
        {model.planning.sulfurText && <p data-testid="composition-sulfur">{model.planning.sulfurText}</p>}
        {model.planning.vinylText && <p data-testid="composition-vinyl-windows">{model.planning.vinylText}</p>}
        {model.planning.notSearched.length > 0 && <ul className="ml-4 list-disc" data-testid="composition-not-searched">{model.planning.notSearched.map(x => <li key={x.reason} data-reason={x.reason}>未搜尋（{x.label}）：{x.count} 個</li>)}</ul>}
      </details>}
      {model.carbonylBand && <details open data-testid="composition-carbonyl-band">
        <summary className="font-semibold text-slate-200">{model.carbonylBand.title}</summary>
        <p data-testid="composition-carbonyl-band-status" data-enabled={model.carbonylBand.enabled ? 'true' : 'false'}>{model.carbonylBand.text}</p>
        <p className="text-xs text-slate-400">{model.carbonylBand.windowsText}</p>
      </details>}
      {model.inventory && <details open data-testid="composition-inventory">
        <summary className="font-semibold text-slate-200">由 1H 推得的原子清單</summary>
        {model.inventory.formulas.map(f => <details key={f.formula} open={model.inventory!.formulas.length === 1} data-testid="composition-inventory-formula" data-formula={f.formula} className="mt-1">
          <summary className="cursor-pointer font-mono text-cyan-300">{f.formula}{f.badges.length > 0 && <span className="ml-2">{f.badges.map(b => <Badge key={b.id} b={b}/>)}</span>}</summary>
          <p data-testid="composition-inventory-status">{f.statusText}</p>
          {f.reasonText && <p className="text-amber-300" data-testid="composition-inventory-reason">{f.reasonText}</p>}
          {f.combinations.length > 0 && <ul className="ml-4 list-disc" data-testid="composition-inventory-combinations">{f.combinations.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          {f.incompleteReasons.length > 0 && <p className="text-slate-300">未完整原因：{f.incompleteReasons.join('；')}</p>}
          {f.signals.length > 0 && <table className="mt-1 w-full border-collapse text-left" data-testid="composition-inventory-signals">
            <thead><tr className="border-b border-slate-800 text-xs text-slate-400"><th className="py-1 pr-2">δ (ppm)</th><th className="px-2">積分</th><th className="px-2">最簡比</th><th className="px-2">H 數</th><th className="px-2">多重性</th><th className="px-2">位移類別</th><th className="px-2">每原子 H</th><th className="px-2">原子數</th><th className="px-2">等價</th><th className="px-2">單峰規則</th></tr></thead>
            <tbody className="divide-y divide-slate-800/60">{f.signals.map((r, i) => <tr key={i}><td className="py-1 pr-2">{r.shift}</td><td className="px-2">{r.integral}</td><td className="px-2">{r.ratio}</td><td className="px-2">{r.hText}</td><td className="px-2">{r.multiplicity}</td><td className="px-2">{r.classes}</td><td className="px-2">{r.hPerAtom || '—'}</td><td className="px-2">{r.atoms || '—'}</td><td className="px-2">{r.equivalence}</td><td className="px-2">{r.singlet}</td></tr>)}</tbody>
          </table>}
          {f.preview.length > 0 && <details className="mt-1"><summary className="cursor-pointer text-slate-300">替代解讀預覽（最多 6 個）{f.countsText ? `｜${f.countsText}` : ''}</summary>{f.preview.map((x, i) => x.includes('非對映異位') ? <p key={i} data-testid="composition-inventory-preview-dt">{x}</p> : <p key={i} data-testid="composition-inventory-preview">{x}</p>)}</details>}
          {f.voided.length > 0 && <details className="mt-1"><summary className="cursor-pointer text-slate-300">作廢的讀法（{f.voided.length} 種原因）</summary>{f.voided.map((x, i) => <p key={i}>{x.text}</p>)}</details>}
          {f.aromaticLimited.length > 0 && <ul className="ml-4 list-disc text-amber-300">{f.aromaticLimited.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </details>)}
        <ul className="mt-1 ml-4 list-disc text-xs text-slate-400">{model.inventory.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      </details>}
      {model.constraints && <details data-testid="composition-constraints">
        <summary className="cursor-pointer font-semibold text-slate-200">實際套用的約束</summary>
        {model.constraints.formulas.map(f => <div key={f.formula} className="mt-1" data-testid="composition-constraints-formula" data-formula={f.formula}>
          <p className="font-mono text-cyan-300">{f.formula}</p>
          <p>{f.stateText}</p>
          <p className="font-semibold text-slate-300">必含子結構</p>
          {f.requiredEmptyText ? <p className="text-slate-400">{f.requiredEmptyText}</p> : <ul className="ml-4 list-disc">{f.required.map((x, i) => <li key={i} data-testid="composition-required">{x}</li>)}</ul>}
          {f.structural.length > 0 && <ul className="ml-4 list-disc">{f.structural.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          {f.leaf.length > 0 && <ul className="ml-4 list-disc text-slate-300">{f.leaf.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </div>)}
        <p className="mt-1 font-semibold text-slate-300">{model.constraints.exclusionTitle}</p>
        <ul className="ml-4 list-disc" data-testid="composition-exclusions">{model.constraints.exclusions.map((x, i) => <li key={i}>{x}</li>)}</ul>
        <p className="mt-1" data-testid="composition-scoring">評分（雙向）：{model.constraints.scoringText}</p>
      </details>}
      {model.overview && <div data-testid="composition-overview" className="text-slate-300">
        <p>{model.overview.text}</p>{model.overview.prefilterText && <p>{model.overview.prefilterText}</p>}<p>{model.overview.deferredNote}</p>
      </div>}
      <details><summary className="cursor-pointer font-semibold text-slate-200">支持／矛盾／未知理由</summary>
        {model.rows.map(r => <div key={r.rank} className="mt-1"><p className="font-mono text-cyan-300">{r.formula}</p><Reasons title="支持" items={r.support}/><Reasons title="矛盾" items={r.contradiction}/><Reasons title="未知" items={r.unknown}/></div>)}
      </details>
      <details><summary className="cursor-pointer font-semibold text-slate-200">{model.nitrogen.title}</summary>
        <p>{model.nitrogen.note}</p><ul className="ml-4 list-disc">{model.nitrogen.reasons.map((r, i) => <li key={i}>{r.text}（{r.source}，{r.strength}）</li>)}</ul>
      </details>
      <details><summary className="cursor-pointer font-semibold text-slate-200">元素線索與邊界</summary>
        <ul className="ml-4 list-disc">{model.clues.map((c, i) => <li key={i}>{c}</li>)}</ul>
        {model.excludedElements.length > 0 && <p>已排除的元素：{model.excludedElements.join('；')}</p>}
        <p>邊界：{model.bounds}</p>
      </details>
      <details open data-testid="composition-limitations"><summary className="cursor-pointer font-semibold text-slate-200">限制</summary>
        <ul className="ml-4 list-disc text-slate-300">{model.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>
      </details>
    </div>
  </details>;
}

/** Builds the model from an analysis result; renders nothing when the result has no composition inference. */
export function CompositionPanel({result, stale, unsearchedRowLimit}: {result: ModeAResult; stale: boolean; unsearchedRowLimit?: number}) {
  const model = buildCompositionPanel({
    composition: result.compositionInference,
    runs: result.reasoningTrace?.compositionSearch?.runs ?? [],
    mode: result.reasoningTrace?.compositionSearch?.mode,
    enumeration: result.solvedConstraintSpace?.searchResult?.enumeration,
    localStructures: result.reasoningTrace?.localStructures ?? [],
    rejectedCandidates: result.rejectedCandidates,
    carbonylBand: carbonylBandStatusOfIr(result.inputSpectra?.IR),
  });
  return model ? <CompositionPanelView model={model} stale={stale} unsearchedRowLimit={unsearchedRowLimit}/> : null;
}
