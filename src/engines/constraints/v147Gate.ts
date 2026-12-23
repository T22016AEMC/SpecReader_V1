import type {RingTemplateDef} from './v12Config';
import {V12_CONFIG} from './v12Config';
import {v146Active} from './v146Gate';
import {V147_RING_TEMPLATES} from './v147RingTemplates';

/** v1.4.7: the total switch of the rules of this version; off whenever an older switch is off (see v146Gate.ts). */
export const v147Active = (): boolean => V12_CONFIG.useV147 && v146Active();
let baseRingsOnly = false;
/** Runs `fn` with the ring templates of v1.4.6 only (synchronous; used by the search plan to fill the ordinary names first, see searchPlanning.ts). */
export function withBaseRings<T>(fn: () => T): T {
  const before = baseRingsOnly;
  baseRingsOnly = true;
  try { return fn(); } finally { baseRingsOnly = before; }
}
/** The ring templates in force. */
export const activeRingTemplates = (): RingTemplateDef[] => (v147Active() && !baseRingsOnly ? [...V12_CONFIG.ringTemplates, ...V147_RING_TEMPLATES] : V12_CONFIG.ringTemplates);
export const ringTemplateById = (id: string): RingTemplateDef | undefined => V12_CONFIG.ringTemplates.find(t => t.id === id) ?? V147_RING_TEMPLATES.find(t => t.id === id);
