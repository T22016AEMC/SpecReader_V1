/** v1.4.9: numbers of the polymer mode. ENGINEERING JUDGEMENT and usual textbook positions, NOT CALIBRATED on a set of measured polymers (only one measured polymer, PMMA, was available). */
export const POLYMER_CONFIG = {
  /** Smallest backbone ring of the model oligomer. */
  minBackboneAtoms: 10,
  /**
   * Usual shifts of the backbone H of vinyl polymers. The small-molecule increments do not hold inside such a chain (they give 2.97 for the CH of polystyrene; it is found near 1.8).
   * [CH of –CH2–CH(Y)–, CH2 of –CH2–CH(Y)–, CH2 of –CH2–C(CH3)(Y)–, CH3 of –CH2–C(CH3)(Y)–]
   */
  vinylBackbone: {
    ARYL: [1.85, 1.45, 1.55, 0.35], ESTER: [2.3, 1.7, 1.85, 0.95], ACYLOXY: [4.9, 1.8, 2.1, 1.5], ETHER: [3.5, 1.65, 1.8, 1.2], HYDROXY: [3.9, 1.5, 1.7, 1.2], NITRILE: [3.1, 2.05, 2.0, 1.6], AMIDE: [2.2, 1.6, 1.75, 0.95],
    N_RING: [3.75, 1.65, 1.9, 1.5], KETONE: [2.6, 1.7, 1.9, 1.1], CHLORINE: [4.45, 2.15, 2.4, 1.7],
  } as Record<string, [number, number, number, number]>,
  /** The two ortho H of an aryl side group on a vinyl chain lie over the neighbouring rings. */
  arylOrthoShift: -0.55,
  h1: {
    /** Broad signals and tacticity: the shift tolerance (sigma, ppm) and the integral tolerance (sigma of ln). */
    shiftSigma: 0.25, aromaticSigma: 0.3, integralLnSigma: 0.3,
    maxKindsPerSignal: 6, maxSignalsPerKind: 5, kindsSpan: 0.6, signalsSpan: 0.6,
    /** A signal this small (share of the whole integral) may be an end group or an impurity. */
    minorShare: 0.04, skipSignalCost: 1.2,
  },
  /** Residual solvent, water and TMS lines: dropped when small. */
  solventLines: {CDCl3: [7.26, 1.56, 0], 'DMSO-d6': [2.5, 3.33, 0], Unknown: [7.26, 0]} as Record<string, number[]>,
  solventTolerance: 0.06, solventMaxShare: 0.12,
  ir: {strong: 0.5, mismatchPoints: 14},
  weights: {h1: 0.6, ir: 0.4},
  /** Shown result. */
  maxShown: 20, minScore: 35, tiePoints: 4,
  /** Only when there is no 1H table. */
  irOnlyCommonPoints: 3,
} as const;
