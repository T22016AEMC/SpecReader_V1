import {V12_CONFIG} from './v12Config';
import {v1411Active} from './v1411Gate';

/** v1.4.12: the total switch of the rules of this version; off whenever an older switch is off. */
export const v1412Active = (): boolean => V12_CONFIG.useV1412 && v1411Active();
