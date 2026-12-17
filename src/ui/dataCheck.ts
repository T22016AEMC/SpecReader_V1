import type {ExperimentalSpectrumData} from '../types/spectrum';
import {isAutoPeak, isUnconfirmedAutoPeak} from '../engines/peakOrigin';
import {calibrationStatus, type CalibrationInput, type CalibrationLevel} from './calibrationStatus';

/**
 * "資料檢查" of the result page (v1.2.2, DESIGN_REPORT B1.2): a fixed one-line summary above the tab row plus a detail list.
 * Reads the spectra only; nothing here changes an analysis. Which spectra to pass (the snapshot the analysis ran on, or the current input) is the caller's choice.
 */
export type DataCheckLevel = CalibrationLevel;
export type DataCheckModalityKey = 'IR' | '1H_NMR' | '13C_NMR' | 'MS' | 'MS/MS' | 'ToF-SIMS';

export type DataCheckSpectrum = CalibrationInput & Partial<Pick<ExperimentalSpectrumData,
  'nmrSolvent' | 'spectrometerFrequencyMHz' | 'irManualSettings' | 'irAnalysisSnapshot' | 'peaks'>>;

/** Notes about the automatic marks (v1.4.4 stop 3). They are only lines of the detail list and of the bar: they are not one-line chips and never change the worst level. */
export type AutoNoteId = 'auto-peaks' | 'nmr-auto-estimate' | 'nmr-frequency-needed' | 'auto-peaks-excess';
export const AUTO_NOTE_IDS: readonly AutoNoteId[] = ['auto-peaks', 'nmr-auto-estimate', 'nmr-frequency-needed', 'auto-peaks-excess'];
/** More automatic marks than this on one ¹H picture is shown as an amber hint (v1.4.4 stop 4): probably noise. Only a hint: nothing is removed, blocked or re-thresholded. */
export const AUTO_PEAK_EXCESS_LIMIT = 20;
const isAutoNote = (id: string): boolean => (AUTO_NOTE_IDS as readonly string[]).includes(id);

export interface DataCheckItem {
  id: 'h1-calibration' | 'c13-calibration' | 'ir-calibration' | 'pixel-marks' | 'solvent' | 'frequency' | AutoNoteId;
  /** Short name for the one-line summary: ¹H, ¹³C, IR, 溶劑, 頻率, 標記. */
  label: string;
  level: DataCheckLevel;
  /** One sentence for the detail list. */
  text: string;
  /** Second sentence: consequence, limitation. */
  detail: string;
}

export interface DataCheckResult {
  items: DataCheckItem[];
  /** The worst level over all items: warn > info > ok. */
  worst: DataCheckLevel;
  warnCount: number;
  /** One-line summary items: label plus mark (✓ ℹ ⚠). */
  summary: {id: DataCheckItem['id']; label: string; level: DataCheckLevel; mark: '✓' | 'ℹ' | '⚠'}[];
  /** 「未提供：¹³C、MS、…（不當成反證）」 or null when everything is provided. */
  unprovidedText: string | null;
  unprovided: DataCheckModalityKey[];
  /** IR setting version the analysis used (shown next to the IR item and carried by `ir-analysis-version`), or null. */
  irSettingsVersion: number | null;
  /** True when the caller says the input changed after the analysis; the check then describes the CURRENT input. */
  stale: boolean;
  staleText: string | null;
}

export interface DataCheckOptions {
  /** The input was edited after the last analysis (the caller passes the current input then). */
  stale?: boolean;
}

const MODALITY_ORDER: DataCheckModalityKey[] = ['IR', '1H_NMR', '13C_NMR', 'MS', 'MS/MS', 'ToF-SIMS'];
const MODALITY_LABEL: Record<DataCheckModalityKey, string> = {IR: 'IR', '1H_NMR': '¹H', '13C_NMR': '¹³C', MS: 'MS', 'MS/MS': 'MS/MS', 'ToF-SIMS': 'ToF-SIMS'};
const MARK: Record<DataCheckLevel, '✓' | 'ℹ' | '⚠'> = {ok: '✓', info: 'ℹ', warn: '⚠'};
const RANK: Record<DataCheckLevel, number> = {ok: 0, info: 1, warn: 2};
/** The engine computes with this field when the spectrum declares none (nmrEngine). */
export const DEFAULT_FREQUENCY_MHZ = 400;

