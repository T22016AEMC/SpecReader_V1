/** v1.4.7: the optional 「分子量」 box next to the formula box. Text in, number (or a reason) out; nothing here analyses anything. */
export const WEIGHT_MIN = 16;
export const WEIGHT_MAX = 2000;

export interface WeightInput {
  /** The weight to send to the analysis; undefined when the box is empty or not a usable number. */
  value: number | undefined;
  /** Shown under the box when the text cannot be used. */
  problem: string | null;
}

/** Accepts 「390」, 「390.44」, full-width digits, and a trailing g/mol or Da. */
export function parseMolecularWeight(text: string): WeightInput {
  const plain = text.normalize('NFKC').trim().replace(/\s*(g\s*\/\s*mol|da)\.?$/i, '');
  if (!plain) return {value: undefined, problem: null};
  if (!/^\d+(\.\d+)?$/.test(plain)) return {value: undefined, problem: '分子量請只填一個數字，例如 228 或 228.29；目前的內容不會用於分析'};
  const value = Number(plain);
  if (value < WEIGHT_MIN || value > WEIGHT_MAX) return {value: undefined, problem: `分子量請填 ${WEIGHT_MIN}–${WEIGHT_MAX} 之間的數字；目前的內容不會用於分析`};
  return {value, problem: null};
}

/** The one-line state of the box for the evidence summary. */
export function weightStateText(text: string, hasFormula: boolean): string {
  const {value} = parseMolecularWeight(text);
  if (value === undefined) return '未提供';
  return hasFormula ? `${value}（已填分子式，不使用）` : String(value);
}
