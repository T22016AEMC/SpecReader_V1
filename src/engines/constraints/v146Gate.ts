import {V12_CONFIG} from './v12Config';

/**
 * v1.4.6: the total switch of the rules of this version. Like the earlier versions it runs only while the switches it builds on are on, so a configuration that reproduces an older version
 * (any of these switches false, e.g. usePreV142Defaults() in the tests) also reproduces it after 1.4.6. Imports the configuration only (no cycle), so every engine layer can use it.
 */
export const v146Active = (): boolean => V12_CONFIG.useV146 && V12_CONFIG.useV143Select && V12_CONFIG.useV123 && V12_CONFIG.useV121Planning && V12_CONFIG.useV12Constraints;
