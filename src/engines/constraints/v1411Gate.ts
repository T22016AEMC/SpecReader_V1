import {V12_CONFIG} from './v12Config';
import {v1410Active} from './v1410Gate';

/** v1.4.11: the total switch of the rules of this version; off whenever an older switch is off. */
export const v1411Active = (): boolean => V12_CONFIG.useV1411 && v1410Active();
