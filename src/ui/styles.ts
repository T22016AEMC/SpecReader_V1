/**
 * Shared Tailwind class strings (v1.4.4 station 1). Written with the same dark-style colour classes as the rest of the UI
 * (slate = neutral, cyan = accent), so every theme (paper, light) re-colours them through the colour-token tables.
 * Only strings that were repeated verbatim (or that differed from each other in one spacing class) are used from here; spacing that varies is appended at the call site.
 */
/** Main action: solid accent fill. */
export const BTN_PRIMARY = 'inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-500';
/** Secondary action: neutral raised button with a border. */
export const BTN_SECONDARY = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700';
/** Text-link style button (no fill, no border); add the margin at the call site. */
export const BTN_GHOST = 'text-xs font-semibold text-cyan-300 hover:text-cyan-200';
/** Card surface without padding; add the padding class (p-4, p-5, ...) at the call site. */
export const CARD = 'rounded-xl border border-slate-800 bg-slate-900/80';
/** Small accent chip (no text size: it follows the surrounding text). */
export const CHIP = 'rounded border border-cyan-500/30 bg-cyan-950/40 px-2 py-0.5 text-cyan-300';
/** Compact monospace form field. */
export const INPUT = 'w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs';
