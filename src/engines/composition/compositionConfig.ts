/**
 * Every tunable constant of the composition-inference layer (P1a) lives here.
 * Values are engineering defaults agreed in docs/P1A_COMPOSITION_DESIGN.md ("審核決定").
 * None of them is calibrated against measured accuracy; they will be tuned from user testing.
 */
export const COMPOSITION_CONFIG = {
  // ---------------------------------------------------------------- search bridge
  /** Number of best formula hypotheses sent to the structure generator when no user formula is given (審核決定 8). */
  topFormulasToSearch: 3,
  /** Output cap per searched formula; merged result may hold topFormulasToSearch × this (審核決定 2). */
  maxResultsPerFormula: 48,

  // ---------------------------------------------------------------- MS molecular-ion hypotheses
  /** Maximum candidate molecular-ion peaks taken from the high-m/z end of one MS spectrum (審核決定 8). */
  maxIonCandidatesPerSpectrum: 3,
  /** Minimum relative intensity (% of base peak) for a peak to be considered a molecular-ion candidate. */
  ionMinRelativeIntensity: 1,
  /** m/z window used to locate M+1 / M+2 / M+4 isotope peaks around a candidate (Da, divided by |z|). */
  isotopeSearchWindow: 0.4,
  /** A higher peak is an isotope of a lower one when I(M+1) < this × I(M) (same rule as msEngine). */
  isotopeParentRatioM1: 1.5,
  /** A higher peak is the M+2 isotope of a lower one when I(lower) ≥ this × I(higher) (same rule as msEngine). */
  isotopeParentRatioM2: 0.8,
  /** EI implausible losses (Da): a marked peak at M−3…M−14 or M−21…M−25 rules out M as [M]+• (McLafferty & Tureček). */
  implausibleLossWindows: [[3, 14], [21, 25]] as [number, number][],
  /** Slack (Da) on the implausible-loss window edges, for nominal-mass peak lists. */
  implausibleLossEdgeSlack: 0.3,
  /** A peak inside an implausible-loss window counts only if I ≥ this × I(candidate) (審核決定 8). */
  implausibleLossRatio: 0.1,
  /** Low-resolution mass tolerance when the user gave none (Da). Same default as the existing MS engine. */
  lowResToleranceDa: 0.5,
  /** High-resolution mass tolerance when the user gave none (ppm). Same default as the existing MS engine. */
  hrmsTolerancePpm: 5,
  /** Largest neutral mass this layer enumerates (Da). */
  maxNeutralMass: 1000,

  // ---------------------------------------------------------------- isotopes
  /** M+1 measurement error: max(absolute, relative × observed) percentage points. */
  isotopeErrorAbsolute: 0.5,
  isotopeErrorRelative: 0.1,
  /** A marked (or fully covered) M+2 below this % of M hard-excludes Cl and Br (Cl₁ ≈ 32 %, Br₁ ≈ 97 %). */
  m2HardExclusionPercent: 10,
  /** M+2 at or above this % opens up to `halogenEvidenceCap` Cl/Br atoms. */
  m2HalogenEvidencePercent: 10,
  /** M+2 in [min, max) % is read as S/Si evidence (S₁ ≈ 4.5 %, Si₁ ≈ 3.4 %). */
  m2SulfurSiliconRange: [2.5, 10] as [number, number],
  /** Largest isotope offset computed by isotopeEnvelope for scoring. */
  isotopeMaxOffset: 4,

  // ---------------------------------------------------------------- 13C
  /** Without a mass, carbon count is enumerated from n13 up to factor × n13 + offset (soft upper; symmetry). */
  noMassCarbonFactor: 2,
  noMassCarbonOffset: 2,
  /** Shift regions (ppm) used as soft element clues. */
  c13CarbonylMin: 160,
  c13HeteroSp3Range: [50, 90] as [number, number],
  c13AromaticRange: [110, 160] as [number, number],
  c13NitrileRange: [115, 125] as [number, number],
  /** At least this many 13C signals in the aromatic range support an aromatic ring. */
  c13AromaticMinSignals: 4,
  /** v1.5.0: carbon range of the 1H route when a 13C table is there. aromaticHAbovePpm: a non-exchangeable 1H signal from here on is =C–H with one H per carbon; invisibleMax: most carbons without H added. */
  c13Route: {aromaticHAbovePpm: 6.5, invisibleMax: 14},
  /** 13C–19F one-bond coupling window (Hz) that opens F (審核決定 7). */
  c13FluorineJRange: [240, 260] as [number, number],

  // ---------------------------------------------------------------- 1H
  /** Allowed deviation of integral/unit from an integer when reducing integrals to the simplest ratio (審核決定 8). */
  h1IntegralTolerance: 0.15,
  /** Largest integer a single signal may take while searching for the simplest ratio unit. */
  h1MaxRatioMultiplier: 12,
  /** Largest multiple k listed for total H = k·S + e. */
  h1MaxMultiple: 6,
  /** Up to this many exchangeable H (OH/NH) may be missing from the integrals (e in k·S + e). */
  maxExchangeableMissing: 2,
  /** 1H–19F geminal coupling window (Hz) that opens F (審核決定 7). */
  h1FluorineJRange: [45, 50] as [number, number],
  /** 1H Si–CH3 singlet window (ppm); |δ| below the TMS limit is treated as a possible TMS reference instead. */
  h1SiliconRange: [0, 0.3] as [number, number],
  h1TmsReferenceLimit: 0.02,
  /** A Si–CH3 singlet needs at least this many H in the simplest ratio to count as "large". */
  h1SiliconMinRatioUnits: 3,
  /** 1H aldehyde window (ppm), a soft carbonyl clue. */
  h1AldehydeRange: [9, 10.5] as [number, number],
  /** At least this many 1H signals in the aromatic window support an aromatic ring. */
  h1AromaticRange: [6.5, 8.5] as [number, number],
  h1AromaticMinSignals: 2,

  // ---------------------------------------------------------------- MS element evidence (審核決定 7)
  /** Iodine: an I⁺ ion near m/z 127 or a loss of 127 from the molecular ion. */
  iodineIonMz: 126.904,
  iodineLossDa: 126.904,
  /** Iodine: HRMS neutral mass defect at or below this value (Da) is read as iodine-compatible. */
  iodineMassDefectMax: -0.03,
  /** Fluorine: losses of F (19) or HF (20) from the molecular ion. */
  fluorineLossesDa: [18.998, 20.006],
  /** Silicon: trimethylsilyl ion. */
  siliconIonMz: 73.047,
  /** m/z window for these diagnostic ions and losses (Da). */
  diagnosticWindow: 0.4,

  // ---------------------------------------------------------------- nitrogen gating (v1.1.6)
  // N is used only with N-specific evidence. Ambiguous O/N signals default to O and are only annotated.
  // Ambiguity always resolves to "insufficient", which is handled exactly like "no N evidence" (v1.1.7-hotfix.1).
  /** IR primary-amine N–H stretch doublet: two sharp (non-broad) bands in this window (cm⁻¹)… */
  irAmineDoubletRange: [3300, 3500] as [number, number],
  /** …separated by this many cm⁻¹ (asymmetric/symmetric N–H stretch, typically ~70–100)… */
  irAmineDoubletSeparation: [50, 120] as [number, number],
  /** …each at least this fraction of the strongest IR band when intensities are known. */
  irAmineMinRelativeIntensity: 0.1,
  /** IR C≡N stretch window (cm⁻¹); the band must be a real peak (auto-detected peaks pass irPeakConfig thresholds). */
  irNitrileRange: [2210, 2260] as [number, number],
  /** IR nitro asymmetric and symmetric stretches (cm⁻¹). Both must be strong and of similar intensity. */
  irNitroAsymRange: [1475, 1550] as [number, number],
  irNitroSymRange: [1290, 1360] as [number, number],
  /** "Strong": at least this fraction of the strongest marked IR band. Missing intensities → insufficient. */
  irStrongRelativeIntensity: 0.5,
  /** Nitro band intensity ratio (asym/sym) must lie in this range. */
  irNitroIntensityRatioRange: [0.5, 2] as [number, number],
  /** Alkyl-aromatic look-alike excluded from nitro: aromatic ring stretch near 1500–1520 together with CH3 / gem-dimethyl bending 1360–1385. */
  irAlkylAromaticRingRange: [1500, 1520] as [number, number],
  irAlkylBendRange: [1360, 1385] as [number, number],
  /** IR amide I, amide II and N–H stretch; all three are required, and the N–H band must not be broad (a broad X–H band is O/N-ambiguous). */
  irAmideIRange: [1630, 1690] as [number, number],
  irAmideIIRange: [1515, 1570] as [number, number],
  irAmideNHRange: [3150, 3500] as [number, number],
  /** 13C nitrile carbon window (ppm), counted only together with the IR nitrile band. */
  c13NitrileEvidenceRange: [105, 125] as [number, number],
  /** IR O–H/N–H broad stretch window (cm⁻¹) used for the O-default exchangeable feature. */
  irBroadXHRange: [3200, 3600] as [number, number],

  // ---------------------------------------------------------------- O evidence floor (v1.2.1, A2)
  /** Windows (cm⁻¹) of the observed bands the O floor reads. ENGINEERING DEFAULTS, NOT CALIBRATED. */
  oxygenFloor: {
    carbonylRange: [1650, 1800] as [number, number],
    coRange: [1000, 1300] as [number, number],
    /** Anhydride type: a strong band in each of these two windows (the C=O pair) together with a strong C–O. */
    anhydrideHighRange: [1800, 1870] as [number, number],
    anhydrideLowRange: [1740, 1790] as [number, number],
  },

  /**
   * v1.3.2 stop 6 (v132.windows). Sources: Coates, Interpretation of Infrared Spectra (本機 PDF 論文), Table 11 (aliphatic nitro 1560–1540 / 1380–1350, aromatic nitro 1555–1485 / 1355–1320) and Koshelev,
   * Applied Spectroscopy (aliphatic nitro 1540 strong / 1380 weaker). The numbers 1535, 1360, 1810, 1310 and the trapezoid slope are 工程判斷 (not calibrated).
   *  - nitro symmetric band: window up to 1380. A symmetric band ABOVE nitroAromaticSymMaxCm1 (1360) belongs to the ALIPHATIC regime and only pairs with an asymmetric band at or above nitroAliphaticAsymMinCm1 (1535);
   *    a methyl bend (~1375) with an aromatic-range asymmetric band (a ring band ~1516) is therefore not a nitro pair, and a 1375 band with no asymmetric band at all is nothing.
   *  - strong C–O window up to 1310 (the lower edge stays 1000: a window down to 990 turns the strong =C–H out-of-plane band of a terminal alkene, 995–985 in Coates Table 2, into a "strong C–O"; measured).
   *  - companion windows of the score: trapezoid, slope companionRampCm1.
   * Tried and NOT adopted (a misjudgement on a synthetic control): broad O–H 3190–3610, nitrile upper edge 2280.
   */
  windowsV132: {
    nitroSymRange: [1290, 1380] as [number, number],
    /** asymmetric band: upper edge 1560 (Coates aliphatic 1560–1540; the stop-4 / v1.3.1 window ends at 1550, which cuts an aliphatic nitro at 1555). */
    nitroAsymRange: [1475, 1560] as [number, number],
    nitroAromaticSymMaxCm1: 1360,
    nitroAliphaticAsymMinCm1: 1535,
    coRange: [1000, 1310] as [number, number],
    carbonylRange: [1650, 1810] as [number, number],
    companionRampCm1: 10,
  },

  // ---------------------------------------------------------------- 1H + IR composition without mass or 13C (v1.1.6)
  /** Multiples k for H = k·S (+ missing exchangeable H) and C = k·V + q when only 1H (and IR) is available. */
  h1OnlyMaxMultiple: 3,
  /** q: carbons invisible in 1H (quaternary C, C=O, …) added on top of the carbons carrying the observed H. */
  h1OnlyInvisibleCarbonMax: 4,
  // Carbon estimate per non-exchangeable 1H signal with h = k × (its simplest-ratio H count) (v1.1.7-hotfix.1):
  // at least ceil(h / 3) carbons (equivalent CH3 groups, e.g. a 9H singlet = 3 CH3), at most h (every H on its own carbon).
  /** Carbon range assumed for a visible 1H signal without an integral. */
  h1OnlyUnintegratedSignalCarbons: [1, 3] as [number, number],
  /** Cap on enumerated formulas in the 1H-only route; beyond it formulas are ranked by prior plausibility and cut (reported). */
  h1OnlyMaxCandidateFormulas: 300,

  // ---------------------------------------------------------------- element caps
  /** Default caps for elements allowed without specific evidence. */
  defaultCaps: {S: 2, Cl: 1, Br: 1},
  /** Caps once isotope / spectral evidence supports the element. */
  evidenceCaps: {S: 4, Cl: 4, Br: 4, F: 6, I: 2, Si: 2, P: 2},
  /** Extra heteroatoms above the functional-group minimum when no mass is available. */
  noMassExtra: {N: 2, O: 3, S: 1},

  // ---------------------------------------------------------------- enumeration bounds
  /** Enumeration node cap; hitting it is reported as truncation (審核決定 8). */
  maxNodes: 2_000_000,
  /** Hypotheses kept after scoring; the rest are counted as dropped (審核決定 8). */
  maxHypotheses: 200,

  // ---------------------------------------------------------------- Seven Golden Rules
  // Kind T, Fiehn O. "Seven Golden Rules for heuristic filtering of molecular formulas obtained by accurate mass
  // spectrometry." BMC Bioinformatics 2007;8:105. doi:10.1186/1471-2105-8-105 (PMC1851972). Checked against the PMC text.
  /** Rule 1 (Table 1): element maxima per neutral-mass bracket. Each value is the larger of the DNP and Wiley columns,
   * the more permissive choice so synthetic compounds outside natural-product space are not removed. Si comes from the
   * Wiley column only (the DNP column has no Si value). */
  goldenRule1: [
    {maxMass: 500, caps: {C: 39, H: 72, N: 20, O: 20, P: 9, S: 10, F: 16, Cl: 10, Br: 5, Si: 8}},
    {maxMass: 1000, caps: {C: 78, H: 126, N: 25, O: 27, P: 9, S: 14, F: 34, Cl: 12, Br: 8, Si: 14}},
    {maxMass: 2000, caps: {C: 156, H: 236, N: 32, O: 63, P: 9, S: 14, F: 48, Cl: 12, Br: 10, Si: 15}},
  ],
  /** Rule 4 (Table 2, H/C): hard = extended range 0.1–6 with the lower bound lowered to 0 so perhalogenated compounds
   * such as C6Cl6 survive (planner decision); common range 0.2–3.1 is a soft penalty only. */
  hcHard: [0, 6] as [number, number],
  hcCommon: [0.2, 3.1] as [number, number],
  /** Rule 5 (Table 2): heteroatom/C maxima. Extended range (99.99 % of Wiley, 30–1500 Da) is hard; outside the common
   * range (99.7 %) is a soft penalty only. Note: e.g. CHCl3 (Cl/C = 3) exceeds the extended range and is removed. */
  ratioHard: {N: 4, O: 3, P: 2, S: 3, F: 6, Cl: 2, Br: 2, Si: 1} as Record<string, number>,
  ratioCommon: {N: 1.3, O: 1.2, P: 0.3, S: 0.8, F: 1.5, Cl: 0.8, Br: 0.8, Si: 0.5} as Record<string, number>,
  /** Formulas with at most this many carbons get Table 2 ratio rules (H/C and heteroatom/C) as soft penalties only:
   * the ranges are statistics of ordinary-sized molecules and do not fit C1–C2 compounds such as CHCl3, CH2Cl2, CCl4, CF3Br. */
  smallMoleculeRatioCarbonMax: 2,
  /** Rule 6 (Table 3, compounds < 2000 Da): multi-element probability check. When every listed element exceeds `when`,
   * each must stay below its limit (NOPS > 1; NOP > 3; OPS > 1; PSN > 1; NOS > 6). */
  goldenRule6: [
    {when: {N: 1, O: 1, P: 1, S: 1}, limits: {N: 10, O: 20, P: 4, S: 3}},
    {when: {N: 3, O: 3, P: 3}, limits: {N: 11, O: 22, P: 6}},
    {when: {O: 1, P: 1, S: 1}, limits: {O: 14, P: 3, S: 3}},
    {when: {P: 1, S: 1, N: 1}, limits: {P: 3, S: 3, N: 4}},
    {when: {N: 6, O: 6, S: 6}, limits: {N: 19, O: 14, S: 8}},
  ] as {when: Record<string, number>; limits: Record<string, number>}[],

  // ---------------------------------------------------------------- scoring weights (log-compatibility units; uncalibrated)
  weights: {
    /** Penalty for an ion form the user has not confirmed (審核決定 5). */
    unconfirmedIon: 1.0,
    /** Penalty per position below the highest plausible candidate peak. */
    ionRank: 1.5,
    /** Penalty for a secondary adduct of the stated ionization (e.g. [M+Na]+ under ESI+). */
    secondaryAdduct: 0.7,
    /** Penalty for the opposite polarity when ionization and polarity are unknown. */
    unknownPolarity: 0.3,
    /** Weight of each isotope deviation term (Gaussian, in σ²/2 units). */
    isotope: 1.0,
    /** Weight of the mass error term (Gaussian with σ = tolerance/2). */
    mass: 1.0,
    /** Penalty per carbon above the 13C signal count while ≤ factor × n13 + offset (symmetry or overlap needed). */
    carbonSymmetryStep: 0.25,
    /** Penalty per carbon beyond that range. */
    carbonBeyond: 1.0,
    /** Penalty per H away from the nearest k·S + e. */
    hydrogenDeviation: 1.0,
    /** Penalty per missing exchangeable H (e). */
    exchangeableMissing: 0.3,
    /** Penalty per step of k above 1. */
    hydrogenMultipleStep: 0.15,
    /** Multiplier on hydrogen terms when the 1H peak list is not confirmed complete. */
    partialCoverageHydrogenFactor: 0.5,
    /** Penalty per violated soft functional-group bound. */
    softBoundViolation: 1.5,
    /** Penalty per Golden-Rules common-range violation. */
    goldenCommon: 0.8,
    /** Penalty per S atom without S evidence. */
    sulfurNoEvidence: 1.0,
    /** Penalty per Cl/Br atom without isotope evidence. */
    halogenNoEvidence: 1.5,
    /** Penalty per F/I/P/Si atom even when opened by evidence (審核決定 7). */
    rareElement: 1.0,
    /** Penalty per N atom when nothing suggests nitrogen (mild Occam prior). */
    nitrogenNoEvidence: 0.2,
    /** v1.2.1 (A2): penalty per O above (O evidence floor + planning.oxygenAllowedAboveFloor); a score term only, never an exclusion. UNCALIBRATED. */
    oxygenExcess: 0.5,
    /** Penalty per N atom when MS is present but its molecular ion is even (N possible only in pairs) and there is no N-specific evidence (v1.1.6). */
    nitrogenEvenIonOnly: 1.5,
    /** v1.2.3 (A5): penalty per N beyond what the nitrogen evidence needs (one N per kind of evidence: amine, nitrile, nitro, amide, MS odd mass), like oxygenExcess. UNCALIBRATED. */
    nitrogenExcess: 0.5,
  },
  /**
   * v1.2.3 (A2–A4): look-alike rules of the nitrogen evidence. ENGINEERING JUDGEMENT, NOT VERIFIED, NOT CALIBRATED (no literature page checked).
   */
  nitrogenLookAlike: {
    /** A2: an IR band within this many cm⁻¹ of a broad band in irBroadXHRange is the same band (a broad O–H / N–H envelope), not a narrow N–H of its own. */
    sameBandCm1: 100,
    /** A3: with aromatic evidence an amide I band must lie above this (cm⁻¹); at or below it (1600 / 1580 / 1500 ring pair, 1618 …) the band is read as an aromatic ring band. */
    amideIRingMaxCm1: 1640,
    /** Aromatic evidence: at least this many 1H signals in the range, or at least c13MinSignals 13C signals in the 13C range (ppm). */
    aromaticH1Range: [6.3, 8.5] as [number, number],
    aromaticH1MinSignals: 2,
    aromaticC13Range: [110, 160] as [number, number],
    aromaticC13MinSignals: 4,
    /** A4: a nitro asymmetric candidate in this window that a ring band explains (another band in ringPartnerRange, or aromatic evidence) counts only with 1H support… */
    nitroRingAsymRange: [1500, 1520] as [number, number],
    /** v1.4.7: C=O too low for an isolated ketone / ester / acid, and the 1H windows of what could conjugate with it (formyl H of a formamide, 7.9–8.3, is not a conjugator: only 5.0–7.8 and aldehydes from 9.2). */
    unconjugatedAmideRange: [1630, 1692] as [number, number],
    conjugatorH1Range: [5.0, 7.85] as [number, number],
    aldehydeH1MinPpm: 9.2,
    ringPartnerRange: [1575, 1625] as [number, number],
    /** A3 (display layer): the other ring-band window (ring stretch ~1500) that, together with ringPartnerRange, makes a band at or below amideIRingMaxCm1 a ring band rather than amide I. */
    ringSecondaryRange: [1490, 1525] as [number, number],
    /** …an aromatic 1H at or above this shift (ppm; H ortho to an aromatic NO2 is deshielded). */
    nitroAromaticH1MinPpm: 7.9,
  },
} as const;
export type CompositionConfig = typeof COMPOSITION_CONFIG;
