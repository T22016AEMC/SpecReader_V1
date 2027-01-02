import {V12_CONFIG} from './v12Config';
import {v1500Active} from './v1500Gate';

/** v1.5.1: the total switch of the wide-band marking rule (IR) and of the aromatic 13C increments with their comparison settings; off whenever an older switch is off. */
export const v1510Active = (): boolean => V12_CONFIG.useV1510 && v1500Active();
/** The settings of the 13C comparison that are in force. */
export const c13MatchSettings = (): {widthBase: number; widthFactor: number; vague: number; tail: number; shared: number; missing: number; missingQuaternary: number; weight: number; solventLineMin: number} => v1510Active() ? V12_CONFIG.c13Match151 : {...V12_CONFIG.c13Match, tail: 0};
