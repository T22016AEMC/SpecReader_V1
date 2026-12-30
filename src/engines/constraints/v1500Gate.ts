import {V12_CONFIG} from './v12Config';
import {v1412Active} from './v1412Gate';

/** v1.5.0: the total switch of the 13C rules (shift table, two-way comparison, composition); off whenever an older switch is off. */
export const v1500Active = (): boolean => V12_CONFIG.useV1500 && v1412Active();
