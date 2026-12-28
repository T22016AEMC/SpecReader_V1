import React, {useId, useState} from 'react';
import {BTN_SECONDARY} from './styles';
import {PEAK_COLOR} from '../engines/peakOrigin';
import {parseMolecularWeight, weightStateText} from './molecularWeightInput';

/**
 * Small layout pieces of the 1.4.4 stop-4 page layout. Presentation only: nothing here reads or changes an analysis.
 * Every piece that folds something away keeps the folded content in the page (`hidden` attribute, or visually hidden), never removes it.
 */

/** A button 「說明」 that opens a panel with the long explanation sentences of a page (they used to sit above the page as lines of text). */
export function ExplainBlock({children, testId = 'page-explain', label = '說明'}: {children: React.ReactNode; testId?: string; label?: string}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="min-w-0">
      <button
        type="button"
        data-testid={`${testId}-toggle`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(v => !v)}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
      >
        {label}
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      <div id={id} data-testid={testId} hidden={!open} className="mt-1.5 max-w-3xl space-y-1 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-300">
        {children}
      </div>
    </div>
  );
}

/** The latest status message of a page, one line, with a button to dismiss it. A new message shows up again by itself. */
export function StatusLine({message, onDismiss, testId = 'status-message'}: {message: string | null; onDismiss: () => void; testId?: string}) {
  if (!message) return null;
  return (
    <div data-testid={testId} className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/30 py-0.5 pl-3 pr-1 text-xs text-cyan-200">
      <span title={message} className="min-w-0 truncate">{message}</span>
      <button type="button" aria-label="關閉這則訊息" title="關閉這則訊息" onClick={onDismiss} className="shrink-0 rounded px-1.5 py-0.5 text-cyan-300 hover:bg-cyan-900/40">×</button>
    </div>
  );
}

export interface EvidenceCenterProps {
  /** 'card' = the full card of page 1 (left column); 'summary' = the one-line summary of pages 2 and 3 with an 「編輯」 button. */
  variant: 'card' | 'summary';
  formula: string;
  onFormula: (v: string) => void;
  /** v1.4.7: text of the optional 「分子量」 box. */
  weight: string;
  onWeight: (v: string) => void;
  /** v1.4.9: the 「這是聚合物」 box. */
  polymer: boolean;
  onPolymer: (v: boolean) => void;
  notes: string;
  onNotes: (v: string) => void;
  hasFormula: boolean;
  modalities: readonly string[];
  onReset: () => void;
  resetActive: boolean;
}

const FORMULA_CLASS = 'w-full min-w-0 rounded-lg border border-cyan-500/40 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none';
const NOTES_CLASS = 'w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none';

/**
 * 「Mode A 輸入證據中心」: molecular formula, molecular weight (v1.4.7), notes, reset. Page 1 shows the whole card; pages 2 and 3 show one line (「分子式：未提供｜備註：無」) and an 「編輯」 button.
 * In the summary variant the three input boxes stay in the page, visually hidden, and open by themselves when one of them gets the keyboard focus
 * (so a keyboard user, a screen reader and an automated test can still reach them without pressing 「編輯」).
 */
