import {V12_CONFIG} from './v12Config';
import {v147Active} from './v147Gate';

/** v1.4.8: the total switch of the rules of this version; off whenever an older switch is off. */
export const v148Active = (): boolean => V12_CONFIG.useV148 && v147Active();
