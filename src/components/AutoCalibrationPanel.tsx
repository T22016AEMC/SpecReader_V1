import React from 'react';
import type {AutoCalEntry} from '../ui/autoCalibration';

/**
 * Page-2 panel for the automatic axis calibration of one picture (v1.4.4 stop 2): status, the ticks it trusted, the give-up reason, and the "確認校正" button
 * (which runs the same knots through the user's own calibration path). Display only; it changes nothing by itself.
 */
export function AutoCalibrationPanel(p: {
  entry: AutoCalEntry | undefined;
  modalityLabel: string;
  statusLabel: string | null;
  canConfirm: boolean;
  onConfirm: () => void;
  onRerun: () => void;
  /** v1.4.4 stop 4: set while the manual forms are folded away (auto calibration succeeded); the button below opens them. */
  manualCollapsed?: boolean;
  onManual?: () => void;
}) {
  const e = p.entry;
  if (!e) return null;
  const r = e.result;
  const unit = r?.ok ? r.unit : e.calModality === 'IR' ? 'cm⁻¹' : 'ppm';
  const fmt = (v: number) => String(Number(v.toFixed(unit === 'ppm' ? 3 : 1)));
  const ticks = r ? r.trusted : [];
  const tone = e.status === 'APPLIED' ? 'border-amber-500/50 bg-amber-950/30 text-amber-100'
    : e.status === 'FAILED' || e.status === 'ERROR' ? 'border-rose-500/40 bg-rose-950/20 text-rose-100'
    : 'border-slate-700 bg-slate-900/70 text-slate-200';
  return (
    <div data-testid="auto-calibration" data-status={e.status} className={`space-y-1.5 rounded-xl border px-3 py-2 text-xs ${tone}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="shrink-0">自動校正（{p.modalityLabel}）</b>
        {e.status === 'RUNNING' && <span data-testid="auto-calibration-running">正在讀取座標軸刻度…第一次使用要載入文字辨識元件，請稍候。</span>}
        {e.status === 'APPLIED' && <span data-testid="auto-calibration-status" className="font-semibold text-amber-300">⚠ {p.statusLabel ?? '自動校正，請確認'}</span>}
        {e.status === 'FAILED' && <span data-testid="auto-calibration-status" className="font-semibold text-rose-300">沒有自動校正</span>}
        {e.status === 'ERROR' && <span data-testid="auto-calibration-status" className="font-semibold text-rose-300">自動校正沒有執行</span>}
        {e.status === 'USER_OWNED' && <span data-testid="auto-calibration-status" className="text-slate-300">已由你校正，程式沒有覆蓋；按右邊的按鈕會改用自動校正取代你的校正。</span>}
        {e.status !== 'RUNNING' && (
          <button type="button" data-testid="auto-calibration-rerun" onClick={p.onRerun} className="ml-auto rounded border border-slate-600 px-2 py-0.5 font-semibold text-slate-200 hover:bg-slate-800">重新自動校正</button>
        )}
        {e.status === 'APPLIED' && p.canConfirm && (
          <button type="button" data-testid="auto-calibration-confirm" onClick={p.onConfirm} className="rounded bg-emerald-600 px-3 py-0.5 font-bold text-white hover:bg-emerald-500">確認校正</button>
        )}
        {e.status === 'APPLIED' && p.manualCollapsed && p.onManual && (
          <button type="button" data-testid="auto-calibration-manual" onClick={p.onManual} className="rounded border border-slate-600 px-2 py-0.5 font-semibold text-slate-200 hover:bg-slate-800">改用手動校正</button>
        )}
      </div>
      {e.status === 'APPLIED' && (
        <p className="text-slate-300">
          這是程式讀圖上的刻度數字後建立的座標，還沒有經過你確認；分析規則仍把它當成「未確認」。對照圖上刻度沒問題就按「確認校正」，變成你自己的校正；框線不對可以拖圖上四個角再重跑。
        </p>
      )}
      {(e.status === 'FAILED' || e.status === 'ERROR') && (
        <p data-testid="auto-calibration-reason" className="text-rose-100">
          {e.message ?? (r && !r.ok ? r.reason : '')}
          {e.prefill && <span className="text-slate-300">　已把讀到的 {e.prefill.points.length} 個刻度填進下方 A–E 輸入框（還沒有套用），請對照圖確認後再按「套用校正」。</span>}
        </p>
      )}
      {r && ticks.length > 0 && e.status !== 'RUNNING' && (
        <details data-testid="auto-calibration-ticks" className="text-slate-300">
          <summary className="cursor-pointer select-none">讀到的刻度（{ticks.length} 個可信）</summary>
          <table className="mt-1 font-mono">
            <thead><tr className="text-slate-400"><th className="pr-3 text-left font-normal">刻度值</th><th className="pr-3 text-left font-normal">像素 X</th><th className="pr-3 text-left font-normal">檢查誤差 ({unit})</th><th className="text-left font-normal">用作基準</th></tr></thead>
            <tbody>
              {ticks.map(t => (
                <tr key={`${t.value}-${t.pixelX}`}><td className="pr-3">{fmt(t.value)}</td><td className="pr-3">{t.pixelX.toFixed(1)}</td><td className="pr-3">{fmt(t.error)}</td><td>{t.isKnot ? '●' : ''}</td></tr>
              ))}
            </tbody>
          </table>
          {r.rejected.length > 0 && <p className="mt-1 text-slate-400">不採用：{r.rejected.map(t => `${fmt(t.value)}（${t.reason}）`).join('、')}</p>}
        </details>
      )}
    </div>
  );
}
