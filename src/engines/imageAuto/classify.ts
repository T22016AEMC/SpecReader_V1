import type {AutoModality, TickReading} from './types';

/**
 * Which kind of spectrum is this picture? File name first (whole tokens only), then the axis text the OCR read. Two answers that disagree, or no answer, give UNCERTAIN: never a guess.
 */
export type ClassifiedModality = AutoModality | 'UNCERTAIN';

export interface ModalityClassification {
  modality: ClassifiedModality;
  /** What the file name alone says (null: nothing recognisable). 'CONFLICT' = it names more than one modality. */
  byFileName: AutoModality | null | 'CONFLICT';
  byContent: AutoModality | null | 'CONFLICT';
  /** One sentence for the interface (Traditional Chinese). */
  reason: string;
}

/** What the OCR read from the axis area: all non-tick words joined, and the tick numbers with their positions. */
export interface AxisOcrSummary {
  text: string;
  ticks: Pick<TickReading, 'value' | 'pixelX'>[];
}

const TOKEN_TABLE: Record<string, AutoModality> = {
  IR: 'IR', FTIR: 'IR', ATR: 'IR',
  '1H': '1H_NMR', HNMR: '1H_NMR', '1HNMR': '1H_NMR', PROTON: '1H_NMR',
  '13C': '13C_NMR', CNMR: '13C_NMR', '13CNMR': '13C_NMR', CARBON: '13C_NMR',
  MS: 'MS', EIMS: 'MS', ESIMS: 'MS',
};

export const MODALITY_LABEL: Record<AutoModality, string> = {IR: 'IR', '1H_NMR': '¹H NMR', '13C_NMR': '¹³C NMR', MS: 'MS'};

/** File-name tokens: the extension is removed, then the name is cut at every character that is not a letter or digit. */
export function fileNameTokens(fileName: string): string[] {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{1,5}$/, '');
  return base.split(/[^A-Za-z0-9]+/).filter(Boolean);
}

export function modalityFromFileName(fileName: string): AutoModality | null | 'CONFLICT' {
  const found = new Set<AutoModality>();
  for (const t of fileNameTokens(fileName)) {
    const m = TOKEN_TABLE[t.toUpperCase()];
    if (m) found.add(m);
  }
  if (found.size === 0) return null;
  return found.size === 1 ? [...found][0] : 'CONFLICT';
}

/** From the axis: unit words first; "ppm" is split by the largest tick; without any unit word a falling run of multiples of 100 in 400–4000 is IR. */
export function modalityFromAxis(ocr: AxisOcrSummary | null | undefined): AutoModality | null | 'CONFLICT' {
  if (!ocr) return null;
  const text = ocr.text.toLowerCase().replace(/[−–—⁻]/g, '-');
  const hasCm = /cm\s*-?\s*[1¹]/.test(text) || /wave\s*number|wavenumber/.test(text);
  const hasMz = /m\s*\/\s*z/.test(text);
  const hasPpm = /ppm/.test(text);
  const units = [hasCm, hasMz, hasPpm].filter(Boolean).length;
  if (units > 1) return 'CONFLICT';
  if (hasCm) return 'IR';
  if (hasMz) return 'MS';
  if (hasPpm) {
    const values = ocr.ticks.map(t => t.value);
    if (values.length === 0) return null;
    const top = Math.max(...values);
    if (top <= 16) return '1H_NMR';
    if (top >= 150 && top <= 240) return '13C_NMR';   // above 240 ppm is no ¹³C axis: not decidable rather than a guess
    return null;
  }
  const t = [...ocr.ticks].sort((a, b) => a.pixelX - b.pixelX);
  if (t.length >= 3 && t.every(x => x.value >= 400 && x.value <= 4000 && x.value % 100 === 0) && t.every((x, i) => i === 0 || x.value < t[i - 1].value)) return 'IR';
  return null;
}

export function classifyModality(fileName: string, ocr: AxisOcrSummary | null | undefined): ModalityClassification {
  const byFileName = modalityFromFileName(fileName);
  const byContent = modalityFromAxis(ocr);
  const base = {byFileName, byContent};
  if (byFileName === 'CONFLICT') return {...base, modality: 'UNCERTAIN', reason: '檔名同時含有多種光譜的字樣，無法判斷。'};
  if (byContent === 'CONFLICT') return {...base, modality: 'UNCERTAIN', reason: '圖上的座標軸文字同時像多種光譜，無法判斷。'};
  if (byFileName && byContent) {
    return byFileName === byContent
      ? {...base, modality: byFileName, reason: `檔名與座標軸都指向 ${MODALITY_LABEL[byFileName]}。`}
      : {...base, modality: 'UNCERTAIN', reason: `檔名像 ${MODALITY_LABEL[byFileName]}，但座標軸像 ${MODALITY_LABEL[byContent]}，兩者矛盾。`};
  }
  if (byFileName) return {...base, modality: byFileName, reason: `依檔名判斷為 ${MODALITY_LABEL[byFileName]}（圖上沒有讀到足以判斷的座標軸文字）。`};
  if (byContent) return {...base, modality: byContent, reason: `依座標軸判斷為 ${MODALITY_LABEL[byContent]}（檔名沒有可辨識的字樣）。`};
  return {...base, modality: 'UNCERTAIN', reason: '檔名與座標軸都判斷不出光譜種類。'};
}