export function EvidenceCenter(p: EvidenceCenterProps) {
  const [editing, setEditing] = useState(false);
  const editorId = useId();
  const spectra = p.modalities.length > 0 ? p.modalities.join('、') : '尚無';
  const formulaInput = (
    <div className="flex items-center gap-1.5">
      <span aria-hidden="true" className="w-12 shrink-0 text-xs font-semibold text-slate-300">分子式</span>
      <input
        type="text"
        value={p.formula}
        onChange={e => p.onFormula(e.target.value)}
        aria-label="分子式（選填）"
        placeholder="分子式（選填，按開始分析後使用）"
        title="已知或實驗測定的分子式（一級輸入證據）；按開始分析後才會使用"
        className={FORMULA_CLASS}
      />
      {p.formula && (
        <button type="button" onClick={() => p.onFormula('')} className="shrink-0 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-400 hover:text-slate-200">清除</button>
      )}
    </div>
  );
  const weightProblem = parseMolecularWeight(p.weight).problem;
  const weightProblemId = useId();
  const weightInput = (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span aria-hidden="true" className="w-12 shrink-0 text-xs font-semibold text-slate-300">分子量</span>
        <input
          type="text"
          inputMode="decimal"
          value={p.weight}
          onChange={e => p.onWeight(e.target.value)}
          aria-label="分子量（選填）"
          aria-invalid={weightProblem ? true : undefined}
          aria-describedby={weightProblem ? weightProblemId : undefined}
          placeholder="分子量（選填），例如 228 或 228.29"
          title="不知道分子式、但知道分子量時填這裡：程式只找符合這個分子量的分子式。已填分子式時不使用。"
          className={FORMULA_CLASS}
        />
        {p.weight && (
          <button type="button" aria-label="清除分子量" onClick={() => p.onWeight('')} className="shrink-0 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-400 hover:text-slate-200">清除</button>
        )}
      </div>
      {weightProblem && <p id={weightProblemId} data-testid="weight-problem" className="mt-1 text-xs text-amber-200">{weightProblem}</p>}
    </div>
  );
  const polymerInput = (
    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200" title="勾選後，程式比對聚合物的重複單元，不找整個分子；分子式與分子量不使用。">
      <input type="checkbox" checked={p.polymer} onChange={e => p.onPolymer(e.target.checked)} className="h-3.5 w-3.5 shrink-0 accent-cyan-600" />
      <span className="shrink-0">這是聚合物</span>
      {p.polymer && <span className="font-normal text-slate-400">改找重複單元，不用分子式</span>}
    </label>
  );
  const notesInput = (
    <input
      type="text"
      value={p.notes}
      onChange={e => p.onNotes(e.target.value)}
      aria-label="其他化學證據備註（選填）"
      placeholder="其他化學證據備註（選填）：FeCl3 呈色、D2O 交換、元素分析…"
      title="化學試劑反應或樣品來源備註，會連同光譜與分子式一併納入判讀紀錄"
      className={NOTES_CLASS}
    />
  );
  const weightText = weightStateText(p.weight, p.hasFormula);
  const resetButton = (
    <button
      type="button"
      onClick={p.onReset}
      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
        p.resetActive ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200' : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
      }`}
    >
      重置空白未知物
    </button>
  );

  if (p.variant === 'card') {
    return (
      <section data-testid="evidence-center" className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5">
        <h3
          title="分子式與各類光譜處於同一層級，可單獨輸入分子式、單一光譜或任意組合；不強迫所有模態皆完成才可分析。"
          className="text-xs font-bold text-slate-100"
        >
          Mode A 輸入證據中心
        </h3>
        {formulaInput}
        {weightInput}
        {polymerInput}
        {notesInput}
        <p className="font-mono text-xs text-slate-300">
          <span className="text-cyan-300">{p.hasFormula ? `✓ 分子式 ${p.formula.trim()}` : '○ 分子式未提供'}</span>
          {weightText !== '未提供' && <span className="text-cyan-300"><span className="mx-1.5 text-slate-600">·</span>分子量 {weightText}</span>}
          {p.polymer && <span className="text-cyan-300"><span className="mx-1.5 text-slate-600">·</span>聚合物</span>}
          <span className="mx-1.5 text-slate-600">·</span>
          <span className="text-emerald-300">光譜：{spectra}</span>
        </p>
        <div className="flex justify-end">{resetButton}</div>
      </section>
    );
  }

  const notesText = p.notes.trim();
  return (
    <section data-testid="evidence-summary" className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 truncate font-mono text-xs text-slate-300" title={`分子式：${p.formula.trim() || '未提供'}｜分子量：${weightText}｜備註：${notesText || '無'}｜光譜：${spectra}`}>
          <span className="text-cyan-300">分子式：{p.formula.trim() || '未提供'}</span>
          <span className="mx-1.5 text-slate-600">｜</span>
          <span className="text-cyan-300">分子量：{weightText}</span>
          <span className="mx-1.5 text-slate-600">｜</span>
          {p.polymer && <><span className="text-cyan-300">聚合物</span><span className="mx-1.5 text-slate-600">｜</span></>}
          <span>備註：{notesText || '無'}</span>
          <span className="mx-1.5 text-slate-600">｜</span>
          <span className="text-emerald-300">光譜：{spectra}</span>
        </p>
        <button
          type="button"
          data-testid="evidence-edit"
          aria-expanded={editing}
          aria-controls={editorId}
          onClick={() => setEditing(v => !v)}
          className={BTN_SECONDARY}
        >
          {editing ? '收合' : '編輯'}
        </button>
      </div>
      <div
        id={editorId}
        data-testid="evidence-editor"
        data-open={editing ? 'true' : 'false'}
        className={editing ? 'mt-2 grid gap-2 sm:grid-cols-[minmax(0,16rem)_minmax(0,15rem)_auto_minmax(0,1fr)_auto] sm:items-center' : 'sr-only focus-within:not-sr-only focus-within:mt-2 focus-within:grid focus-within:gap-2 sm:focus-within:grid-cols-[minmax(0,16rem)_minmax(0,15rem)_auto_minmax(0,1fr)_auto] sm:focus-within:items-center'}
      >
        {formulaInput}
        {weightInput}
        {polymerInput}
        {notesInput}
        {resetButton}
      </div>
    </section>
  );
}

/**
 * The dots of the viewer's legend. The colours are the same variables the marks use (PEAK_COLOR, which `peakOriginColor` also reads), so a legend dot can never differ from the mark it explains:
 * automatic = blue, manual = ochre (the 1.4.4 stop-3 colours). `children` are extra legend items (the prediction overlay line).
 */
export const PEAK_LEGEND_ITEMS = [
  {id: 'auto', color: PEAK_COLOR.auto, text: '自動標記（程式找的峰，已校正）'},
  {id: 'user', color: PEAK_COLOR.user, text: '手動標記（你標的，或自動標記經你修改）'},
  {id: 'uncalibrated', color: PEAK_COLOR.uncalibrated, text: '原始像素標記 (尚未校正 Uncalibrated px)'},
  {id: 'selected', color: PEAK_COLOR.selected, text: '目前選取訊號 (可拖曳移動或於面板編輯)'},
  {id: 'solvent', color: PEAK_COLOR.solvent, text: 'SOLVENT 溶劑峰 (不納入未知物推論)'},
  {id: 'noise', color: PEAK_COLOR.noise, text: 'NOISE 雜訊峰'},
] as const;

export function PeakLegendItems({children}: {children?: React.ReactNode}) {
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="viewer-legend-items">
      {PEAK_LEGEND_ITEMS.map(item => (
        <span key={item.id} className="inline-flex items-center gap-1.5">
          <span data-testid={`legend-dot-${item.id}`} className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: item.color}} />
          {item.text}
        </span>
      ))}
      {children}
    </div>
  );
}