/** Undeclared solvent / frequency are shown as blue info (v1.2.2 stop 4): only calibration items and pixel marks drive ⚠ (step bar, tab badge, top warning). */
const solventDeclared = (s: DataCheckSpectrum): boolean => Boolean(s.nmrSolvent) && s.nmrSolvent !== 'Unknown';

function calibrationItem(id: DataCheckItem['id'], modality: '1H_NMR' | '13C_NMR' | 'IR', s: DataCheckSpectrum): DataCheckItem {
  const st = calibrationStatus(s);
  const label = MODALITY_LABEL[modality];
  const consequence: Record<typeof st.kind, string> = {
    USER: '',
    AUTO: '座標由程式依刻度自動校正，尚未確認；請到第 2 頁按「確認校正」，或自行校正。',
    NUMERIC: '若檔案本身的位移軸有偏差，程式看不出來。',
    MANUAL: '若輸入的位移有偏差，程式看不出來。',
    DEFAULT_COORDS: '位移若有偏差，排名可能不可靠；請到第 2 頁校正。',
    UNCALIBRATED: '座標是程式預設，請到第 2 頁校正。',
    FAILED: '請到第 2 頁重新校正。',
  };
  return {id, label, level: st.level, text: `${label} 校正：${st.detail}`, detail: consequence[st.kind]};
}

