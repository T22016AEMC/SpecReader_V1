import {V12_CONFIG} from './v12Config';
import {v148Active} from './v148Gate';

/** v1.4.10: the total switch of the rules of this version; off whenever an older switch is off. */
export const v1410Active = (): boolean => V12_CONFIG.useV1410 && v148Active();