/** Bundles the checks. `spectra` maps the modality to the spectrum the analysis uses (absent = not provided). */
export function buildDataCheck(spectra: Partial<Record<DataCheckModalityKey, DataCheckSpectrum | null | undefined>>, options: DataCheckOptions = {}): DataCheckResult {
  const items: DataCheckItem[] = [];
  const h1 = spectra['1H_NMR'], c13 = spectra['13C_NMR'], ir = spectra.IR;
  if (h1) items.push(calibrationItem('h1-calibration', '1H_NMR', h1));
  if (c13) items.push(calibrationItem('c13-calibration', '13C_NMR', c13));
  let irSettingsVersion: number | null = null;
  if (ir) {
    const item = calibrationItem('ir-calibration', 'IR', ir);
    const baseline = ir.irManualSettings?.enabled ? ir.irAnalysisSnapshot?.settingsVersion ?? null : null;
    irSettingsVersion = ir.irAnalysisSnapshot?.settingsVersion ?? null;
    if (ir.irManualSettings?.enabled) item.text += `；五點基線已啟用${baseline === null ? '' : `（設定 v${baseline}）`}`;
    items.push(item);
  }
  // Pixel marks that are still pixels (not converted to physical coordinates); they are left out of the automatic comparison.
  const pixelMarks = (['IR', '1H_NMR', '13C_NMR', 'MS', 'MS/MS', 'ToF-SIMS'] as DataCheckModalityKey[]).flatMap(key => {
    const n = (spectra[key]?.peaks ?? []).filter(p => p.isCalibrated === false).length;
    return n > 0 ? [{key, n}] : [];
  });
  if (pixelMarks.length) {
    const total = pixelMarks.reduce((a, b) => a + b.n, 0);
    items.push({
      id: 'pixel-marks', label: '標記', level: 'warn',
      text: `${total} 個標記仍是像素（${pixelMarks.map(p => `${MODALITY_LABEL[p.key]} ${p.n}`).join('、')}）`,
      detail: '座標未確定，未納入自動比對；請到第 2 頁完成座標校正。',
    });
  }
  const nmr = ([['1H_NMR', h1], ['13C_NMR', c13]] as const).filter((x): x is readonly ['1H_NMR' | '13C_NMR', DataCheckSpectrum] => Boolean(x[1]));
  if (nmr.length) {
    const missing = nmr.filter(([, s]) => !solventDeclared(s)).map(([k]) => MODALITY_LABEL[k]);
    items.push(missing.length
      ? {id: 'solvent', label: '溶劑', level: 'info', text: `溶劑：${missing.join('、')} 未宣告（Unknown）`, detail: '溶劑殘峰（例如 CDCl₃ 的 7.26 ppm）不會被自動排除。'}
      : {id: 'solvent', label: '溶劑', level: 'ok', text: `溶劑：${nmr.map(([k, s]) => `${MODALITY_LABEL[k]} ${s.nmrSolvent}`).join('、')}（使用者宣告）`, detail: ''});
  }
  if (h1) {
    const f = h1.spectrometerFrequencyMHz;
    items.push(typeof f === 'number' && Number.isFinite(f) && f > 0
      ? {id: 'frequency', label: '頻率', level: 'ok', text: `頻率：${f} MHz（使用者宣告）`, detail: ''}
      : {id: 'frequency', label: '頻率', level: 'info', text: `頻率：未宣告，程式以 ${DEFAULT_FREQUENCY_MHZ} MHz 計算`, detail: '耦合常數（Hz）換成 ppm 時會用這個值；實際儀器不同時多重峰寬度的判讀會有偏差。'});
  }
  // automatic marks: how many peaks the analysis uses and how many of them a program found and nobody has confirmed (solvent, TMS and noise marks do not count)
  const used = (['IR', '1H_NMR', '13C_NMR', 'MS', 'MS/MS', 'ToF-SIMS'] as DataCheckModalityKey[]).flatMap(key =>
    (spectra[key]?.peaks ?? []).filter(p => p.userClassification !== 'SOLVENT' && p.classificationTag !== 'SOLVENT' && !p.isSolventVerified && p.userClassification !== 'NOISE' && p.classificationTag !== 'NOISE'));
  const unconfirmed = used.filter(isUnconfirmedAutoPeak).length;
  if (unconfirmed > 0) {
    items.push({id: 'auto-peaks', label: '自動標峰', level: 'info', text: `分析使用 ${used.length} 個峰，其中 ${unconfirmed} 個是自動偵測、未確認`, detail: '請在第 1 頁檢查，或按「確認全部自動標記」。'});
  }
  if (h1 && (h1.peaks ?? []).some(p => isAutoPeak(p) && !p.autoConfirmed && p.autoEstimate)) {
    items.push({id: 'nmr-auto-estimate', label: '¹H 自動估計', level: 'info', text: '¹H 積分與多重性為自動估計，請檢查', detail: ''});
    if (!(typeof h1.spectrometerFrequencyMHz === 'number' && h1.spectrometerFrequencyMHz > 0)) {
      items.push({id: 'nmr-frequency-needed', label: '¹H 頻率', level: 'info', text: '請填儀器頻率以判斷多重性', detail: '沒有頻率時不合併譜線，也不給多重性與積分。'});
    }
  }
  if (h1) {
    // automatic marks of this one picture (confirmed or not; marks the user classified as solvent or noise are not counted)
    const autoCount = (h1.peaks ?? []).filter(p => isAutoPeak(p) && p.userClassification !== 'SOLVENT' && p.userClassification !== 'NOISE').length;
    if (autoCount > AUTO_PEAK_EXCESS_LIMIT) {
      items.push({id: 'auto-peaks-excess', label: '自動標峰', level: 'warn', text: '自動標峰數量異常，可能是雜訊，請檢查或關閉自動標峰', detail: `¹H 目前有 ${autoCount} 個自動標記（超過 ${AUTO_PEAK_EXCESS_LIMIT} 個）；只是提示，沒有刪除任何標記。`});
    }
  }
  const unprovided = MODALITY_ORDER.filter(k => !spectra[k]);
  const core = items.filter(i => !isAutoNote(i.id));
  const worst = core.reduce<DataCheckLevel>((w, i) => (RANK[i.level] > RANK[w] ? i.level : w), 'ok');
  return {
    items, worst, warnCount: items.filter(i => i.level === 'warn').length,
    summary: core.map(i => ({id: i.id, label: i.label, level: i.level, mark: MARK[i.level]})),
    unprovided, unprovidedText: unprovided.length ? `未提供：${unprovided.map(k => MODALITY_LABEL[k]).join('、')}（不當成反證）` : null,
    irSettingsVersion,
    stale: Boolean(options.stale), staleText: options.stale ? '資料已變更：以下檢查針對目前的輸入，結果頁內容仍是上一次分析' : null,
  };
}
